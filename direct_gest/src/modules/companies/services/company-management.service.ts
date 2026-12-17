import { createClient } from '@supabase/supabase-js'
import { supabase } from '@app/config/supabase'
import { env } from '@app/config/env'
import { logger } from '@shared/lib/logger'
import { dispatchPlanInvalidation, swrCache } from '@shared/lib/swr-cache'
import { organizationService } from '@modules/organizations/services/organization.service'
import { isSystemOwner, registerSystemOwnerEmail } from '@shared/utils/system-owner'
import type { DashboardModuleCode, ServiceResult, UUID } from '@shared/types/common'
import { calculateNewLicenseExpiry } from '../utils/license.utils'
import {
  validateCnpj,
  sanitizeCustomerDocument,
  CNPJ_INVALID_ERROR,
} from '@modules/customers/utils/customer-document'

export interface ManagedCompany {
  id: UUID
  name: string
  slug: string
  isActive: boolean
  trialEndsAt?: string | null
  createdAt: string
  adminEmail: string
  adminName: string
  cnpj?: string
  address?: string
  responsible?: string
  notes?: string
  accessPlanId?: UUID | null
  accessPlanName?: string | null
  accessPlanDescription?: string | null
  membersCount: number
  modules: DashboardModuleCode[]
  lastAccessAt?: string | null
  loggedUsersCount?: number
}

export interface CompanyUserItem {
  userId: UUID
  displayName: string
  email: string
  phone?: string | null
  role: string
  jobTitle?: string | null
  createdAt?: string
}

export interface RegisterCompanyParams {
  name: string
  slug: string
  adminName: string
  adminEmail: string
  adminPassword?: string
  adminPhone?: string
  cnpj?: string
  address?: string
  postalCode?: string
  addressNumber?: string
  responsible?: string
  notes?: string
  modules: DashboardModuleCode[]
  trialDays?: number
}

export interface UpdateCompanyDetailsParams {
  name: string
  slug: string
  isActive?: boolean
  trialEndsAt?: string | null
  adminName?: string
  adminEmail?: string
  adminPassword?: string
  adminPhone?: string
  cnpj?: string
  address?: string
  postalCode?: string
  addressNumber?: string
  responsible?: string
  notes?: string
  modules?: DashboardModuleCode[]
}

export interface DashboardSubFeature {
  code: string
  name: string
  description: string
  path?: string
}

export interface PlatformDashboardModule {
  code: DashboardModuleCode
  name: string
  description: string
  path: string
  subFeatures: DashboardSubFeature[]
}

export const ALL_PLATFORM_DASHBOARD_MODULES: PlatformDashboardModule[] = [
  {
    code: 'MOD-01',
    name: 'Vendas',
    description: 'Pedidos, frente de caixa PDV e NF-e',
    path: '/orcafacil/sales',
    subFeatures: [
      {
        code: 'MOD-01_QUICK_SALE',
        name: 'Venda Rápida',
        description: 'Habilita o botão "Nova Venda" para emissão direta de pedidos',
        path: '/orcafacil/sales/new',
      },
      {
        code: 'MOD-01_PDV',
        name: 'Ponto de Venda (PDV)',
        description: 'Habilita o terminal de frente de caixa PDV e gerenciamento de caixas',
        path: '/orcafacil/sales/pdv',
      },
      {
        code: 'MOD-01_INVOICES',
        name: 'Notas Fiscais (NF-e / NFC-e)',
        description: 'Habilita o painel de emissão e consulta de notas fiscais eletrônicas',
        path: '/orcafacil/sales/invoices',
      },
      {
        code: 'MOD-01_SEARCH',
        name: 'Consultar Vendas',
        description: 'Habilita a pesquisa e histórico detalhado de vendas faturadas',
        path: '/orcafacil/sales/search',
      },
    ],
  },
  {
    code: 'MOD-02',
    name: 'Estoque',
    description: 'Produtos, saldos e movimentações',
    path: '/orcafacil/inventory',
    subFeatures: [
      {
        code: 'MOD-02_CREATE',
        name: 'Cadastrar Produto',
        description: 'Habilita o cadastro de novos materiais e produtos',
        path: '/orcafacil/inventory/new',
      },
      {
        code: 'MOD-02_SEARCH',
        name: 'Consultar Estoque',
        description: 'Habilita a pesquisa de materiais, saldos e custos em estoque',
        path: '/orcafacil/inventory/search',
      },
      {
        code: 'MOD-02_IMPORT_NFE',
        name: 'Importar Nota Fiscal',
        description: 'Habilita a importação de XML/PDF de notas fiscais de entrada',
      },
      {
        code: 'MOD-02_MOVEMENTS',
        name: 'Movimentação de Estoque',
        description: 'Habilita o registro de entradas, saídas e histórico',
        path: '/orcafacil/inventory/movements',
      },
    ],
  },
  {
    code: 'MOD-03',
    name: 'Clientes',
    description: 'Gestão de clientes e histórico comercial',
    path: '/orcafacil/customers',
    subFeatures: [
      {
        code: 'MOD-03_CREATE',
        name: 'Cadastrar Cliente',
        description: 'Habilita o cadastro de novos clientes com endereço e dados de contato',
        path: '/orcafacil/customers/new',
      },
      {
        code: 'MOD-03_SEARCH',
        name: 'Consultar Clientes',
        description: 'Habilita a pesquisa e fichas cadastrais completas dos clientes',
        path: '/orcafacil/customers/search',
      },
    ],
  },
  {
    code: 'MOD-04',
    name: 'Orçamentos',
    description: 'Elaboração e acompanhamento de propostas',
    path: '/orcafacil/quotes',
    subFeatures: [
      {
        code: 'MOD-04_CREATE',
        name: 'Novo Orçamento',
        description: 'Habilita a criação de propostas comerciais e orçamentos',
        path: '/orcafacil/quotes/new',
      },
      {
        code: 'MOD-04_SEARCH',
        name: 'Consultar Orçamentos',
        description: 'Habilita a listagem, envio por WhatsApp e acompanhamento de propostas',
        path: '/orcafacil/quotes',
      },
    ],
  },
  {
    code: 'MOD-05',
    name: 'Gerenciamento do Caixa',
    description: 'Abertura, conferência e fechamento de caixa',
    path: '/cash',
    subFeatures: [
      {
        code: 'MOD-05_SESSION',
        name: 'Abertura e Fechamento de Caixa',
        description: 'Habilita o controle de turnos e conferência física de valores',
        path: '/cash',
      },
      {
        code: 'MOD-05_MOVEMENTS',
        name: 'Sangrias e Suprimentos',
        description: 'Habilita retiradas e entradas avulsas de dinheiro no caixa',
      },
      {
        code: 'MOD-05_BILLS',
        name: 'Contas a Pagar e Boletos (PDF)',
        description: 'Habilita o leitor inteligente de boletos em PDF e controle de despesas',
      },
    ],
  },
  {
    code: 'MOD-06',
    name: 'Fornecedores',
    description: 'Cadastro e consulta de fornecedores',
    path: '/orcafacil/suppliers',
    subFeatures: [
      {
        code: 'MOD-06_CREATE',
        name: 'Cadastrar Fornecedor',
        description: 'Habilita o cadastro de novos fornecedores com CNPJ e contatos',
        path: '/orcafacil/suppliers/new',
      },
      {
        code: 'MOD-06_SEARCH',
        name: 'Consultar Fornecedores',
        description: 'Habilita a pesquisa e histórico de compras de fornecedores',
        path: '/orcafacil/suppliers/search',
      },
    ],
  },
  {
    code: 'MOD-07',
    name: 'Organização',
    description: 'Dados da organização e equipe',
    path: '/settings/organization',
    subFeatures: [
      {
        code: 'MOD-07_DETAILS',
        name: 'Dados da Organização',
        description: 'Habilita a visualização e edição das informações cadastrais da empresa',
        path: '/settings/organization',
      },
      {
        code: 'MOD-07_MEMBERS',
        name: 'Membros e Funcionários',
        description: 'Habilita a gestão da equipe de colaboradores e atribuição de permissões',
      },
    ],
  },
  {
    code: 'MOD-08',
    name: 'Relatórios',
    description: 'Histórico de resumos e relatórios de vendas',
    path: '/orcafacil/reports',
    subFeatures: [
      {
        code: 'MOD-08_SALES',
        name: 'Relatório de Vendas e Faturamento',
        description: 'Habilita relatórios e demonstrativos de faturamento de vendas',
        path: '/orcafacil/reports',
      },
      {
        code: 'MOD-08_INVENTORY',
        name: 'Relatório de Estoque e Curva ABC',
        description: 'Habilita demonstrativos de giro e valorização do estoque',
      },
    ],
  },
  {
    code: 'MOD-09',
    name: 'Serviços',
    description: 'Cadastro e precificação de serviços',
    path: '/services',
    subFeatures: [
      {
        code: 'MOD-09_CREATE',
        name: 'Cadastrar Serviço',
        description: 'Habilita o cadastro e precificação de novos serviços prestados',
        path: '/services/new',
      },
      {
        code: 'MOD-09_SEARCH',
        name: 'Consultar Serviços',
        description: 'Habilita a listagem e tabela de preços dos serviços',
        path: '/services',
      },
    ],
  },
  {
    code: 'MOD-10',
    name: 'Ordem de Serviço (O.S.)',
    description: 'Abertura e acompanhamento de ordens de serviço',
    path: '/service-orders',
    subFeatures: [
      {
        code: 'MOD-10_CREATE',
        name: 'Nova Ordem de Serviço',
        description: 'Habilita a abertura de ordens de serviço com diagnóstico e itens',
        path: '/service-orders/new',
      },
      {
        code: 'MOD-10_SEARCH',
        name: 'Consultar Ordens de Serviço',
        description: 'Habilita a listagem e acompanhamento das ordens de serviço',
        path: '/service-orders',
      },
    ],
  },
  {
    code: 'MOD-11',
    name: 'Migração',
    description: 'Importação e migração em massa de dados via planilhas',
    path: '/migration',
    subFeatures: [
      {
        code: 'MOD-11_EXECUTE',
        name: 'Executar Migração',
        description: 'Habilita a importação em massa de planilhas Excel e CSV',
        path: '/migration',
      },
    ],
  },
  {
    code: 'MOD-13',
    name: 'Marketplace',
    description: 'Loja virtual integrada ao estoque, pedidos online e pagamentos via Mercado Pago',
    path: '/orcafacil/marketplace',
    subFeatures: [
      {
        code: 'MOD-13_STORE',
        name: 'Loja Virtual Pública',
        description: 'Habilita a vitrine online, carrinho de compras e publicação de produtos na loja',
        path: '/marketplace',
      },
      {
        code: 'MOD-13_ORDERS',
        name: 'Gestão de Pedidos do Marketplace',
        description: 'Habilita o painel administrativo de pedidos, separação, envio e relatórios da loja',
        path: '/orcafacil/marketplace',
      },
      {
        code: 'MOD-13_MERCADOPAGO',
        name: 'Integração Mercado Pago (Pix e Boleto)',
        description: 'Habilita o checkout online com recebimento direto via Pix e Boleto na conta da empresa',
        path: '/settings/organization?tab=marketplace',
      },
    ],
  },
]

