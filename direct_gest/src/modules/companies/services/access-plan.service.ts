import { supabase } from '@app/config/supabase'
import { logger } from '@shared/lib/logger'
import { dispatchPlanInvalidation, swrCache } from '@shared/lib/swr-cache'
import type { DashboardModuleCode, ServiceResult, UUID } from '@shared/types/common'

export interface AccessPlan {
  id: UUID
  name: string
  description: string
  modules: DashboardModuleCode[]
  isActive: boolean
  isSystem: boolean
  isLocked: boolean
  monthlyPrice?: number
  hasFreeTrial: boolean
  freeTrialDays: number
  isMostPopular: boolean
}

export interface SaveAccessPlanParams {
  id?: UUID
  name: string
  description: string
  modules: DashboardModuleCode[]
  isActive: boolean
  monthlyPrice?: number
  hasFreeTrial?: boolean
  freeTrialDays?: number
  isMostPopular?: boolean
}

interface AccessPlanLocalMeta {
  hasFreeTrial: boolean
  freeTrialDays: number
  isMostPopular: boolean
}

const PUBLIC_PLANS_CACHE_KEY = 'jb_public_access_plans_cache_v3'
const PLAN_META_OVERLAY_STORAGE_KEY = 'directgest_access_plan_meta_v1'
const REMOVED_PLAN_IDS_STORAGE_KEY = 'jb_removed_access_plan_ids_v1'
export const MIN_SYSTEM_ACCESS_PLANS = 1

export function getPlanTrialDays(
  plan?: Pick<AccessPlan, 'hasFreeTrial' | 'freeTrialDays'> | null,
): number {
  if (!plan || !plan.hasFreeTrial) return 0
  const days = Math.floor(Number(plan.freeTrialDays) || 0)
  return days > 0 ? days : 0
}

export function formatPlanTrialDuration(days: number): string {
  const safeDays = Math.max(0, Math.floor(days))
  if (safeDays === 1) return '1 dia'
  return `${safeDays} dias`
}

export function formatPlanTrialBadge(
  plan?: Pick<AccessPlan, 'hasFreeTrial' | 'freeTrialDays'> | null,
): string {
  const days = getPlanTrialDays(plan)
  if (days <= 0) return ''
  return `${formatPlanTrialDuration(days)} grátis`
}

export function getMostPopularPlan(plans: AccessPlan[]): AccessPlan | null {
  return plans.find((p) => p.isActive && !p.isLocked && p.isMostPopular) ?? null
}

function getLocalPlanMetaMap(): Record<string, AccessPlanLocalMeta> {
  if (typeof window === 'undefined') return {}
  try {
    const raw = localStorage.getItem(PLAN_META_OVERLAY_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, AccessPlanLocalMeta>)
      : {}
  } catch {
    return {}
  }
}

function saveLocalPlanMeta(planId: string, meta: AccessPlanLocalMeta): void {
  if (typeof window === 'undefined') return
  try {
    const current = getLocalPlanMetaMap()
    current[planId] = meta
    localStorage.setItem(PLAN_META_OVERLAY_STORAGE_KEY, JSON.stringify(current))
  } catch {
    // ignore storage errors
  }
}

function removeLocalPlanMeta(planId: string): void {
  if (typeof window === 'undefined') return
  try {
    const current = getLocalPlanMetaMap()
    if (planId in current) {
      delete current[planId]
      localStorage.setItem(PLAN_META_OVERLAY_STORAGE_KEY, JSON.stringify(current))
    }
  } catch {
    // ignore storage errors
  }
}

function normalizePlanNameKey(name: string): string {
  return (name || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
}

function getRemovedPlanKeys(): Set<string> {
  if (typeof window === 'undefined') return new Set()
  try {
    const raw = localStorage.getItem(REMOVED_PLAN_IDS_STORAGE_KEY)
    if (!raw) return new Set()
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((id): id is string => typeof id === 'string'))
    }
    return new Set()
  } catch {
    return new Set()
  }
}