/** Retorna todos os códigos da plataforma (módulos e sub-recursos) */
export function getAllPlatformDashboardCodes(): DashboardModuleCode[] {
  return ALL_PLATFORM_DASHBOARD_MODULES.flatMap((mod) => [
    mod.code,
    ...mod.subFeatures.map((s) => s.code as DashboardModuleCode),
  ])
}

/**
 * Normaliza a lista de módulos selecionados para uma empresa:
 * Se um módulo pai estiver presente mas não houver nenhum sub-recurso específico salvo,
 * inclui todos os sub-recursos por padrão para compatibilidade retroativa.
 */
export function normalizeCompanyModules(saved: DashboardModuleCode[]): DashboardModuleCode[] {
  if (!saved || saved.length === 0) {
    return getAllPlatformDashboardCodes()
  }

  const set = new Set<DashboardModuleCode>(saved)
  for (const mod of ALL_PLATFORM_DASHBOARD_MODULES) {
    if (set.has(mod.code)) {
      const hasAnySub = mod.subFeatures.some((s) => set.has(s.code as DashboardModuleCode))
      if (!hasAnySub) {
        for (const sub of mod.subFeatures) {
          set.add(sub.code as DashboardModuleCode)
        }
      }
    }
  }
  return Array.from(set)
}