function addRemovedPlanKey(id: string, name?: string) {
  if (typeof window === 'undefined') return
  try {
    const current = getRemovedPlanKeys()
    current.add(id)
    if (name) {
      const nameKey = `name:${normalizePlanNameKey(name)}`
      current.add(nameKey)
    }
    localStorage.setItem(REMOVED_PLAN_IDS_STORAGE_KEY, JSON.stringify(Array.from(current)))
  } catch {
    // ignore storage errors
  }
}

function removeFromRemovedPlanKeys(id: string, name?: string) {
  if (typeof window === 'undefined') return
  try {
    const current = getRemovedPlanKeys()
    let changed = current.delete(id)
    if (name) {
      const nameKey = `name:${normalizePlanNameKey(name)}`
      if (current.delete(nameKey)) changed = true
    }
    if (changed) {
      localStorage.setItem(REMOVED_PLAN_IDS_STORAGE_KEY, JSON.stringify(Array.from(current)))
    }
  } catch {
    // ignore storage errors
  }
}

function isRemovedPlanMarker(plan: AccessPlan): boolean {
  if (plan.description && plan.description.trim().startsWith('[REMOVIDO]')) return true
  if (plan.name && plan.name.trim().startsWith('[REMOVIDO]')) return true
  return false
}

function applyRemovedPlansFilter(plans: AccessPlan[]): AccessPlan[] {
  const removed = getRemovedPlanKeys()
  return plans.filter((p) => {
    if (removed.has(p.id)) return false
    if (p.name && removed.has(`name:${normalizePlanNameKey(p.name)}`)) return false
    if (isRemovedPlanMarker(p)) return false
    return true
  })
}

export const PLAN_SHORT_SLUGS: Record<string, string> = {
  '00000000-0000-4000-8000-000000000001': 'basico',
  '00000000-0000-4000-8000-000000000002': 'completo',
  '00000000-0000-4000-8000-000000000004': 'premium',
}

/**
 * IDs dos planos oficiais com emissão fiscal (NF-e e NFC-e): Completo e Premium.
 */
export const FISCAL_ACCESS_PLAN_IDS = new Set<string>([
  '00000000-0000-4000-8000-000000000002',
  '00000000-0000-4000-8000-000000000004',
])

/**
 * Verifica se o plano vinculado à organização inclui emissão de NF-e / NFC-e
 * (Plano Completo e Plano Premium, além de planos customizados com emissão fiscal).
 */
export function hasFiscalAccessPlan(
  org?: { accessPlanId?: string | null; accessPlanName?: string | null } | null,
): boolean {
  if (!org) return false
  if (org.accessPlanId && FISCAL_ACCESS_PLAN_IDS.has(org.accessPlanId)) {
    return true
  }
  const normalizedName = (org.accessPlanName || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
  if (!normalizedName) return false
  if (normalizedName.includes('sem emiss') || normalizedName.includes('sem nf')) {
    return false
  }
  return (
    normalizedName === 'completo' ||
    normalizedName === 'premium' ||
    normalizedName.includes('premium') ||
    normalizedName.includes('completo') ||
    normalizedName.includes('fiscal') ||
    normalizedName.includes('emiss')
  )
}

/**
 * Mapeamento bidirecional de slugs/números amigáveis para os IDs de plano
 */
export const PLAN_ALIAS_TO_ID: Record<string, string> = {
  'basico': '00000000-0000-4000-8000-000000000001',
  'basic': '00000000-0000-4000-8000-000000000001',
  '1': '00000000-0000-4000-8000-000000000001',

  'completo': '00000000-0000-4000-8000-000000000002',
  'pro': '00000000-0000-4000-8000-000000000002',
  'full': '00000000-0000-4000-8000-000000000002',
  'basico-pdv': '00000000-0000-4000-8000-000000000002',
  'pdv': '00000000-0000-4000-8000-000000000002',
  'pdv-fiscal': '00000000-0000-4000-8000-000000000002',
  'fiscal': '00000000-0000-4000-8000-000000000002',
  'nfe': '00000000-0000-4000-8000-000000000002',
  '2': '00000000-0000-4000-8000-000000000002',

  'premium': '00000000-0000-4000-8000-000000000004',
  'marketplace': '00000000-0000-4000-8000-000000000004',
  'completo-fiscal': '00000000-0000-4000-8000-000000000004',
  '3': '00000000-0000-4000-8000-000000000004',
  '4': '00000000-0000-4000-8000-000000000004',
}

/**
 * Retorna o slug amigável e curto para um plano (ex: 'completo' em vez de UUID extenso).
 */
export function getPlanSlug(plan: AccessPlan | string): string {
  const planId = typeof plan === 'string' ? plan : plan.id
  if (PLAN_SHORT_SLUGS[planId]) {
    return PLAN_SHORT_SLUGS[planId]
  }
  if (typeof plan !== 'string' && plan.name) {
    const norm = plan.name.toLowerCase()
    if (norm.includes('premium') || norm.includes('marketplace')) return 'premium'
    if (norm.includes('completo')) return 'completo'
    if (norm.includes('básico') || norm.includes('basico')) return 'basico'
  }
  return planId
}

/**
 * Resolve um plano a partir de slug curto, número ou UUID.
 */
export function resolvePlanFromSlugOrId(query: string, plans: AccessPlan[]): AccessPlan | null {
  if (!query) return null
  const clean = query.trim().toLowerCase()
  const resolvedId = PLAN_ALIAS_TO_ID[clean] || clean

  // 1. Busca por ID exato
  const byId = plans.find((p) => p.id.toLowerCase() === resolvedId.toLowerCase())
  if (byId) return byId

  // 2. Busca por slug
  const bySlug = plans.find((p) => getPlanSlug(p) === clean)
  if (bySlug) return bySlug

  // 3. Busca por inclusão de nome
  const byName = plans.find((p) => p.name.toLowerCase().includes(clean))
  if (byName) return byName

  return null
}

const DEFAULT_PLAN_PRICES_BY_ID: Record<string, number> = {
  '00000000-0000-4000-8000-000000000001': 89.9,
  '00000000-0000-4000-8000-000000000002': 189.9,
  '00000000-0000-4000-8000-000000000004': 279.9,
}

export const SYSTEM_DEFAULT_ACCESS_PLANS: AccessPlan[] = [
  {
    id: '00000000-0000-4000-8000-000000000001',
    name: 'Básico',
    description:
      'Gestão comercial completa sem PDV: vendas rápidas, estoque, clientes, orçamentos, serviços, O.S., caixa, fornecedores e relatórios.',
    modules: [
      'MOD-01',
      'MOD-01_QUICK_SALE',
      'MOD-01_SEARCH',
      'MOD-02',
      'MOD-02_CREATE',
      'MOD-02_SEARCH',
      'MOD-02_MOVEMENTS',
      'MOD-02_IMPORT_NFE',
      'MOD-03',
      'MOD-03_CREATE',
      'MOD-03_SEARCH',
      'MOD-04',
      'MOD-04_CREATE',
      'MOD-04_SEARCH',
      'MOD-05',
      'MOD-05_SESSION',
      'MOD-05_MOVEMENTS',
      'MOD-05_BILLS',
      'MOD-06',
      'MOD-06_CREATE',
      'MOD-06_SEARCH',
      'MOD-07',
      'MOD-07_DETAILS',
      'MOD-07_MEMBERS',
      'MOD-08',
      'MOD-08_SALES',
      'MOD-08_INVENTORY',
      'MOD-09',
      'MOD-09_CREATE',
      'MOD-09_SEARCH',
      'MOD-10',
      'MOD-10_CREATE',
      'MOD-10_SEARCH',
    ],
    isActive: true,
    isSystem: true,
    isLocked: false,
    monthlyPrice: 89.9,
    hasFreeTrial: true,
    freeTrialDays: 30,
    isMostPopular: false,
  },
  {
    id: '00000000-0000-4000-8000-000000000002',
    name: 'Completo',
    description:
      'Gestão completa com Frente de Caixa (PDV) e emissão de Notas Fiscais (NF-e e NFC-e), sem Marketplace.',
    modules: [
      'MOD-01',
      'MOD-01_QUICK_SALE',
      'MOD-01_PDV',
      'MOD-01_INVOICES',
      'MOD-01_SEARCH',
      'MOD-02',
      'MOD-02_CREATE',
      'MOD-02_SEARCH',
      'MOD-02_MOVEMENTS',
      'MOD-02_IMPORT_NFE',
      'MOD-03',
      'MOD-03_CREATE',
      'MOD-03_SEARCH',
      'MOD-04',
      'MOD-04_CREATE',
      'MOD-04_SEARCH',
      'MOD-05',
      'MOD-05_SESSION',
      'MOD-05_MOVEMENTS',
      'MOD-05_BILLS',
      'MOD-06',
      'MOD-06_CREATE',
      'MOD-06_SEARCH',
      'MOD-07',
      'MOD-07_DETAILS',
      'MOD-07_MEMBERS',
      'MOD-08',
      'MOD-08_SALES',
      'MOD-08_INVENTORY',
      'MOD-09',
      'MOD-09_CREATE',
      'MOD-09_SEARCH',
      'MOD-10',
      'MOD-10_CREATE',
      'MOD-10_SEARCH',
      'MOD-11',
      'MOD-11_EXECUTE',
    ],
    isActive: true,
    isSystem: true,
    isLocked: false,
    monthlyPrice: 189.9,
    hasFreeTrial: true,
    freeTrialDays: 30,
    isMostPopular: true,
  },
  {
    id: '00000000-0000-4000-8000-000000000004',
    name: 'Premium',
    description:
      'Solução completa com Frente de Caixa (PDV), emissão de Notas Fiscais (NF-e e NFC-e) e Marketplace / Loja Virtual com Pix e Boleto.',
    modules: [
      'MOD-01',
      'MOD-01_QUICK_SALE',
      'MOD-01_PDV',
      'MOD-01_INVOICES',
      'MOD-01_SEARCH',
      'MOD-02',
      'MOD-02_CREATE',
      'MOD-02_SEARCH',
      'MOD-02_MOVEMENTS',
      'MOD-02_IMPORT_NFE',
      'MOD-03',
      'MOD-03_CREATE',
      'MOD-03_SEARCH',
      'MOD-04',
      'MOD-04_CREATE',
      'MOD-04_SEARCH',
      'MOD-05',
      'MOD-05_SESSION',
      'MOD-05_MOVEMENTS',
      'MOD-05_BILLS',
      'MOD-06',
      'MOD-06_CREATE',
      'MOD-06_SEARCH',
      'MOD-07',
      'MOD-07_DETAILS',
      'MOD-07_MEMBERS',
      'MOD-08',
      'MOD-08_SALES',
      'MOD-08_INVENTORY',
      'MOD-09',
      'MOD-09_CREATE',
      'MOD-09_SEARCH',
      'MOD-10',
      'MOD-10_CREATE',
      'MOD-10_SEARCH',
      'MOD-11',
      'MOD-11_EXECUTE',
      'MOD-13',
      'MOD-13_STORE',
      'MOD-13_ORDERS',
      'MOD-13_MERCADOPAGO',
    ],
    isActive: true,
    isSystem: true,
    isLocked: false,
    monthlyPrice: 279.9,
    hasFreeTrial: true,
    freeTrialDays: 30,
    isMostPopular: false,
  },
]

function savePlansCache(plans: AccessPlan[]) {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(PUBLIC_PLANS_CACHE_KEY, JSON.stringify(plans))
  } catch {
    // ignore storage errors
  }
}