export const companyManagementService = {
  /**
   * Busca todas as empresas cadastradas no banco de dados.
   * Utiliza RPC admin_get_all_organizations (ou fallback com consulta direta se RLS permitir).
   */
  async listAll(): Promise<ServiceResult<ManagedCompany[]>> {
    try {
      const { data, error } = await supabase.rpc('admin_get_all_organizations')

      // Tenta carregar contagem em tempo real de sessões ativas (últimos 90 segundos)
      let activeSessionsByOrg = new Map<string, number>()
      try {
        const threshold = new Date(Date.now() - 90000).toISOString()
        const { data: activeSessions } = await supabase
          .from('user_active_sessions')
          .select('organization_id')
          .gt('last_heartbeat', threshold)

        if (activeSessions && activeSessions.length > 0) {
          activeSessions.forEach((s: any) => {
            if (s.organization_id) {
              const current = activeSessionsByOrg.get(s.organization_id) || 0
              activeSessionsByOrg.set(s.organization_id, current + 1)
            }
          })
        }
      } catch {
        // Fallback silencioso
      }

      // Verifica também a sessão ativa local do navegador para a empresa ativa
      try {
        const rawLocal = localStorage.getItem('cs_active_user_session')
        if (rawLocal) {
          const parsed = JSON.parse(rawLocal)
          if (parsed.orgId) {
            const current = activeSessionsByOrg.get(parsed.orgId) || 0
            if (current === 0) activeSessionsByOrg.set(parsed.orgId, 1)
          }
        }
      } catch {
        // Ignora
      }

      if (!error && Array.isArray(data)) {
        const companies: ManagedCompany[] = data.map((row: any) => {
          const rpcLogged = Number(row.logged_users_count || 0)
          const fallbackLogged = activeSessionsByOrg.get(row.id) || 0

          // Se a organização registrou atividade nos últimos 90 segundos, garante que consta como conectada
          const lastAccessMs = row.last_access_at ? new Date(row.last_access_at).getTime() : 0
          const isRecentlyActive = lastAccessMs > 0 && Math.abs(Date.now() - lastAccessMs) <= 90000
          const estimatedLogged = isRecentlyActive ? 1 : 0

          return {
            id: row.id,
            name: row.name,
            slug: row.slug,
            isActive: row.is_active !== false,
            trialEndsAt: row.trial_ends_at ?? null,
            createdAt: row.created_at,
            adminEmail: row.admin_email ?? '',
            adminName: row.admin_name ?? '',
            cnpj: row.cnpj ?? '',
            address: row.address ?? '',
            responsible: row.responsible ?? '',
            notes: row.notes ?? '',
            accessPlanId: row.access_plan_id ?? null,
            accessPlanName: row.access_plan_name ?? null,
            accessPlanDescription: row.access_plan_description ?? null,
            membersCount: Number(row.members_count) || 1,
            modules: (row.modules || []) as DashboardModuleCode[],
            lastAccessAt: row.last_access_at ?? null,
            loggedUsersCount: Math.max(rpcLogged, fallbackLogged, estimatedLogged),
          }
        })
        return { success: true, data: companies }
      }

      // Fallback resiliente: consulta direto da tabela organizations
      let orgs: any[] = []
      const { data: orgsFull, error: orgsErr0 } = await supabase
        .from('organizations')
        .select('id, name, slug, is_active, trial_ends_at, created_at, admin_email, admin_name, cnpj, address, responsible, notes, last_access_at')
        .order('created_at', { ascending: false })

      if (!orgsErr0 && orgsFull) {
        orgs = orgsFull
      } else {
        const { data: orgsWithStatus, error: orgsErr1 } = await supabase
          .from('organizations')
          .select('id, name, slug, is_active, trial_ends_at, created_at, last_access_at')
          .order('created_at', { ascending: false })

        if (!orgsErr1 && orgsWithStatus) {
          orgs = orgsWithStatus
        } else {
          const { data: basicOrgs, error: orgsErr2 } = await supabase
            .from('organizations')
            .select('id, name, slug, created_at')
            .order('created_at', { ascending: false })

          if (orgsErr2) {
            logger.error('Erro ao listar empresas cadastradas', orgsErr2)
            return { success: false, error: 'Não foi possível carregar as empresas cadastradas.' }
          }
          orgs = basicOrgs || []
        }
      }

      const mapped: ManagedCompany[] = orgs.map((o: any) => ({
          id: o.id,
          name: o.name,
          slug: o.slug,
          isActive: o.is_active !== false,
          trialEndsAt: o.trial_ends_at ?? null,
          createdAt: o.created_at,
          adminEmail: o.admin_email ?? '',
          adminName: o.admin_name ?? '',
          cnpj: o.cnpj ?? '',
          address: o.address ?? '',
          responsible: o.responsible ?? '',
          notes: o.notes ?? '',
          accessPlanId: o.access_plan_id ?? null,
          accessPlanName: o.access_plan_name ?? null,
          accessPlanDescription: o.access_plan_description ?? null,
          membersCount: 1,
          modules: ALL_PLATFORM_DASHBOARD_MODULES.map((module) => module.code),
          lastAccessAt: o.last_access_at ?? null,
          loggedUsersCount: activeSessionsByOrg.get(o.id) || 0,
        }))

      return { success: true, data: mapped }
    } catch (err) {
      logger.error('Exceção ao listar empresas', err)
      return { success: false, error: 'Erro inesperado ao consultar empresas cadastradas.' }
    }
  },

  /**
   * Ativa ou desativa o acesso de uma empresa / identificador único (SLUG).
   */
  async setCompanyActive(companyId: UUID, isActive: boolean): Promise<ServiceResult<void>> {
    try {
      // 1. Tenta executar a RPC segura
      const { error: rpcError } = await supabase.rpc('admin_set_organization_active', {
        p_org_id: companyId,
        p_is_active: isActive,
      })

      if (!rpcError) {
        return { success: true, data: undefined }
      }

      const { error } = await supabase
        .from('organizations')
        .update({ is_active: isActive } as any)
        .eq('id', companyId)

      if (error) {
        logger.error('Erro ao alterar status da empresa no Supabase', error)
        return { success: false, error: 'Erro ao alterar status da empresa.' }
      }

      return { success: true, data: undefined }
    } catch (err) {
      logger.error('Exceção ao alterar status da empresa', err)
      return { success: false, error: 'Erro ao alterar status da empresa.' }
    }
  },

  /**
   * Atualiza os dados básicos de uma empresa cadastrada.
   */
  /**
   * Atualiza as informações completas de uma empresa cadastrada (Restrito ao Proprietário).
   * Permite editar nome, SLUG, status de acesso, período de teste, administrador e páginas.
   */
  async updateCompanyDetails(
    companyId: UUID,
    params: UpdateCompanyDetailsParams,
  ): Promise<ServiceResult<void>> {
    try {
      if (params.cnpj && params.cnpj.trim()) {
        const cnpjVal = validateCnpj(params.cnpj)
        if (!cnpjVal.isValid) {
          return { success: false, error: cnpjVal.error || CNPJ_INVALID_ERROR }
        }
      }

      const cleanName = params.name.trim()
      const cleanSlug = params.slug
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '')

      const { data: existingCompany, error: existingCompanyError } = await supabase
        .from('organizations')
        .select('admin_email, admin_name, cnpj, address, responsible, notes')
        .eq('id', companyId)
        .maybeSingle()

      if (existingCompanyError || !existingCompany) {
        logger.error('Erro ao consultar dados atuais da empresa no Supabase', existingCompanyError)
        return { success: false, error: 'Não foi possível carregar os dados atuais da empresa.' }
      }

      const cleanCnpj =
        params.cnpj !== undefined
          ? (params.cnpj.trim() ? sanitizeCustomerDocument(params.cnpj, 'company') : '')
          : existingCompany.cnpj
      const cleanAddress = params.address !== undefined ? params.address.trim() : existingCompany.address
      const cleanResponsible =
        params.responsible !== undefined ? params.responsible.trim() : existingCompany.responsible
      const cleanNotes = params.notes !== undefined ? params.notes.trim() : existingCompany.notes
      const cleanAdminEmail =
        params.adminEmail !== undefined
          ? params.adminEmail.trim().toLowerCase()
          : (existingCompany.admin_email || '')
      const cleanAdminName =
        params.adminName !== undefined
          ? params.adminName.trim()
          : (existingCompany.admin_name || '')

      if (cleanAdminEmail) {
        // Se senha foi informada para cadastrar/redefinir o administrador, garante conta em auth.users
        if (params.adminPassword && params.adminPassword.trim().length >= 6) {
          try {
            const ephemeralAuthClient = createClient(env.supabase.url, env.supabase.anonKey, {
              auth: {
                persistSession: false,
                autoRefreshToken: false,
                detectSessionInUrl: false,
              },
            })
            await ephemeralAuthClient.auth.signUp({
              email: cleanAdminEmail,
              password: params.adminPassword.trim(),
              options: {
                data: {
                  display_name: cleanAdminName || 'Administrador',
                },
              },
            })
          } catch {
            // Se já existir ou erro de rede, o fluxo segue para a RPC que atualiza senha existente
          }
        }
      }

      // 2. Tenta a RPC atômica completa admin_update_full_company_details
      const { error: fullError } = await supabase.rpc('admin_update_full_company_details', {
        p_org_id: companyId,
        p_name: cleanName,
        p_slug: cleanSlug,
        p_is_active: params.isActive,
        p_trial_ends_at: params.trialEndsAt,
        p_admin_name: cleanAdminName || null,
        p_admin_email: cleanAdminEmail || null,
        p_admin_password:
          params.adminPassword && params.adminPassword.trim().length >= 6
            ? params.adminPassword.trim()
            : null,
        p_modules: params.modules || null,
        p_cnpj: cleanCnpj ?? null,
        p_address: cleanAddress ?? null,
        p_responsible: cleanResponsible ?? null,
        p_notes: cleanNotes ?? null,
      })

      if (!fullError) {
        return { success: true, data: undefined }
      }

      // 3. Fallback: tenta a RPC anterior admin_update_organization_details
      await supabase.rpc('admin_update_organization_details', {
        p_org_id: companyId,
        p_org_name: cleanName,
        p_org_slug: cleanSlug,
      })

      // 4. Fallback direto na tabela organizations
      const updatePayload: Record<string, any> = {
        name: cleanName,
        slug: cleanSlug,
      }
      if (params.isActive !== undefined) updatePayload.is_active = params.isActive
      if (params.trialEndsAt !== undefined) updatePayload.trial_ends_at = params.trialEndsAt
      if (cleanAdminEmail) updatePayload.admin_email = cleanAdminEmail
      if (cleanAdminName) updatePayload.admin_name = cleanAdminName
      if (params.cnpj !== undefined) updatePayload.cnpj = cleanCnpj
      if (params.address !== undefined) updatePayload.address = cleanAddress
      if (params.postalCode !== undefined) updatePayload.address_postal_code = params.postalCode.trim() || null
      if (params.addressNumber !== undefined) updatePayload.address_number = params.addressNumber.trim() || null
      if (params.adminPhone !== undefined) updatePayload.whatsapp = params.adminPhone.trim() || null
      if (params.responsible !== undefined) updatePayload.responsible = cleanResponsible
      if (params.notes !== undefined) updatePayload.notes = cleanNotes

      try {
        await supabase.from('organizations').update(updatePayload as any).eq('id', companyId)
      } catch {
        // Silently handled
      }

      if (cleanAdminEmail && params.adminPhone !== undefined) {
        try {
          await supabase.from('profiles').update({ phone: params.adminPhone.trim() || null } as any).eq('email', cleanAdminEmail)
        } catch {
          // ignore
        }
      }

      // Garante vínculo de membro na tabela organization_members
      if (cleanAdminEmail) {
        try {
          const { data: profileData } = await supabase
            .from('profiles')
            .select('id')
            .eq('email', cleanAdminEmail)
            .maybeSingle()
          if (profileData?.id) {
            await supabase.from('organization_members').upsert({
              organization_id: companyId,
              user_id: profileData.id,
              role: 'admin',
              job_title: 'Administrador da Empresa',
            } as any)
          }

          if (params.adminPassword && params.adminPassword.trim().length >= 8) {
            await organizationService.addMember({
              organizationId: companyId,
              email: cleanAdminEmail,
              name: cleanAdminName || 'Administrador',
              password: params.adminPassword.trim(),
              role: 'admin',
              jobTitle: 'Administrador da Empresa',
              dashboardModules: [],
            })
          }
        } catch {
          // ignore
        }
      }

      // Atualiza módulos diretamente se a tabela organization_dashboard_modules existir
      if (params.modules !== undefined) {
        try {
          await supabase.from('organization_dashboard_modules' as any).delete().eq('organization_id', companyId)
          if (params.modules.length > 0) {
            await supabase.from('organization_dashboard_modules' as any).insert(
              params.modules.map((m) => ({ organization_id: companyId, module_code: m })) as any
            )
          }
        } catch {
          // Silently handled
        }
      }

      swrCache.clear()
      dispatchPlanInvalidation({ organizationId: companyId, reason: 'company-updated' })

      return { success: true, data: undefined }
    } catch (err) {
      logger.error('Exceção ao atualizar dados da empresa', err)
      return { success: false, error: 'Erro ao atualizar os dados da empresa.' }
    }
  },

  /**
   * Remove o administrador da organização (desvincula da empresa e limpa os campos de admin).
   */
  async removeCompanyAdmin(companyId: UUID, adminEmail?: string): Promise<ServiceResult<void>> {
    try {
      // 1. Atualiza a tabela organizations zerando admin_name e admin_email
      try {
        await supabase
          .from('organizations')
          .update({
            admin_name: null,
            admin_email: null,
          } as any)
          .eq('id', companyId)
      } catch {
        // ignore
      }

      // 2. Se houver e-mail de admin, desvincula da tabela organization_members
      const cleanEmail = adminEmail?.trim().toLowerCase()
      if (cleanEmail) {
        try {
          const { data: profile } = await supabase
            .from('profiles')
            .select('id')
            .eq('email', cleanEmail)
            .maybeSingle()

          if (profile?.id) {
            await supabase
              .from('organization_members')
              .delete()
              .eq('organization_id', companyId)
              .eq('user_id', profile.id)
              .eq('role', 'admin')
          }
        } catch {
          // ignore
        }

      }

      return { success: true, data: undefined }
    } catch (err: any) {
      logger.error('Erro ao remover administrador da empresa', err)
      return { success: false, error: 'Não foi possível remover o administrador da organização.' }
    }
  },

  /**
   * Remove qualquer usuário (administrador ou funcionário) da organização.
   */
  async removeCompanyUser(
    companyId: UUID,
    userId: UUID | string,
    userEmail?: string,
  ): Promise<ServiceResult<void>> {
    try {
      const cleanEmail = userEmail?.trim().toLowerCase()

      // Remove via RPC / organizationService
      if (!String(userId).startsWith('admin-')) {
        const result = await organizationService.removeMember(companyId, userId as UUID)
        if (!result.success) {
          return result
        }
      }

      // If the user is not in the membership table, resolve by email before returning.
      if (cleanEmail) {
        const { data: profile, error: profileError } = await supabase
          .from('profiles')
          .select('id')
          .eq('email', cleanEmail)
          .maybeSingle()

        if (profileError) {
          logger.error('Erro ao localizar usuário da empresa no Supabase', profileError)
          return { success: false, error: 'Não foi possível localizar o usuário no Supabase.' }
        }

        if (profile?.id && String(profile.id) !== String(userId)) {
          const { error: deleteError } = await supabase
            .from('organization_members')
            .delete()
            .eq('organization_id', companyId)
            .eq('user_id', profile.id)
          if (deleteError) {
            logger.error('Erro ao desvincular usuário da empresa no Supabase', deleteError)
            return { success: false, error: 'Não foi possível remover o usuário da organização.' }
          }
        }
      }

      // 5. Limpa vínculo na tabela organizations se admin_email for este usuário
      try {
        const { data: org } = await supabase
          .from('organizations')
          .select('admin_email')
          .eq('id', companyId)
          .maybeSingle()
        if (org?.admin_email && cleanEmail && org.admin_email.toLowerCase() === cleanEmail) {
          await supabase
            .from('organizations')
            .update({ admin_email: null, admin_name: null } as any)
            .eq('id', companyId)
        }
      } catch {
        // ignore
      }

      return { success: true, data: undefined }
    } catch (err: any) {
      logger.error('Erro ao remover usuário da empresa', err)
      return { success: false, error: 'Não foi possível excluir o usuário da organização.' }
    }
  },

  /**
   * Exclui uma empresa cadastrada permanentemente (Restrito ao Proprietário).
   * Tenta RPC segura admin_delete_organization_with_reason e fallback direto na tabela organizations.
   */
  async deleteCompany(companyId: UUID, reason?: string): Promise<ServiceResult<void>> {
    try {
      // Tenta a RPC segura administrativa
      const { error: rpcError } = await supabase.rpc('admin_delete_organization_with_reason', {
        p_org_id: companyId,
        p_reason: reason?.trim() || null,
      })

      if (!rpcError) {
        return { success: true, data: undefined }
      }

      // 3. Fallback: delete direto caso a RPC ainda não tenha sido aplicada no banco remoto
      const { error: deleteError } = await supabase
        .from('organizations')
        .delete()
        .eq('id', companyId)

      if (deleteError) {
        logger.error('Erro ao excluir empresa diretamente no Supabase', deleteError)
        return { success: false, error: 'Não foi possível excluir a empresa no Supabase.' }
      }

      return { success: true, data: undefined }
    } catch (err) {
      logger.error('Exceção ao excluir empresa', err)
      return { success: false, error: 'Erro inesperado ao excluir a empresa.' }
    }
  },

  /**
   * Configura ou estende o período de teste de uma empresa cadastrada.
   * trialEndsAt === null significa acesso ilimitado / sem expiração.
   */
  async setTrialPeriod(companyId: UUID, trialEndsAt: string | null): Promise<ServiceResult<void>> {
    try {
      // 1. Tenta a RPC administrativa segura
      const { error: rpcError } = await supabase.rpc('admin_set_organization_trial', {
        p_org_id: companyId,
        p_trial_ends_at: trialEndsAt,
      })

      if (!rpcError) {
        return { success: true, data: undefined }
      }

      const { error } = await supabase
        .from('organizations')
        .update({ trial_ends_at: trialEndsAt } as any)
        .eq('id', companyId)

      if (error) {
        logger.error('Erro ao salvar período de teste no Supabase', error)
        return { success: false, error: 'Não foi possível configurar o período de teste.' }
      }

      return { success: true, data: undefined }
    } catch (err) {
      logger.error('Exceção ao configurar período de teste da empresa', err)
      return { success: false, error: 'Erro ao configurar período de teste da empresa.' }
    }
  },

  /**
   * Adiciona dias de licença à empresa (soma aos dias restantes se ainda estiver ativa,
   * ou define a partir de hoje se estiver vencida ou sem data).
   * Cada pagamento conta 30 dias de acesso normal + 5 dias de carência.
   */
  async addLicenseDays(companyId: UUID, daysToAdd = 30): Promise<ServiceResult<{ newExpiry: string }>> {
    try {
      // 1. Tenta a nova RPC admin_add_company_license_days
      const { data: rpcData, error: rpcError } = await supabase.rpc('admin_add_company_license_days', {
        p_company_id: companyId,
        p_days: daysToAdd,
      })

      if (!rpcError && rpcData) {
        return { success: true, data: { newExpiry: rpcData } }
      }

      // 2. Fallback resiliente via consulta e atualização direta
      const { data: orgData, error: fetchErr } = await supabase
        .from('organizations')
        .select('trial_ends_at')
        .eq('id', companyId)
        .maybeSingle()

      if (fetchErr) {
        return { success: false, error: 'Falha ao consultar validade da empresa.' }
      }

      const currentExpiry = (orgData as any)?.trial_ends_at ? new Date((orgData as any).trial_ends_at) : null
      const now = new Date()
      let baseDate = now

      // Se a licença atual ainda estiver ativa (futura), soma aos dias restantes
      if (currentExpiry && currentExpiry.getTime() > now.getTime()) {
        baseDate = currentExpiry
      }

      const newDate = new Date(baseDate.getTime() + daysToAdd * 24 * 60 * 60 * 1000)
      const newIso = newDate.toISOString()

      const { error: updateErr } = await supabase
        .from('organizations')
        .update({
          trial_ends_at: newIso,
          is_active: true,
          updated_at: new Date().toISOString(),
        } as any)
        .eq('id', companyId)

      if (updateErr) {
        return { success: false, error: 'Falha ao atualizar licença da empresa.' }
      }

      return { success: true, data: { newExpiry: newIso } }
    } catch (err: any) {
      logger.error('Erro ao somar dias de licença:', err)
      return { success: false, error: err.message || 'Erro inesperado ao somar dias de licença.' }
    }
  },

  /**
   * Ajusta (aumenta ou diminui) os dias de licença da empresa, registrando obrigatoriamente o motivo.
   */
  async adjustLicenseDays(
    companyId: UUID,
    daysDelta: number,
    reason: string,
    exactNewExpiryIso?: string,
  ): Promise<ServiceResult<{ newExpiry: string; previousExpiry: string | null }>> {
    if (!reason || !reason.trim() || reason.trim().length < 5) {
      return { success: false, error: 'O motivo do ajuste de licença é obrigatório (mínimo 5 caracteres).' }
    }

    try {
      // 1. Busca os dados atuais da empresa (trial_ends_at e notes)
      const { data: orgData, error: fetchErr } = await supabase
        .from('organizations')
        .select('trial_ends_at, notes, name')
        .eq('id', companyId)
        .maybeSingle()

      if (fetchErr || !orgData) {
        return { success: false, error: 'Empresa não encontrada para ajuste de licença.' }
      }

      const currentExpiryStr = (orgData as any)?.trial_ends_at ?? null

      // 2. Calcula a nova data exata
      let newIso: string
      if (exactNewExpiryIso) {
        newIso = exactNewExpiryIso
      } else {
        const actionType = daysDelta >= 0 ? 'increase' : 'decrease'
        const calc = calculateNewLicenseExpiry(currentExpiryStr, actionType, Math.abs(daysDelta))
        newIso = calc.newExpiryIso
      }

      const now = new Date()
      const isStillActive = new Date(newIso).getTime() > now.getTime()

      // 3. Registra o log do motivo nas observações da empresa para auditoria
      const timestamp = new Date().toLocaleString('pt-BR')
      const sign = daysDelta === -999 ? 'ZERADO E BLOQUEADO' : daysDelta > 0 ? `+${daysDelta} dias` : `${daysDelta} dias`
      const auditLog = `[${timestamp}] Ajuste de Licença (${sign}): ${reason.trim()}`
      const existingNotes = (orgData as any)?.notes || ''
      const updatedNotes = (existingNotes ? existingNotes.trim() + '\n' : '') + auditLog

      // 4. Atualiza no Supabase
      const { error: updateErr } = await supabase
        .from('organizations')
        .update({
          trial_ends_at: newIso,
          is_active: isStillActive,
          notes: updatedNotes,
          updated_at: new Date().toISOString(),
        } as any)
        .eq('id', companyId)

      if (updateErr) {
        logger.error('Falha ao atualizar validade da licença no Supabase:', updateErr)
        return { success: false, error: 'Falha ao atualizar validade da licença no banco de dados.' }
      }

      return {
        success: true,
        data: {
          newExpiry: newIso,
          previousExpiry: currentExpiryStr,
        },
      }
    } catch (err: any) {
      logger.error('Erro ao ajustar dias de licença:', err)
      return { success: false, error: err.message || 'Erro inesperado ao ajustar licença.' }
    }
  },

  /**
   * Atualiza os módulos e páginas acessíveis por uma empresa.
   */
  async updateCompanyModules(
    companyId: UUID,
    modules: DashboardModuleCode[],
  ): Promise<ServiceResult<void>> {
    try {
      const { error: rpcError } = await supabase.rpc('admin_update_organization_modules', {
        p_org_id: companyId,
        p_modules: modules,
      })

      if (
        rpcError &&
        rpcError.code !== 'PGRST202' &&
        !rpcError.message.includes('schema cache') &&
        !rpcError.message.includes('Could not find the function')
      ) {
        logger.error('Erro na RPC ao atualizar módulos da empresa', rpcError)
        return { success: false, error: rpcError.message || 'Erro ao salvar os módulos da empresa.' }
      }

      if (rpcError) {
        const { error: deleteError } = await supabase
          .from('organization_dashboard_modules' as any)
          .delete()
          .eq('organization_id', companyId)

        if (deleteError) {
          logger.error('Erro ao limpar os módulos atuais da empresa', deleteError)
          return { success: false, error: deleteError.message || 'Erro ao salvar os módulos da empresa.' }
        }

        if (modules.length > 0) {
          const rows = modules.map((code) => ({
            organization_id: companyId,
            module_code: code,
          }))
          const { error: insertError } = await supabase
            .from('organization_dashboard_modules' as any)
            .insert(rows as any)

          if (insertError) {
            logger.error('Erro ao salvar os módulos da empresa', insertError)
            return { success: false, error: insertError.message || 'Erro ao salvar os módulos da empresa.' }
          }
        }
      }

      swrCache.clear()
      dispatchPlanInvalidation({ organizationId: companyId, reason: 'company-modules-updated' })

      return { success: true, data: undefined }
    } catch (err) {
      logger.error('Exceção ao atualizar módulos da empresa', err)
      return { success: false, error: 'Erro ao salvar os módulos da empresa.' }
    }
  },

  /**
   * Obtém os módulos liberados para uma organização específica.
   */
  async getCompanyModules(companyId: UUID): Promise<DashboardModuleCode[]> {
    try {
      // 1. Tenta carregar da tabela organization_dashboard_modules
      const { data, error } = await supabase
        .from('organization_dashboard_modules' as any)
        .select('module_code')
        .eq('organization_id', companyId)

      if (!error && Array.isArray(data)) {
        return data.map((r: any) => r.module_code as DashboardModuleCode)
      }

      if (error) {
        logger.error('Erro ao carregar módulos da empresa no Supabase', error)
        return []
      }
      return []
    } catch (err) {
      logger.error('Exceção ao carregar páginas liberadas para a empresa', err)
      return []
    }
  },

  /**
   * Cadastra uma nova empresa criando um usuário com permissões de administrador.
   */
  async registerCompanyWithAdmin(
    params: RegisterCompanyParams,
  ): Promise<ServiceResult<{ organizationId: UUID; slug: string }>> {
    try {
      const cleanSlug = params.slug
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '')

      const cleanPassword = params.adminPassword && params.adminPassword.length >= 6
        ? params.adminPassword
        : 'admin@123'

      const cleanEmail = params.adminEmail.trim().toLowerCase()
      const cleanAdminName = params.adminName.trim()
      const cleanAdminPhone = params.adminPhone?.trim() || null

      if (params.cnpj && params.cnpj.trim()) {
        const cnpjVal = validateCnpj(params.cnpj)
        if (!cnpjVal.isValid) {
          return { success: false, error: cnpjVal.error || CNPJ_INVALID_ERROR }
        }
      }

      const cleanCnpj = params.cnpj?.trim()
        ? sanitizeCustomerDocument(params.cnpj, 'company')
        : null

      const fullAddress = [
        params.address?.trim(),
        params.addressNumber?.trim() ? `Nº ${params.addressNumber.trim()}` : '',
        params.postalCode?.trim() ? `CEP: ${params.postalCode.trim()}` : '',
      ]
        .filter(Boolean)
        .join(' - ') || params.address?.trim() || null

      // Criar usuário no Supabase Auth via cliente efêmero (sem deslogar a sessão do proprietário)
      // Isso garante que o Supabase GoTrue faça o hash bcrypt nativo (custo correto),
      // crie identidades e tokens de confirmação 100% válidos.
      try {
        const ephemeralAuthClient = createClient(env.supabase.url, env.supabase.anonKey, {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
            detectSessionInUrl: false,
          },
        })

        const signUpRes = await ephemeralAuthClient.auth.signUp({
          email: cleanEmail,
          password: cleanPassword,
          options: {
            data: {
              display_name: cleanAdminName,
              phone: cleanAdminPhone,
            },
          },
        })

        if (signUpRes.error) {
          // Se o erro for que o usuário já existe, continuamos normalmente
          logger.info('Nota sobre cadastro auth do admin:', { message: signUpRes.error.message })
        }
      } catch (e) {
        logger.warn('Aviso ao registrar usuário via ephemeral auth client', { error: String(e) })
      }

      const effectiveTrialDays =
        typeof params.trialDays === 'number' && Number.isFinite(params.trialDays)
          ? Math.max(0, Math.floor(params.trialDays))
          : 30
      const trialEndsAtDate =
        effectiveTrialDays > 0
          ? new Date(Date.now() + effectiveTrialDays * 24 * 60 * 60 * 1000).toISOString()
          : null

      // 1. Tenta a RPC atômica completa respeitando a quantidade de dias de teste configurada
      const { data, error } = await supabase.rpc('admin_register_company_with_admin', {
        p_org_name: params.name.trim(),
        p_org_slug: cleanSlug,
        p_admin_name: cleanAdminName,
        p_admin_email: cleanEmail,
        p_admin_password: cleanPassword,
        p_modules: params.modules,
        p_trial_days: effectiveTrialDays,
      })

      // 2. Se a RPC não foi instalada no Supabase ainda (erro de schema cache), aciona o fallback resiliente
      if (
        error &&
        (error.message.includes('Could not find the function') ||
          error.message.includes('schema cache') ||
          (error as any).code === 'PGRST202')
      ) {
        logger.warn('RPC admin_register_company_with_admin não encontrada no Supabase. Usando fallback via createOrganization...')

        const { data: authData } = await supabase.auth.getUser()
        const currentUser = authData?.user

        if (!currentUser) {
          return { success: false, error: 'Usuário não autenticado.' }
        }

        // Cria a organização vinculada ao usuário mestre atual
        const createOrgRes = await organizationService.createOrganization(
          params.name.trim(),
          cleanSlug,
          currentUser.id,
        )

        if (!createOrgRes.success) {
          return { success: false, error: createOrgRes.error }
        }

        const newOrgId = createOrgRes.data

        // Cria/adiciona o administrador na nova organização se o email for diferente do usuário mestre
        if (cleanEmail && cleanEmail !== currentUser.email?.toLowerCase()) {
          try {
            await organizationService.addMember({
              organizationId: newOrgId,
              email: cleanEmail,
              name: cleanAdminName,
              password: cleanPassword,
              role: 'admin',
              jobTitle: 'Administrador',
              dashboardModules: [],
            })
          } catch (e: any) {
            logger.warn('Aviso ao vincular administrador via addMember fallback', { message: e?.message })
          }

          // Garante vínculo direto na tabela organization_members e profile
          try {
            const { data: profileRecord } = await supabase
              .from('profiles')
              .select('id')
              .eq('email', cleanEmail)
              .maybeSingle()

            if (profileRecord?.id) {
              await supabase.from('organization_members').upsert({
                organization_id: newOrgId,
                user_id: profileRecord.id,
                role: 'admin',
              } as any)
            }
          } catch {
            // ignore
          }
        }

        // Atualiza admin_email, admin_name e dados cadastrais na organização criada
        try {
          await supabase.from('organizations').update({
            admin_email: cleanEmail,
            admin_name: cleanAdminName,
            cnpj: cleanCnpj,
            address: fullAddress,
            address_postal_code: params.postalCode?.trim() || null,
            address_number: params.addressNumber?.trim() || null,
            whatsapp: cleanAdminPhone,
            responsible: params.responsible?.trim() || null,
            notes: params.notes?.trim() || null,
            trial_ends_at: trialEndsAtDate,
          } as any).eq('id', newOrgId)
        } catch {
          // ignore
        }

        if (cleanAdminPhone) {
          try {
            await supabase.from('profiles').update({ phone: cleanAdminPhone } as any).eq('email', cleanEmail)
          } catch {
            // ignore
          }
        }

        // Salva módulos na tabela organization_dashboard_modules se ela existir
        try {
          await supabase.from('organization_dashboard_modules' as any).delete().eq('organization_id', newOrgId)
          if (params.modules.length > 0) {
            await supabase.from('organization_dashboard_modules' as any).insert(
              params.modules.map((m) => ({ organization_id: newOrgId, module_code: m })) as any
            )
          }
        } catch {
          // ignore
        }

        return {
          success: true,
          data: {
            organizationId: newOrgId,
            slug: cleanSlug,
          },
        }
      }

      if (error) {
        logger.error('Erro na RPC admin_register_company_with_admin', error)
        return { success: false, error: error.message || 'Não foi possível cadastrar a empresa.' }
      }

      const orgId = (data as any)?.organizationId || (data as any)?.organization_id
      if (orgId) {
        try {
          await supabase.from('organizations').update({
            cnpj: cleanCnpj,
            address: fullAddress,
            address_postal_code: params.postalCode?.trim() || null,
            address_number: params.addressNumber?.trim() || null,
            whatsapp: cleanAdminPhone,
            responsible: params.responsible?.trim() || null,
            notes: params.notes?.trim() || null,
            trial_ends_at: trialEndsAtDate,
          } as any).eq('id', orgId)
        } catch {
          // ignore
        }

        if (cleanAdminPhone) {
          try {
            await supabase.from('profiles').update({ phone: cleanAdminPhone } as any).eq('email', cleanEmail)
          } catch {
            // ignore
          }
        }
      }

      return {
        success: true,
        data: {
          organizationId: orgId,
          slug: cleanSlug,
        },
      }
    } catch (err: any) {
      logger.error('Exceção ao cadastrar empresa', err)
      return { success: false, error: err?.message || 'Erro inesperado ao cadastrar empresa.' }
    }
  },

  /**
   * Auto-cadastro público de empresa com período de testes de 30 dias.
   * Não exige autenticação prévia de proprietário, sendo aberto para visitantes em /cadastrar-empresa.
   */
  async publicRegisterCompanyWithAdmin(
    params: RegisterCompanyParams & { planId?: string },
  ): Promise<ServiceResult<{ organizationId: UUID; slug: string }>> {
    try {
      const cleanSlug = params.slug
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '')

      const cleanPassword =
        params.adminPassword && params.adminPassword.length >= 6
          ? params.adminPassword
          : 'admin@123'

      const cleanEmail = params.adminEmail.trim().toLowerCase()
      const cleanAdminName = params.adminName.trim()
      const cleanAdminPhone = params.adminPhone?.trim() || null

      if (params.cnpj && params.cnpj.trim()) {
        const cnpjVal = validateCnpj(params.cnpj)
        if (!cnpjVal.isValid) {
          return { success: false, error: cnpjVal.error || CNPJ_INVALID_ERROR }
        }
      }

      const cleanCnpj = params.cnpj?.trim()
        ? sanitizeCustomerDocument(params.cnpj, 'company')
        : null

      const fullAddress = [
        params.address?.trim(),
        params.addressNumber?.trim() ? `Nº ${params.addressNumber.trim()}` : '',
        params.postalCode?.trim() ? `CEP: ${params.postalCode.trim()}` : '',
      ]
        .filter(Boolean)
        .join(', ')

      const effectiveTrialDays =
        typeof params.trialDays === 'number' && Number.isFinite(params.trialDays)
          ? Math.max(0, Math.floor(params.trialDays))
          : 30
      const trialEndsAtDate =
        effectiveTrialDays > 0
          ? new Date(Date.now() + effectiveTrialDays * 24 * 60 * 60 * 1000).toISOString()
          : null

      // 1. Tenta a RPC pública que aceita anon/authenticated
      const { data, error } = await supabase.rpc('public_register_company_with_admin', {
        p_org_name: params.name.trim(),
        p_org_slug: cleanSlug,
        p_admin_name: cleanAdminName,
        p_admin_email: cleanEmail,
        p_admin_password: cleanPassword,
        p_modules: params.modules,
        p_trial_days: effectiveTrialDays,
        p_cnpj: cleanCnpj,
        p_responsible_name: params.responsible?.trim() || cleanAdminName,
        p_whatsapp: cleanAdminPhone,
        p_address_street: fullAddress || null,
        p_address_number: params.addressNumber?.trim() || null,
        p_address_postal_code: params.postalCode?.trim() || null,
        p_notes: params.notes?.trim() || null,
        p_plan_id: params.planId || null,
      })

      if (!error && data) {
        const orgId = (data as any)?.organizationId || (data as any)?.organization_id
        return {
          success: true,
          data: {
            organizationId: orgId,
            slug: (data as any)?.slug || cleanSlug,
          },
        }
      }

      // 2. Se a RPC não foi instalada ainda (erro de schema cache ou PGRST202), executa o fallback resiliente via Supabase Auth + OrganizationService
      logger.warn('RPC public_register_company_with_admin indisponível no momento. Executando fallback resiliente...', {
        error: error?.message,
      })

      // Cria/autentica o usuário pelo Auth client
      let targetUserId: string | null = null

      const signUpRes = await supabase.auth.signUp({
        email: cleanEmail,
        password: cleanPassword,
        options: {
          data: {
            display_name: cleanAdminName,
            phone: cleanAdminPhone,
          },
        },
      })

      if (signUpRes.data?.user?.id) {
        targetUserId = signUpRes.data.user.id
      } else {
        const signInRes = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password: cleanPassword,
        })
        if (signInRes.data?.user?.id) {
          targetUserId = signInRes.data.user.id
        }
      }

      if (!targetUserId) {
        const isAlreadyRegistered =
          signUpRes.error?.message?.toLowerCase().includes('already registered') ||
          signUpRes.error?.message?.toLowerCase().includes('user already exists') ||
          (signUpRes.error as any)?.code === 'user_already_exists'

        if (isAlreadyRegistered) {
          return {
            success: false,
            error:
              'Este e-mail já está cadastrado no sistema. Se esta conta pertence a você, informe a senha correta cadastrada anteriormente para vincular sua nova empresa, ou faça login primeiro.',
          }
        }

        return {
          success: false,
          error:
            signUpRes.error?.message ||
            'Não foi possível cadastrar a conta de acesso. Verifique os dados.',
        }
      }

      // Cria a organização vinculada ao usuário
      const createOrgRes = await organizationService.createOrganization(
        params.name.trim(),
        cleanSlug,
        targetUserId,
      )

      if (!createOrgRes.success) {
        if (createOrgRes.error?.includes('42501') || createOrgRes.error?.includes('permission denied')) {
          return {
            success: false,
            error:
              'A criação pública de empresas requer a execução da migration 00138 no Supabase SQL Editor para liberar as permissões no banco de dados.',
          }
        }
        return { success: false, error: createOrgRes.error || 'Erro ao criar organização.' }
      }

      if (!createOrgRes.data) {
        return { success: false, error: 'Erro ao criar organização.' }
      }

      const newOrgId = createOrgRes.data

      try {
        await supabase
          .from('organizations')
          .update({
            admin_email: cleanEmail,
            admin_name: cleanAdminName,
            cnpj: cleanCnpj,
            address: fullAddress,
            address_postal_code: params.postalCode?.trim() || null,
            address_number: params.addressNumber?.trim() || null,
            whatsapp: cleanAdminPhone,
            responsible: params.responsible?.trim() || cleanAdminName,
            notes: params.notes?.trim() || null,
            trial_ends_at: trialEndsAtDate,
            access_plan_id: params.planId || null,
          } as any)
          .eq('id', newOrgId)
      } catch {
        // ignore
      }

      try {
        await supabase
          .from('organization_members')
          .upsert({
            organization_id: newOrgId,
            user_id: targetUserId,
            role: 'admin',
          } as any)
      } catch {
        // ignore
      }

      try {
        await supabase
          .from('organization_dashboard_modules' as any)
          .delete()
          .eq('organization_id', newOrgId)
        if (params.modules.length > 0) {
          await supabase.from('organization_dashboard_modules' as any).insert(
            params.modules.map((m) => ({ organization_id: newOrgId, module_code: m })) as any,
          )
        }
      } catch {
        // ignore
      }

      return {
        success: true,
        data: {
          organizationId: newOrgId,
          slug: cleanSlug,
        },
      }
    } catch (err: any) {
      logger.error('Exceção no auto-cadastro de empresa', err)
      return { success: false, error: err?.message || 'Erro inesperado ao cadastrar empresa.' }
    }
  },

  /**
   * Consulta os usuários cadastrados em uma empresa (Restrito ao Proprietário).
   */
  async getCompanyUsers(companyId: UUID): Promise<ServiceResult<CompanyUserItem[]>> {
    try {
      const { data, error } = await supabase.rpc('admin_get_company_users', {
        p_org_id: companyId,
      })

      if (!error && Array.isArray(data)) {
        return {
          success: true,
          data: data.map((row: any) => ({
            userId: row.user_id,
            displayName: row.display_name || 'Usuário',
            email: row.email || '',
            phone: row.phone || null,
            role: row.role || 'member',
            jobTitle: row.job_title || null,
            createdAt: row.created_at,
          })),
        }
      }

      logger.warn('RPC admin_get_company_users falhou; consultando membros remotos', {
        message: error?.message,
      })
      const membersRes = await organizationService.getMembersWithDetails(companyId)
      if (membersRes.success) {
        return {
          success: true,
          data: membersRes.data.map((member) => ({
            userId: member.userId,
            displayName: member.displayName || 'Usuário',
            email: member.email || '',
            phone: member.phone || null,
            role: member.role || 'member',
            jobTitle: member.jobTitle || (member.role === 'admin' ? 'Administrador da Empresa' : null),
            createdAt: member.createdAt,
          })),
        }
      }

      const { data: rawMembers, error: rawMembersError } = await supabase
        .from('organization_members')
        .select('user_id, role, job_title, created_at')
        .eq('organization_id', companyId)

      if (rawMembersError) {
        logger.error('Erro ao consultar membros da empresa no Supabase', rawMembersError)
        return { success: false, error: 'Não foi possível carregar os usuários da organização.' }
      }

      const userIds = (rawMembers ?? []).map((member) => member.user_id)
      if (userIds.length === 0) {
        return { success: true, data: [] }
      }

      const { data: profiles, error: profilesError } = await supabase
        .from('profiles')
        .select('id, display_name, email, phone')
        .in('id', userIds)

      if (profilesError) {
        logger.error('Erro ao carregar perfis de membros no Supabase', profilesError)
        return { success: false, error: 'Não foi possível carregar os perfis dos usuários.' }
      }

      const profileMap = new Map((profiles ?? []).map((profile) => [profile.id, profile]))
      return {
        success: true,
        data: (rawMembers ?? []).map((member) => {
          const profile = profileMap.get(member.user_id)
          return {
            userId: member.user_id,
            displayName: profile?.display_name || 'Usuário',
            email: profile?.email || '',
            phone: profile?.phone || null,
            role: member.role || 'member',
            jobTitle: member.job_title || null,
            createdAt: member.created_at,
          }
        }),
      }
    } catch (err) {
      logger.error('Exceção ao listar usuários da empresa', err)
      return { success: false, error: 'Erro inesperado ao listar usuários.' }
    }
  },

  /**
   * Atualiza informações cadastrais de um usuário da empresa (nome, e-mail, telefone, cargo e perfil).
   */
  async updateCompanyUser(
    companyId: UUID,
    userId: UUID,
    params: {
      name: string
      email: string
      phone?: string | null
      jobTitle?: string | null
      role?: 'admin' | 'member'
    },
  ): Promise<ServiceResult<void>> {
    try {
      const cleanPhone = params.phone ? params.phone.replace(/\D/g, '') : null

      const { data, error } = await supabase.rpc('admin_update_company_user', {
        p_org_id: companyId,
        p_user_id: userId,
        p_name: params.name.trim(),
        p_email: params.email.trim(),
        p_phone: cleanPhone || null,
        p_job_title: params.jobTitle?.trim() || null,
        p_role: params.role || 'member',
      })

      // Atualiza também na tabela profiles diretamente
      try {
        await supabase
          .from('profiles')
          .update({
            display_name: params.name.trim(),
            email: params.email.trim(),
            phone: cleanPhone || null,
          } as any)
          .eq('id', userId)
      } catch {
        // ignore
      }

      if (error) {
        logger.error('Erro na RPC admin_update_company_user', error)
        return { success: false, error: error.message || 'Não foi possível atualizar o usuário.' }
      }

      if (data && !data.success) {
        return { success: false, error: data.error || 'Erro ao atualizar usuário.' }
      }

      if (isSystemOwner(params.email) || isSystemOwner(userId)) {
        registerSystemOwnerEmail(params.email)
      }

      return { success: true, data: undefined }
    } catch (err) {
      logger.error('Exceção ao atualizar usuário da empresa', err)
      return { success: false, error: 'Erro inesperado ao atualizar usuário.' }
    }
  },

  /**
   * Redefine a senha de um usuário cadastrado na empresa (Restrito ao Proprietário).
   */
  async resetCompanyUserPassword(
    companyId: UUID,
    userId: UUID | string,
    newPassword: string,
    userEmail?: string,
  ): Promise<ServiceResult<void>> {
    try {
      const cleanPassword = newPassword.trim()
      if (cleanPassword.length < 6) {
        return { success: false, error: 'A senha deve conter no mínimo 6 caracteres.' }
      }

      const cleanEmail = userEmail?.trim().toLowerCase() || null

      // 1. Chama a RPC administrativa segura que atualiza auth.users e auth.identities no banco remoto
      const { error: rpcError } = await supabase.rpc('admin_reset_company_user_password', {
        p_org_id: companyId,
        p_user_id: String(userId),
        p_new_password: cleanPassword,
        p_user_email: cleanEmail,
      })

      if (rpcError) {
        logger.error('Erro na RPC admin_reset_company_user_password', rpcError)
        return {
          success: false,
          error: rpcError.message || 'Não foi possível redefinir a senha do usuário.',
        }
      }

      return { success: true, data: undefined }
    } catch (err: any) {
      logger.error('Exceção ao redefinir senha do usuário da empresa', err)
      return { success: false, error: err?.message || 'Erro ao redefinir a senha do usuário.' }
    }
  },
}