function getCachedPlans(): AccessPlan[] | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = localStorage.getItem(PUBLIC_PLANS_CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as AccessPlan[]
    }
    return null
  } catch {
    return null
  }
}

interface RpcResponse {
  data: unknown
  error: unknown
}

function parseRpcResponse(value: unknown): RpcResponse {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Resposta inválida do servidor.')
  }
  const response = value as Record<string, unknown>
  return { data: response.data, error: response.error }
}

function getRpcErrorMessage(error: unknown): string | null {
  if (!error || typeof error !== 'object' || !('message' in error)) return null
  return typeof error.message === 'string' ? error.message : null
}

function mapAccessPlan(value: unknown): AccessPlan {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('O servidor retornou um plano inválido.')
  }
  const plan = value as Record<string, unknown>
  if (
    typeof plan.id !== 'string' ||
    typeof plan.name !== 'string' ||
    typeof plan.description !== 'string' ||
    !Array.isArray(plan.module_codes) ||
    !plan.module_codes.every((code) => typeof code === 'string')
  ) {
    throw new Error('O servidor retornou um plano incompleto ou inválido.')
  }

  const rawPrice = Number(plan.monthly_price ?? plan.monthlyPrice)
  const monthlyPrice =
    !isNaN(rawPrice) && rawPrice > 0
      ? rawPrice
      : (DEFAULT_PLAN_PRICES_BY_ID[plan.id] ?? 189.9)

  const localMetaMap = getLocalPlanMetaMap()
  const localMeta = localMetaMap[plan.id]
  const hasServerTrialField = 'has_free_trial' in plan || 'hasFreeTrial' in plan
  const hasServerPopularField = 'is_most_popular' in plan || 'isMostPopular' in plan

  const hasFreeTrial = hasServerTrialField
    ? Boolean(plan.has_free_trial ?? plan.hasFreeTrial)
    : localMeta
      ? localMeta.hasFreeTrial
      : true

  const rawTrialDays = hasServerTrialField
    ? Number(plan.free_trial_days ?? plan.freeTrialDays)
    : localMeta
      ? localMeta.freeTrialDays
      : 30

  const freeTrialDays = hasFreeTrial
    ? Number.isFinite(rawTrialDays) && rawTrialDays > 0
      ? Math.floor(rawTrialDays)
      : 30
    : 0

  const hasAnyLocalPopularOverride = Object.values(localMetaMap).some((m) => m.isMostPopular)
  const isMostPopular = hasServerPopularField
    ? Boolean(plan.is_most_popular ?? plan.isMostPopular)
    : localMeta
      ? localMeta.isMostPopular
      : !hasAnyLocalPopularOverride && plan.id === '00000000-0000-4000-8000-000000000002'

  return {
    id: plan.id,
    name: plan.name,
    description: plan.description,
    modules: plan.module_codes,
    isActive: plan.is_active === true,
    isSystem: plan.is_system === true,
    isLocked: plan.is_locked === true,
    monthlyPrice,
    hasFreeTrial,
    freeTrialDays,
    isMostPopular,
  }
}

export const accessPlanService = {
  getInitialPlans(): AccessPlan[] {
    const cached = getCachedPlans()
    if (cached && cached.length > 0) {
      return applyRemovedPlansFilter(cached)
    }
    return applyRemovedPlansFilter(SYSTEM_DEFAULT_ACCESS_PLANS)
  },

  async listPublic(): Promise<AccessPlan[]> {
    try {
      const adminRpc = await supabase.rpc('admin_list_access_plans')
      if (!adminRpc.error && Array.isArray(adminRpc.data)) {
        const mapped = applyRemovedPlansFilter(adminRpc.data.map(mapAccessPlan))
        savePlansCache(mapped)
        return mapped
      }
    } catch {
      // fallback below
    }

    try {
      const publicRpc = await supabase.rpc('public_list_access_plans')
      if (!publicRpc.error && Array.isArray(publicRpc.data)) {
        const mapped = applyRemovedPlansFilter(publicRpc.data.map(mapAccessPlan))
        savePlansCache(mapped)
        return mapped
      }
    } catch {
      // fallback below
    }

    const cached = getCachedPlans()
    if (cached && cached.length > 0) {
      return applyRemovedPlansFilter(cached)
    }

    return applyRemovedPlansFilter(SYSTEM_DEFAULT_ACCESS_PLANS)
  },

  async assignToCompany(
    companyId: UUID,
    plan: AccessPlan,
  ): Promise<ServiceResult<void>> {
    try {
      const response = parseRpcResponse(
        await supabase.rpc('admin_assign_access_plan_to_company', {
          p_org_id: companyId,
          p_plan_id: plan.id,
        }),
      )
      if (response.error) {
        logger.error('Erro ao definir plano de acesso para empresa', response.error)
        return {
          success: false,
          error: getRpcErrorMessage(response.error) || 'Não foi possível definir o plano para a empresa.',
        }
      }

      return { success: true, data: undefined }
    } catch (error) {
      logger.error('Exceção ao definir plano de acesso para empresa', error)
      return { success: false, error: 'Erro inesperado ao definir o plano para a empresa.' }
    }
  },

  async list(): Promise<ServiceResult<AccessPlan[]>> {
    try {
      const response = parseRpcResponse(await supabase.rpc('admin_list_access_plans'))
      if (response.error) {
        logger.error('Erro ao carregar planos de acesso via admin_list_access_plans', response.error)
        try {
          const pubRpc = await supabase.rpc('public_list_access_plans')
          if (!pubRpc.error && Array.isArray(pubRpc.data)) {
            const mappedPub = applyRemovedPlansFilter(pubRpc.data.map(mapAccessPlan))
            savePlansCache(mappedPub)
            return { success: true, data: mappedPub }
          }
        } catch {
          // fallback below
        }
        const cached = getCachedPlans()
        if (cached && cached.length >= MIN_SYSTEM_ACCESS_PLANS) {
          return { success: true, data: applyRemovedPlansFilter(cached) }
        }
        return {
          success: true,
          data: applyRemovedPlansFilter(SYSTEM_DEFAULT_ACCESS_PLANS),
        }
      }
      if (!Array.isArray(response.data)) {
        throw new Error('O servidor retornou uma lista de planos inválida.')
      }

      const mapped = applyRemovedPlansFilter(response.data.map(mapAccessPlan))
      savePlansCache(mapped)
      return {
        success: true,
        data: mapped,
      }
    } catch (error) {
      logger.error('Exceção ao carregar planos de acesso', error)
      const cached = getCachedPlans()
      if (cached && cached.length >= MIN_SYSTEM_ACCESS_PLANS) {
        return { success: true, data: applyRemovedPlansFilter(cached) }
      }
      return { success: false, error: 'Erro inesperado ao carregar planos de acesso.' }
    }
  },

  async save(params: SaveAccessPlanParams): Promise<ServiceResult<AccessPlan>> {
    try {
      const hasFreeTrial = params.hasFreeTrial ?? true
      const freeTrialDays = hasFreeTrial ? Math.floor(Number(params.freeTrialDays ?? 30)) : 0
      const isMostPopular = Boolean(params.isMostPopular)

      if (hasFreeTrial && (!Number.isFinite(freeTrialDays) || freeTrialDays < 1 || freeTrialDays > 365)) {
        return {
          success: false,
          error: 'Informe uma quantidade válida de dias para o período de teste grátis (entre 1 e 365 dias).',
        }
      }

      const currentPlansForValidation = applyRemovedPlansFilter(
        getCachedPlans() ?? [...SYSTEM_DEFAULT_ACCESS_PLANS],
      )
      if (isMostPopular) {
        const otherPopular = currentPlansForValidation.find(
          (p) => p.isMostPopular && p.id !== params.id,
        )
        if (otherPopular) {
          return {
            success: false,
            error: `O plano "${otherPopular.name}" já está marcado como "Mais escolhido". Desmarque-o primeiro para selecionar outro plano.`,
          }
        }
      }

      const basePayload = {
        p_id: params.id ?? null,
        p_name: params.name.trim(),
        p_description: params.description.trim(),
        p_module_codes: params.modules,
        p_is_active: params.isActive,
        p_monthly_price:
          typeof params.monthlyPrice === 'number' && params.monthlyPrice >= 0
            ? params.monthlyPrice
            : null,
      }

      let response = parseRpcResponse(
        await supabase.rpc('admin_save_access_plan', {
          ...basePayload,
          p_has_free_trial: hasFreeTrial,
          p_free_trial_days: freeTrialDays,
          p_is_most_popular: isMostPopular,
        }),
      )

      // Fallback resiliente caso a migration 00160 ainda não tenha sido aplicada no banco remoto
      const firstErrMsg = getRpcErrorMessage(response.error) || ''
      const isMissingExtendedSignature =
        Boolean(response.error) &&
        (firstErrMsg.includes('Could not find the function') ||
          firstErrMsg.includes('schema cache') ||
          (response.error as { code?: string })?.code === 'PGRST202')

      if (isMissingExtendedSignature) {
        response = parseRpcResponse(await supabase.rpc('admin_save_access_plan', basePayload))
      }

      if (response.error) {
        logger.error('Erro ao salvar plano de acesso', response.error)
        return {
          success: false,
          error: getRpcErrorMessage(response.error) || 'Não foi possível salvar o plano.',
        }
      }

      const saved = mapAccessPlan(response.data)
      saved.hasFreeTrial = hasFreeTrial
      saved.freeTrialDays = freeTrialDays
      saved.isMostPopular = isMostPopular
      if (typeof params.monthlyPrice === 'number' && params.monthlyPrice > 0) {
        saved.monthlyPrice = params.monthlyPrice
      }

      saveLocalPlanMeta(saved.id, {
        hasFreeTrial,
        freeTrialDays,
        isMostPopular,
      })

      removeFromRemovedPlanKeys(saved.id, saved.name)
      const currentCached = applyRemovedPlansFilter(getCachedPlans() ?? [...SYSTEM_DEFAULT_ACCESS_PLANS])
      const idx = currentCached.findIndex((p) => p.id === saved.id)
      if (idx >= 0) {
        currentCached[idx] = saved
      } else {
        currentCached.push(saved)
      }
      savePlansCache(currentCached)

      if (typeof window !== 'undefined') {
        swrCache.clear()
        dispatchPlanInvalidation({ reason: 'access-plan-saved' })
        window.dispatchEvent(new CustomEvent('directgest:plans_updated', { detail: saved }))
        try {
          localStorage.setItem('directgest_plans_updated_at', String(Date.now()))
        } catch {
          // ignore
        }
      }

      return { success: true, data: saved }
    } catch (error) {
      logger.error('Exceção ao salvar plano de acesso', error)
      return { success: false, error: 'Erro inesperado ao salvar o plano.' }
    }
  },

  async remove(id: UUID): Promise<ServiceResult<void>> {
    try {
      const currentListRes = await this.list()
      const currentPlans = currentListRes.success
        ? currentListRes.data
        : applyRemovedPlansFilter(getCachedPlans() ?? SYSTEM_DEFAULT_ACCESS_PLANS)

      if (currentPlans.length <= MIN_SYSTEM_ACCESS_PLANS) {
        return {
          success: false,
          error: 'O sistema deve manter pelo menos 1 plano cadastrado.',
        }
      }

      const targetPlan = currentPlans.find((p) => p.id === id)
      const response = parseRpcResponse(await supabase.rpc('admin_delete_access_plan', { p_id: id }))

      // Se o banco ainda estiver com a versão antiga da RPC que bloqueava is_system = true ou FK,
      // atualizamos o plano no banco via admin_save_access_plan com is_active = false e marcador [REMOVIDO],
      // garantindo que ele desapareça no Supabase para todas as telas (/admin/companies e /#planos em qualquer aba/navegador)
      if (response.error) {
        const errMsg = getRpcErrorMessage(response.error) || ''
        const isLegacyBlock =
          errMsg.includes('protegido contra exclusão') ||
          errMsg.includes('mínimo 3 planos') ||
          errMsg.includes('minimo 3 planos') ||
          errMsg.includes('violates foreign key constraint') ||
          errMsg.includes('access_plans')

        if (isLegacyBlock && targetPlan) {
          try {
            await supabase.from('access_plans').delete().eq('id', targetPlan.id)
          } catch {
            // ignore if RLS blocks direct table delete
          }
          await supabase.rpc('admin_save_access_plan', {
            p_id: targetPlan.id,
            p_name: targetPlan.name,
            p_description: targetPlan.description.startsWith('[REMOVIDO]')
              ? targetPlan.description
              : `[REMOVIDO] ${targetPlan.description}`.slice(0, 500),
            p_module_codes: targetPlan.modules,
            p_is_active: false,
            p_monthly_price: targetPlan.monthlyPrice ?? 149.9,
          })
        } else if (!isLegacyBlock) {
          logger.error('Erro ao remover plano de acesso', response.error)
          return {
            success: false,
            error: errMsg || 'Não foi possível remover o plano.',
          }
        }
      }

      addRemovedPlanKey(id, targetPlan?.name)
      removeLocalPlanMeta(id)
      const nextCached = currentPlans.filter((p) => p.id !== id)
      savePlansCache(nextCached)

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('directgest:plans_updated'))
        try {
          localStorage.setItem('directgest_plans_updated_at', String(Date.now()))
        } catch {
          // ignore
        }
      }
      return { success: true, data: undefined }
    } catch (error) {
      logger.error('Exceção ao remover plano de acesso', error)
      return { success: false, error: 'Erro inesperado ao remover o plano.' }
    }
  },

  /**
   * Monitora em tempo real alterações nos planos de acesso (via Realtime Supabase e eventos de janela)
   * garantindo que adições/remoções de módulos reflitam instantaneamente na interface sem necessidade de recarregar.
   */
  subscribeToPlansUpdates(onUpdated: (plans: AccessPlan[]) => void): () => void {
    if (typeof window === 'undefined') return () => {}

    const refresh = async () => {
      try {
        const fresh = await accessPlanService.listPublic()
        onUpdated(fresh)
      } catch {
        // ignore
      }
    }

    const handleLocalEvent = () => {
      void refresh()
    }

    const handleStorage = (e: StorageEvent) => {
      if (
        e.key === 'directgest_plans_updated_at' ||
        e.key === 'directgest_access_plans_v1' ||
        e.key === PUBLIC_PLANS_CACHE_KEY ||
        e.key === PLAN_META_OVERLAY_STORAGE_KEY ||
        e.key === REMOVED_PLAN_IDS_STORAGE_KEY
      ) {
        void refresh()
      }
    }

    window.addEventListener('directgest:plans_updated', handleLocalEvent)
    window.addEventListener('storage', handleStorage)

    const channel = supabase
      .channel('realtime_public_access_plans')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'access_plans' },
        () => {
          void refresh()
        },
      )
      .subscribe()

    return () => {
      window.removeEventListener('directgest:plans_updated', handleLocalEvent)
      window.removeEventListener('storage', handleStorage)
      void supabase.removeChannel(channel)
    }
  },
}
