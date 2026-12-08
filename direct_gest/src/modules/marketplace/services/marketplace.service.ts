import { supabase } from '@app/config/supabase'
import { logger } from '@shared/lib/logger'
import type { ServiceResult, UUID } from '@shared/types/common'
import {
  validateCustomerDocument,
  sanitizeCustomerDocument,
  CPF_INVALID_ERROR,
  CNPJ_INVALID_ERROR,
} from '@modules/customers/utils/customer-document'
import type {
  MarketplaceProduct,
  MarketplaceCustomer,
  MarketplaceOrderCreated,
  MarketplaceOrder,
  MarketplacePaymentMethod,
  MarketplacePaymentTransaction,
  MarketplaceCustomerNotification,
  MarketplaceCustomerQuote,
  MarketplaceStoreCustomization,
  StoreInfo,
} from '../types/marketplace'

const MARKETPLACE_CUSTOMIZATION_STORAGE_PREFIX = 'jb_marketplace_customization_'
const MP_CONFIG_STORAGE_PREFIX = 'jb_org_mp_settings_'

function getCachedMpPaymentStatus(orgId?: string | null): {
  onlinePaymentEnabled: boolean
  mercadoPagoPublicKey: string
} {
  if (!orgId || typeof window === 'undefined') {
    return { onlinePaymentEnabled: false, mercadoPagoPublicKey: '' }
  }
  try {
    const raw = window.localStorage.getItem(`${MP_CONFIG_STORAGE_PREFIX}${orgId}`)
    if (!raw) return { onlinePaymentEnabled: false, mercadoPagoPublicKey: '' }
    const parsed = JSON.parse(raw) as {
      accessToken?: string
      publicKey?: string
      isActive?: boolean
    }
    const enabled = Boolean(
      parsed.isActive && parsed.accessToken && parsed.accessToken.trim().length > 10,
    )
    return {
      onlinePaymentEnabled: enabled,
      mercadoPagoPublicKey: parsed.publicKey || '',
    }
  } catch {
    return { onlinePaymentEnabled: false, mercadoPagoPublicKey: '' }
  }
}

function getCachedStoreCustomization(orgId?: string | null): MarketplaceStoreCustomization | null {
  if (!orgId || typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(`${MARKETPLACE_CUSTOMIZATION_STORAGE_PREFIX}${orgId}`)
    if (!raw) return null
    return JSON.parse(raw) as MarketplaceStoreCustomization
  } catch {
    return null
  }
}

function setCachedStoreCustomization(orgId: string, customization: MarketplaceStoreCustomization): void {
  if (!orgId || typeof window === 'undefined') return
  try {
    window.localStorage.setItem(
      `${MARKETPLACE_CUSTOMIZATION_STORAGE_PREFIX}${orgId}`,
      JSON.stringify(customization),
    )
  } catch {
    // Ignorar falha de quota do localStorage
  }
}

function normalizeStoreCustomization(
  raw?: Partial<MarketplaceStoreCustomization> | null,
  fallbackLogoUrl?: string | null,
): MarketplaceStoreCustomization {
  const src = raw && typeof raw === 'object' ? raw : {}
  return {
    storeDisplayName: src.storeDisplayName?.trim() || null,
    storeTagline: src.storeTagline?.trim() || null,
    badgeText: src.badgeText?.trim() || null,
    logoUrl: src.logoUrl || fallbackLogoUrl || null,
    primaryColor: src.primaryColor?.trim() || '#7c3aed',
    bannerBadge: src.bannerBadge?.trim() || null,
    bannerTitle: src.bannerTitle?.trim() || null,
    bannerSubtitle: src.bannerSubtitle?.trim() || null,
    bannerImageUrl: src.bannerImageUrl || null,
    whatsappNumber: src.whatsappNumber?.trim() || null,
    contactEmail: src.contactEmail?.trim() || null,
    businessHours: src.businessHours?.trim() || null,
    storeAddress: src.storeAddress?.trim() || null,
    footerText: src.footerText?.trim() || null,
    showStockQuantity: src.showStockQuantity !== undefined ? Boolean(src.showStockQuantity) : true,
  }
}

interface RpcResponse<T = unknown> {
  success: boolean
  error?: string
  message?: string
  data?: T
  [key: string]: unknown
}

function getApiBaseUrl(): string {
  return ''
}

export const RESERVED_STORE_SLUGS = new Set([
  'login',
  'logout',
  'register',
  'cadastrar-empresa',
  'dashboard',
  'admin',
  'marketplace',
  'orcafacil',
  'cash',
  'agenda',
  'migration',
  'settings',
  'planos',
  'modulos',
  'apresentacao',
  'site',
  'privacy',
  'politica-de-privacidade',
  'terms',
  'forgot-password',
  'reset-password',
  'pix-checkout',
  'portal',
  'api',
  'assets',
])

export function normalizeStoreSlug(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-\s]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function validateStoreSlugFormat(raw: string): {
  valid: boolean
  normalized: string
  error?: string
} {
  const normalized = normalizeStoreSlug(raw)
  if (!normalized) {
    return { valid: false, normalized: '', error: 'Informe um nome para o link da sua loja.' }
  }
  if (normalized.length < 3) {
    return {
      valid: false,
      normalized,
      error: 'O nome da loja deve ter pelo menos 3 caracteres.',
    }
  }
  if (normalized.length > 40) {
    return {
      valid: false,
      normalized,
      error: 'O nome da loja deve ter no máximo 40 caracteres.',
    }
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Use apenas letras minúsculas, números e hífen (sem espaços ou acentos).',
    }
  }
  if (RESERVED_STORE_SLUGS.has(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Este nome é reservado pelo sistema. Escolha outro nome para a sua loja.',
    }
  }
  return { valid: true, normalized }
}

export const marketplaceService = {
  /**
   * Obtém informações da loja/organização para cabeçalho, status do pagamento online, identificação e customização da vitrine
   */
  async getStoreInfo(orgId?: string | null, slug?: string | null): Promise<ServiceResult<StoreInfo>> {
    try {
      const { data: rpcData, error: rpcError } = await supabase.rpc('public_marketplace_get_store_info', {
        p_org_id: orgId || null,
        p_slug: slug || null,
      })

      const response = rpcData as RpcResponse<{ organization: StoreInfo }> | null

      if (!rpcError && response?.success && response.organization) {
        const orgData = response.organization as unknown as StoreInfo & {
          marketplaceCustomization?: MarketplaceStoreCustomization
        }
        const localCache = getCachedStoreCustomization(orgData.id)
        const rawCustomization =
          orgData.customization && Object.keys(orgData.customization).length > 0
            ? { ...(localCache || {}), ...orgData.customization }
            : orgData.marketplaceCustomization && Object.keys(orgData.marketplaceCustomization).length > 0
              ? { ...(localCache || {}), ...orgData.marketplaceCustomization }
              : localCache || {}

        const normalizedCustomization = normalizeStoreCustomization(rawCustomization, orgData.logoUrl)
        const cachedMp = getCachedMpPaymentStatus(orgData.id)

        return {
          success: true,
          data: {
            ...orgData,
            onlinePaymentEnabled: Boolean(orgData.onlinePaymentEnabled || cachedMp.onlinePaymentEnabled),
            mercadoPagoPublicKey: orgData.mercadoPagoPublicKey || cachedMp.mercadoPagoPublicKey,
            logoUrl: normalizedCustomization.logoUrl ?? orgData.logoUrl ?? null,
            customization: normalizedCustomization,
          },
        }
      }

      let query = supabase
        .from('organizations')
        .select('id, name, slug, logo_url, pdv_background_url, marketplace_customization')
        .eq('is_active', true)
      if (orgId) {
        query = query.eq('id', orgId)
      } else if (slug) {
        query = query.eq('slug', slug)
      }

      let { data, error } = await query.order('created_at', { ascending: true }).limit(1).maybeSingle()

      if (error) {
        // Fallback caso a coluna marketplace_customization ainda não exista no banco
        let fallbackQuery = supabase
          .from('organizations')
          .select('id, name, slug, logo_url, pdv_background_url')
          .eq('is_active', true)
        if (orgId) {
          fallbackQuery = fallbackQuery.eq('id', orgId)
        } else if (slug) {
          fallbackQuery = fallbackQuery.eq('slug', slug)
        }
        const fallbackRes = await fallbackQuery.order('created_at', { ascending: true }).limit(1).maybeSingle()
        data = fallbackRes.data as any
        error = fallbackRes.error
      }

      if (error || !data) {
        return { success: false, error: 'Loja não encontrada ou inativa.' }
      }

      const localCache = getCachedStoreCustomization(data.id)
      const dbCustom = (data as any).marketplace_customization as MarketplaceStoreCustomization | undefined
      const mergedCustomization = normalizeStoreCustomization(
        {
          ...(localCache || {}),
          ...(dbCustom && typeof dbCustom === 'object' ? dbCustom : {}),
        },
        (data as any).logo_url ?? (data as any).pdv_background_url ?? null,
      )

      const cachedMp = getCachedMpPaymentStatus(data.id)

      return {
        success: true,
        data: {
          id: data.id,
          name: data.name,
          slug: data.slug,
          logoUrl: mergedCustomization.logoUrl ?? (data as any).logo_url ?? null,
          onlinePaymentEnabled: cachedMp.onlinePaymentEnabled,
          mercadoPagoPublicKey: cachedMp.mercadoPagoPublicKey,
          customization: mergedCustomization,
        },
      }
    } catch (err) {
      logger.error('Erro ao obter dados da loja', err)
      return { success: false, error: 'Falha ao carregar informações da loja.' }
    }
  },

  /**
   * Obtém as configurações de customização do Marketplace da empresa
   */
  async getStoreCustomization(orgId: UUID): Promise<ServiceResult<MarketplaceStoreCustomization>> {
    try {
      const localCache = getCachedStoreCustomization(orgId)

      const { data: rpcData, error: rpcError } = await supabase.rpc('org_get_marketplace_customization', {
        p_org_id: orgId,
      })

      const res = rpcData as (RpcResponse & {
        customization?: MarketplaceStoreCustomization
        logoUrl?: string | null
      }) | null

      if (!rpcError && res?.success) {
        const merged = normalizeStoreCustomization(
          {
            ...(localCache || {}),
            ...(res.customization || {}),
          },
          res.logoUrl ?? null,
        )
        setCachedStoreCustomization(orgId, merged)
        return { success: true, data: merged }
      }

      const storeRes = await this.getStoreInfo(orgId, null)
      if (storeRes.success && storeRes.data.customization) {
        return { success: true, data: storeRes.data.customization }
      }

      return {
        success: true,
        data: normalizeStoreCustomization(localCache, null),
      }
    } catch (err) {
      logger.error('Erro ao carregar customização do marketplace', err)
      return {
        success: true,
        data: normalizeStoreCustomization(getCachedStoreCustomization(orgId), null),
      }
    }
  },

  /**
   * Valida formato, palavras reservadas e disponibilidade do nome/slug da loja no banco
   */
  async checkStoreSlugAvailability(
    orgId: UUID,
    rawSlug: string,
  ): Promise<
    ServiceResult<{
      available: boolean
      normalized: string
      isCurrentOwner: boolean
      message: string
    }>
  > {
    const check = validateStoreSlugFormat(rawSlug)
    if (!check.valid) {
      return {
        success: true,
        data: {
          available: false,
          normalized: check.normalized,
          isCurrentOwner: false,
          message: check.error || 'Nome de loja inválido.',
        },
      }
    }

    const normalized = check.normalized
    try {
      const { data: rpcData, error: rpcError } = await supabase.rpc('public_marketplace_get_store_info', {
        p_org_id: null,
        p_slug: normalized,
      })

      const response = rpcData as { success?: boolean; organization?: { id?: string } } | null
      if (!rpcError && response) {
        if (response.success && response.organization?.id) {
          if (response.organization.id === orgId) {
            return {
              success: true,
              data: {
                available: true,
                normalized,
                isCurrentOwner: true,
                message: 'Este já é o link ativo da sua loja.',
              },
            }
          }
          return {
            success: true,
            data: {
              available: false,
              normalized,
              isCurrentOwner: false,
              message: 'Este nome já está em uso por outra loja. Escolha outro nome.',
            },
          }
        }
        return {
          success: true,
          data: {
            available: true,
            normalized,
            isCurrentOwner: false,
            message: 'Nome disponível! Você pode usar este link para a sua loja.',
          },
        }
      }

      // Fallback direto na tabela organizations
      const { data: existing, error: queryError } = await supabase
        .from('organizations')
        .select('id')
        .eq('slug', normalized)
        .maybeSingle()

      if (queryError) {
        return { success: false, error: 'Não foi possível validar o nome da loja agora.' }
      }
      if (existing && existing.id !== orgId) {
        return {
          success: true,
          data: {
            available: false,
            normalized,
            isCurrentOwner: false,
            message: 'Este nome já está em uso por outra loja. Escolha outro nome.',
          },
        }
      }
      return {
        success: true,
        data: {
          available: true,
          normalized,
          isCurrentOwner: existing?.id === orgId,
          message:
            existing?.id === orgId
              ? 'Este já é o link ativo da sua loja.'
              : 'Nome disponível! Você pode usar este link para a sua loja.',
        },
      }
    } catch (err) {
      logger.error('Erro ao validar slug da loja', err)
      return { success: false, error: 'Erro inesperado ao validar o nome da loja.' }
    }
  },

  /**
   * Salva o nome/slug personalizado da loja em organizations.slug
   */
  async saveStoreSlug(orgId: UUID, rawSlug: string): Promise<ServiceResult<{ slug: string }>> {
    const availability = await this.checkStoreSlugAvailability(orgId, rawSlug)
    if (!availability.success) {
      return { success: false, error: availability.error }
    }
    if (!availability.data.available) {
      return { success: false, error: availability.data.message }
    }

    const slug = availability.data.normalized
    try {
      // 1. Tenta via RPC SECURITY DEFINER (funciona para owner, admin, MOD-07, MOD-13 e superadmin)
      const { data: rpcData, error: rpcError } = await supabase.rpc('org_update_marketplace_slug', {
        p_org_id: orgId,
        p_slug: slug,
      })

      if (!rpcError && rpcData) {
        const res = rpcData as { success?: boolean; slug?: string; message?: string }
        if (res.success) {
          return { success: true, data: { slug: res.slug || slug } }
        }
        return {
          success: false,
          error: res.message || 'Não foi possível salvar o link da loja.',
        }
      }

      // 2. Fallback direto na tabela organizations verificando se a linha foi realmente atualizada
      const { data: updatedRows, error } = await supabase
        .from('organizations')
        .update({ slug })
        .eq('id', orgId)
        .select('id, slug')

      if (error) {
        if (error.code === '23505') {
          return {
            success: false,
            error: 'Este nome já está em uso por outra loja. Escolha outro nome.',
          }
        }
        logger.error('Erro ao salvar slug da loja', error)
        return {
          success: false,
          error:
            error.message && /desenvolvimento|teste|slug/i.test(error.message)
              ? 'Esta empresa de desenvolvimento tem o slug interno protegido. Aplique a migration 00148 no Supabase para salvar o link personalizado do Marketplace (marketplace_slug).'
              : error.message || 'Não foi possível salvar o link da loja.',
        }
      }

      if (!updatedRows || updatedRows.length === 0) {
        return {
          success: false,
          error:
            'Sem permissão para alterar o slug diretamente. Aplique a migration 00148 no Supabase ou entre como administrador da empresa.',
        }
      }

      return { success: true, data: { slug: updatedRows[0].slug || slug } }
    } catch (err) {
      logger.error('Exceção ao salvar slug da loja', err)
      return { success: false, error: 'Erro inesperado ao salvar o link da loja.' }
    }
  },

  /**
   * Salva as configurações de customização do Marketplace da empresa no banco e em cache local
   */
  async saveStoreCustomization(
    orgId: UUID,
    customization: MarketplaceStoreCustomization,
  ): Promise<ServiceResult<MarketplaceStoreCustomization>> {
    try {
      const normalized = normalizeStoreCustomization(customization, customization.logoUrl)
      setCachedStoreCustomization(orgId, normalized)

      const { data: rpcData, error: rpcError } = await supabase.rpc('org_save_marketplace_customization', {
        p_org_id: orgId,
        p_customization: normalized,
        p_logo_url: normalized.logoUrl ?? null,
      })

      const res = rpcData as (RpcResponse & { customization?: MarketplaceStoreCustomization }) | null
      if (!rpcError && res?.success) {
        return { success: true, data: normalized }
      }

      // Fallback direto na tabela organizations
      const updatePayload: Record<string, unknown> = {
        marketplace_customization: normalized,
        logo_url: normalized.logoUrl ?? null,
      }

      const { error: updateErr } = await supabase
        .from('organizations')
        .update(updatePayload)
        .eq('id', orgId)

      if (updateErr) {
        // Caso a coluna marketplace_customization ainda não exista, ao menos atualiza logo_url
        if (normalized.logoUrl !== undefined) {
          await supabase
            .from('organizations')
            .update({ logo_url: normalized.logoUrl })
            .eq('id', orgId)
        }
      }

      return { success: true, data: normalized }
    } catch (err) {
      logger.error('Erro ao salvar customização do marketplace', err)
      return {
        success: false,
        error: 'Não foi possível salvar a customização do Marketplace.',
      }
    }
  },

  /**
   * Lista apenas produtos elegíveis para o Marketplace:
   * - Flag "Disponibilizar na loja" ativada (available_in_store = true)
   * - Quantidade disponível maior que zero (quantity_on_hand - reservas ativas > 0)
   * - Ativo e apto para comercialização (is_active = true, can_sell = true, deleted_at IS NULL)
   */
  async getProducts(orgId: UUID): Promise<ServiceResult<MarketplaceProduct[]>> {
    try {
      const { data: rpcData, error: rpcError } = await supabase.rpc('public_marketplace_get_products', {
        p_org_id: orgId,
      })

      const response = rpcData as (RpcResponse<{ products: MarketplaceProduct[] }> & {
        products?: MarketplaceProduct[]
      }) | null

      if (!rpcError && response?.success && Array.isArray(response.products)) {
        return { success: true, data: response.products }
      }

      const { data, error } = await supabase
        .from('inventory_items')
        .select(
          'id, name, description, category, subcategory, brand, model, unit, unit_price, promotional_price, quantity_on_hand, image_path, sku, is_active, can_sell, available_in_store, deleted_at',
        )
        .eq('organization_id', orgId)
        .eq('available_in_store', true)
        .eq('is_active', true)
        .eq('can_sell', true)
        .is('deleted_at', null)
        .gt('quantity_on_hand', 0)
        .order('name', { ascending: true })

      if (error) {
        logger.error('Erro ao listar produtos do marketplace', error)
        return { success: false, error: 'Não foi possível carregar os produtos do catálogo.' }
      }

      const products: MarketplaceProduct[] = (data ?? []).map((row: any) => {
        const unitPriceNum = Number(row.unit_price || 0)
        const promoNum = row.promotional_price ? Number(row.promotional_price) : 0
        const hasPromo = promoNum > 0 && promoNum < unitPriceNum
        return {
          id: row.id,
          name: row.name,
          description: row.description,
          category: row.category,
          subcategory: row.subcategory,
          brand: row.brand,
          model: row.model,
          unit: row.unit,
          unitPrice: hasPromo ? String(promoNum.toFixed(2)) : String(unitPriceNum.toFixed(2)),
          originalPrice: String(unitPriceNum.toFixed(2)),
          promotionalPrice: hasPromo ? String(promoNum.toFixed(2)) : null,
          quantityOnHand: String(row.quantity_on_hand),
          imagePath: row.image_path,
          sku: row.sku,
        }
      })

      return { success: true, data: products }
    } catch (err) {
      logger.error('Erro inesperado ao listar produtos do marketplace', err)
      return { success: false, error: 'Erro inesperado ao carregar catálogo.' }
    }
  },

  /**
   * Consulta cliente por CPF ou CNPJ na base do Direct Gest
   */
  async checkCustomerByCpf(
    orgId: UUID,
    documentInput: string,
  ): Promise<ServiceResult<{ found: boolean; customer?: MarketplaceCustomer }>> {
    try {
      const rawClean = documentInput.replace(/[.\-/ ]/g, '').toUpperCase()
      const personType = rawClean.length > 11 ? 'company' : 'individual'
      const cleanDoc = sanitizeCustomerDocument(documentInput, personType)
      const validation = validateCustomerDocument(cleanDoc, personType)

      if (!validation.isValid) {
        return {
          success: false,
          error: validation.error ?? (personType === 'company' ? CNPJ_INVALID_ERROR : CPF_INVALID_ERROR),
        }
      }

      const { data: rpcData, error: rpcError } = await supabase.rpc('public_marketplace_check_customer', {
        p_org_id: orgId,
        p_cpf: cleanDoc,
      })

      const response = rpcData as (RpcResponse<{ found: boolean; customer?: MarketplaceCustomer }> & {
        found?: boolean
        customer?: MarketplaceCustomer
      }) | null

      if (!rpcError && response?.success) {
        return {
          success: true,
          data: {
            found: Boolean(response.found),
            customer: response.customer,
          },
        }
      }

      const { data, error } = await supabase
        .from('customers')
        .select('id, name, person_type, document, phone, email, address, postal_code, address_number, notes')
        .eq('organization_id', orgId)
        .eq('document', cleanDoc)
        .maybeSingle()

      if (error) {
        logger.error('Erro ao consultar cliente por documento', error)
        return { success: false, error: 'Falha ao consultar documento.' }
      }

      if (!data) {
        return {
          success: true,
          data: { found: false },
        }
      }

      return {
        success: true,
        data: {
          found: true,
          customer: {
            id: data.id,
            name: data.name,
            personType: ((data as any).person_type as 'individual' | 'company') ?? personType,
            document: data.document ?? cleanDoc,
            phone: data.phone,
            email: data.email,
            address: data.address,
            postalCode: data.postal_code,
            addressNumber: data.address_number,
            notes: data.notes,
          },
        },
      }
    } catch (err) {
      logger.error('Erro inesperado ao consultar cliente por CPF/CNPJ', err)
      return { success: false, error: 'Erro inesperado na verificação do documento.' }
    }
  },

  /**
   * Realiza login do cliente no Marketplace (e-mail ou CPF/CNPJ + senha)
   */
  async loginCustomer(
    orgId: UUID,
    identifier: string,
    password: string,
  ): Promise<ServiceResult<MarketplaceCustomer>> {
    try {
      if (!identifier?.trim()) {
        return { success: false, error: 'Informe seu e-mail ou CPF/CNPJ.' }
      }
      if (!password?.trim()) {
        return { success: false, error: 'Informe sua senha.' }
      }

      const { data: rpcData, error: rpcError } = await supabase.rpc('public_marketplace_login_customer', {
        p_org_id: orgId,
        p_identifier: identifier.trim(),
        p_password: password,
      })

      const response = rpcData as (RpcResponse & { customer?: MarketplaceCustomer }) | null

      if (!rpcError && response?.success && response.customer) {
        return { success: true, data: response.customer }
      }

      if (response && !response.success && response.message) {
        return { success: false, error: response.message }
      }

      return {
        success: false,
        error: 'Não foi possível realizar o login. Verifique suas credenciais.',
      }
    } catch (err) {
      logger.error('Erro ao autenticar cliente no marketplace', err)
      return { success: false, error: 'Erro inesperado ao realizar login.' }
    }
  },

  /**
   * Cadastra ou atualiza cliente no Direct Gest a partir do Marketplace
   */
  async registerCustomer(
    orgId: UUID,
    customerData: MarketplaceCustomer,
  ): Promise<ServiceResult<MarketplaceCustomer>> {
    try {
      if (!customerData.name?.trim()) {
        return { success: false, error: 'O nome completo ou razão social é obrigatório.' }
      }

      const personType = customerData.personType ?? 'individual'
      const cleanDoc = sanitizeCustomerDocument(customerData.document, personType)
      const validation = validateCustomerDocument(cleanDoc, personType)

      if (!validation.isValid) {
        return {
          success: false,
          error: validation.error ?? (personType === 'company' ? CNPJ_INVALID_ERROR : CPF_INVALID_ERROR),
        }
      }

      const { data: rpcData, error: rpcError } = await supabase.rpc('public_marketplace_register_customer', {
        p_org_id: orgId,
        p_customer: {
          id: customerData.id || null,
          name: customerData.name.trim(),
          personType,
          document: cleanDoc,
          phone: customerData.phone?.trim() || null,
          email: customerData.email?.trim() || null,
          password: customerData.password || null,
          address: customerData.address?.trim() || null,
          postalCode: customerData.postalCode?.replace(/\D/g, '') || null,
          addressNumber: customerData.addressNumber?.trim() || null,
          street: customerData.street?.trim() || null,
          neighborhood: customerData.neighborhood?.trim() || null,
          city: customerData.city?.trim() || null,
          state: customerData.state?.trim().toUpperCase() || null,
          complement: customerData.complement?.trim() || null,
          notes: customerData.notes?.trim() || null,
        },
      })

      const response = rpcData as (RpcResponse<{ customer: MarketplaceCustomer }> & {
        customer?: MarketplaceCustomer
      }) | null

      if (!rpcError && response?.success && response.customer) {
        return { success: true, data: response.customer }
      }

      if (response && !response.success && response.message) {
        return { success: false, error: response.message }
      }

      // Fallback direto na tabela customers
      if (customerData.email?.trim()) {
        const { data: emailDup } = await supabase
          .from('customers')
          .select('id, document')
          .eq('organization_id', orgId)
          .ilike('email', customerData.email.trim())
          .maybeSingle()

        if (emailDup && emailDup.document !== cleanDoc && emailDup.id !== customerData.id) {
          return {
            success: false,
            error:
              'Já existe uma conta cadastrada com este e-mail. Por favor, realize o login ou recupere sua senha.',
          }
        }
      }

      const { data: existing } = await supabase
        .from('customers')
        .select('id, name')
        .eq('organization_id', orgId)
        .eq('document', cleanDoc)
        .maybeSingle()

      if (existing && !customerData.id) {
        return {
          success: false,
          error: 'Já existe um cadastro com este CPF/CNPJ. Confirme seus dados ou realize login para continuar.',
        }
      }

      const { data: inserted, error: insertError } = await supabase
        .from('customers')
        .insert({
          organization_id: orgId,
          name: customerData.name.trim(),
          person_type: personType,
          document: cleanDoc,
          phone: customerData.phone?.trim() || null,
          email: customerData.email?.trim() || null,
          address: customerData.address?.trim() || null,
          postal_code: customerData.postalCode?.replace(/\D/g, '') || null,
          address_number: customerData.addressNumber?.trim() || null,
          notes: customerData.notes?.trim() || null,
        })
        .select()
        .single()

      if (insertError || !inserted) {
        logger.error('Erro ao cadastrar cliente no marketplace', insertError)
        return { success: false, error: 'Não foi possível concluir seu cadastro. Tente novamente.' }
      }

      return {
        success: true,
        data: {
          id: inserted.id,
          name: inserted.name,
          personType: inserted.person_type ?? personType,
          document: inserted.document ?? cleanDoc,
          phone: inserted.phone,
          email: inserted.email,
          address: inserted.address,
          postalCode: inserted.postal_code,
          addressNumber: inserted.address_number,
          notes: inserted.notes,
        },
      }
    } catch (err) {
      logger.error('Erro inesperado ao registrar cliente', err)
      return { success: false, error: 'Erro inesperado ao cadastrar cliente.' }
    }
  },

  /**
   * Valida disponibilidade de estoque e preços reais no backend antes de finalizar o checkout
   */
  async validateCartBeforeCheckout(
    orgId: UUID,
    items: Array<{ inventoryItemId: UUID; quantity: number }>,
  ): Promise<
    ServiceResult<{
      subtotal: number
      discount: number
      total: number
    }>
  > {
    try {
      if (!items || items.length === 0) {
        return { success: false, error: 'Seu carrinho está vazio.' }
      }

      const { data: rpcData, error: rpcError } = await supabase.rpc('public_marketplace_validate_cart', {
        p_org_id: orgId,
        p_items: items,
      })

      const res = rpcData as any
      if (!rpcError && res) {
        if (!res.success) {
          return { success: false, error: res.message || 'Um ou mais produtos estão indisponíveis.' }
        }
        return {
          success: true,
          data: {
            subtotal: Number(res.subtotal || 0),
            discount: Number(res.discount || 0),
            total: Number(res.total || 0),
          },
        }
      }

      // Fallback direto via inventory_items
      const itemIds = items.map((i) => i.inventoryItemId)
      const { data: dbItems, error } = await supabase
        .from('inventory_items')
        .select('id, name, unit_price, promotional_price, quantity_on_hand, is_active, can_sell, available_in_store')
        .eq('organization_id', orgId)
        .in('id', itemIds)

      if (error || !dbItems) {
        return { success: false, error: 'Não foi possível validar o estoque dos produtos.' }
      }

      const dbMap = new Map(dbItems.map((i) => [i.id, i]))
      let subtotal = 0
      let discount = 0

      for (const reqItem of items) {
        const product = dbMap.get(reqItem.inventoryItemId)
        if (!product || !product.is_active || !product.can_sell || !product.available_in_store) {
          return {
            success: false,
            error: `O produto "${product?.name ?? 'selecionado'}" não está mais disponível para venda no Marketplace.`,
          }
        }
        if (Number(product.quantity_on_hand) < reqItem.quantity) {
          return {
            success: false,
            error: `Estoque insuficiente para "${product.name}". Disponível: ${product.quantity_on_hand}.`,
          }
        }
        const unitPrice = Number(product.unit_price)
        const promoPrice = (product as any).promotional_price ? Number((product as any).promotional_price) : 0
        const unitDiscount = promoPrice > 0 && promoPrice < unitPrice ? unitPrice - promoPrice : 0
        subtotal += reqItem.quantity * unitPrice
        discount += reqItem.quantity * unitDiscount
      }

      return {
        success: true,
        data: {
          subtotal: Number(subtotal.toFixed(2)),
          discount: Number(discount.toFixed(2)),
          total: Number(Math.max(0, subtotal - discount).toFixed(2)),
        },
      }
    } catch (err) {
      logger.error('Erro ao validar carrinho', err)
      return { success: false, error: 'Erro ao validar disponibilidade do carrinho.' }
    }
  },

  /**
   * Cria pedido no checkout do Marketplace (em marketplace_orders, com reserva de estoque e status aguardando pagamento)
   * NÃO gera orçamento na rota /orcafacil/quotes
   */
  async createCheckoutOrder(params: {
    orgId: UUID
    customerId: UUID
    items: Array<{ inventoryItemId: UUID; quantity: number }>
    paymentMethod: MarketplacePaymentMethod
    customerOverrides?: Partial<MarketplaceCustomer>
    notes?: string
  }): Promise<ServiceResult<MarketplaceOrderCreated>> {
    try {
      const { orgId, customerId, items, paymentMethod, customerOverrides, notes } = params

      if (!items || items.length === 0) {
        return { success: false, error: 'O carrinho de compras está vazio.' }
      }

      for (const item of items) {
        if (!item.quantity || item.quantity <= 0) {
          return { success: false, error: 'A quantidade de cada produto deve ser maior que zero.' }
        }
      }

      const { data: rpcData, error: rpcError } = await supabase.rpc('public_marketplace_create_checkout_order', {
        p_org_id: orgId,
        p_customer_id: customerId,
        p_items: items,
        p_payment_method: paymentMethod,
        p_customer_overrides: customerOverrides || {},
        p_notes: notes || null,
      })

      const response = rpcData as (RpcResponse<{ order: MarketplaceOrderCreated }> & {
        order?: MarketplaceOrderCreated
      }) | null

      if (!rpcError && response?.success && response.order) {
        return { success: true, data: response.order }
      }

      if (response && !response.success && response.message) {
        return { success: false, error: response.message, code: response.error }
      }

      // Contingência: se a RPC não estiver no schema cache do PostgREST (PGRST202), cria o pedido via endpoint serverless
      const rpcMsg = (rpcError?.message || '').toLowerCase()
      const isMissingRpcInSchemaCache =
        rpcError?.code === 'PGRST202' ||
        rpcMsg.includes('schema cache') ||
        rpcMsg.includes('could not find the function')

      if (isMissingRpcInSchemaCache) {
        try {
          const apiBase = getApiBaseUrl()
          const fallbackRes = await fetch(`${apiBase}/api/marketplace/create-checkout-order`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(params),
          })
          const fallbackData = await fallbackRes.json().catch(() => ({}))
          if (fallbackRes.ok && fallbackData?.success && fallbackData?.order) {
            return { success: true, data: fallbackData.order as MarketplaceOrderCreated }
          }
          if (fallbackData?.error) {
            return {
              success: false,
              error: fallbackData.error,
              code: fallbackData.code,
            }
          }
        } catch (fallbackErr) {
          logger.warn('Fallback de criação de pedido indisponível', {
            error: fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr),
          })
        }

        return {
          success: false,
          error:
            'A estrutura de pedidos do Marketplace ainda não foi aplicada no banco de dados Supabase (migration 00144).',
          code: 'MARKETPLACE_MIGRATION_PENDING',
        }
      }

      return {
        success: false,
        error: rpcError?.message || 'Não foi possível criar o pedido no Marketplace.',
      }
    } catch (err) {
      logger.error('Erro inesperado ao criar pedido no checkout', err)
      return { success: false, error: 'Erro inesperado ao processar o pedido.' }
    }
  },

  /**
   * Gera a cobrança real no Mercado Pago (Pix ou Boleto) usando as credenciais da empresa do pedido
   */
  async generateOrderPayment(params: {
    organizationId: UUID
    orderId: UUID
    paymentMethod: MarketplacePaymentMethod
    payer?: Partial<MarketplaceCustomer>
  }): Promise<ServiceResult<MarketplacePaymentTransaction>> {
    try {
      const apiBase = getApiBaseUrl()
      const response = await fetch(`${apiBase}/api/mercadopago/marketplace-create-payment`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(params),
      })

      const data = await response.json().catch(() => ({}))

      if (!response.ok || !data.success) {
        return {
          success: false,
          error:
            data.error ||
            `Não foi possível gerar a cobrança via ${params.paymentMethod === 'boleto' ? 'Boleto' : 'Pix'}.`,
          code: data.code,
        }
      }

      return {
        success: true,
        data: {
          id: data.transactionId,
          mpPaymentId: data.mpPaymentId,
          paymentMethod: data.paymentMethod || params.paymentMethod,
          status: data.status || 'pending',
          statusDetail: data.statusDetail || '',
          amount: Number(data.amount || 0),
          qrCode: data.qrCode || '',
          qrCodeBase64: data.qrCodeBase64 || '',
          ticketUrl: data.ticketUrl || '',
          boletoUrl: data.boletoUrl || data.ticketUrl || '',
          boletoBarcode: data.boletoBarcode || '',
          requestedAt: new Date().toISOString(),
          expiresAt: data.expiresAt || null,
        },
      }
    } catch (err: any) {
      logger.error('Erro ao gerar cobrança no Mercado Pago:', err)
      return {
        success: false,
        error: err.message || 'Falha de comunicação com o servidor de pagamentos.',
      }
    }
  },

  /**
   * Consulta o status atualizado do pagamento de um pedido no Mercado Pago
   */
  async checkOrderPaymentStatus(params: {
    organizationId: UUID
    orderId: UUID
    mpPaymentId?: number | null
  }): Promise<
    ServiceResult<{
      status: string
      statusDetail?: string
      isApproved: boolean
      paidAt?: string | null
    }>
  > {
    try {
      const apiBase = getApiBaseUrl()
      const response = await fetch(`${apiBase}/api/mercadopago/marketplace-check-status`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(params),
      })

      const data = await response.json().catch(() => ({}))
      if (!response.ok || !data.success) {
        return {
          success: false,
          error: data.error || 'Não foi possível verificar o status do pagamento.',
        }
      }

      return {
        success: true,
        data: {
          status: data.status,
          statusDetail: data.statusDetail,
          isApproved: Boolean(data.isApproved),
          paidAt: data.paidAt || null,
        },
      }
    } catch (err: any) {
      return {
        success: false,
        error: err.message || 'Erro ao verificar pagamento.',
      }
    }
  },

  /**
   * Lista todos os pedidos, orçamentos e notificações do cliente autenticado na loja
   */
  async getCustomerOrders(
    orgId: UUID,
    customerId: UUID,
    customerDocument: string,
  ): Promise<
    ServiceResult<{
      orders: MarketplaceOrder[]
      quotes: MarketplaceCustomerQuote[]
      notifications: MarketplaceCustomerNotification[]
    }>
  > {
    try {
      const { data: rpcData, error: rpcError } = await supabase.rpc('public_marketplace_get_customer_orders', {
        p_org_id: orgId,
        p_customer_id: customerId,
        p_customer_document: customerDocument,
      })

      const res = rpcData as any
      if (rpcError || !res?.success) {
        return {
          success: false,
          error: res?.message || rpcError?.message || 'Não foi possível carregar seus pedidos e orçamentos.',
        }
      }

      const orders: MarketplaceOrder[] = (res.orders || []).map((o: any) => ({
        id: o.id,
        organizationId: orgId,
        customerId,
        orderNumber: o.orderNumber,
        customerName: o.customerName,
        customerDocument: o.customerDocument,
        customerEmail: o.customerEmail,
        customerPhone: o.customerPhone,
        customerAddress: o.customerAddress,
        customerPostalCode: o.customerPostalCode,
        customerCity: o.customerCity,
        customerState: o.customerState,
        customerNeighborhood: o.customerNeighborhood,
        customerStreet: o.customerStreet,
        customerAddressNumber: o.customerAddressNumber,
        customerComplement: o.customerComplement,
        subtotal: Number(o.subtotal || 0),
        discount: Number(o.discount || 0),
        shippingAmount: Number(o.shippingAmount || 0),
        total: Number(o.total || 0),
        itemsCount: Number(o.itemsCount || 0),
        paymentMethod: o.paymentMethod,
        paymentStatus: o.paymentStatus,
        orderStatus: o.orderStatus,
        stockReserved: Boolean(o.stockReserved),
        stockDeducted: Boolean(o.stockDeducted),
        stockRestored: Boolean(o.stockRestored),
        cancellationReason: o.cancellationReason,
        paidAt: o.paidAt,
        notes: o.notes,
        createdAt: o.createdAt,
        updatedAt: o.updatedAt,
        items: (o.items || []).map((i: any) => ({
          id: i.id,
          inventoryItemId: i.inventoryItemId,
          productCode: i.productCode,
          productName: i.productName,
          description: i.productName,
          productDescription: i.productDescription,
          unit: i.unit,
          imagePath: i.imagePath,
          quantity: Number(i.quantity),
          unitPrice: String(i.unitPrice),
          discount: String(i.discount || '0.00'),
          subtotal: String(i.subtotal || i.total),
          total: String(i.total),
        })),
        latestTransaction: o.latestTransaction
          ? {
              id: o.latestTransaction.id,
              mpPaymentId: o.latestTransaction.mpPaymentId,
              paymentMethod: o.latestTransaction.paymentMethod,
              status: o.latestTransaction.status,
              statusDetail: o.latestTransaction.statusDetail,
              amount: Number(o.latestTransaction.amount || 0),
              qrCode: o.latestTransaction.qrCode,
              qrCodeBase64: o.latestTransaction.qrCodeBase64,
              ticketUrl: o.latestTransaction.ticketUrl,
              boletoUrl: o.latestTransaction.boletoUrl,
              boletoBarcode: o.latestTransaction.boletoBarcode,
              requestedAt: o.latestTransaction.requestedAt,
              expiresAt: o.latestTransaction.expiresAt,
              confirmedAt: o.latestTransaction.confirmedAt,
            }
          : null,
        history: (o.history || []).map((h: any) => ({
          id: h.id,
          previousOrderStatus: h.previousOrderStatus,
          newOrderStatus: h.newOrderStatus,
          previousPaymentStatus: h.previousPaymentStatus,
          newPaymentStatus: h.newPaymentStatus,
          title: h.title,
          description: h.description,
          actorType: h.actorType || 'system',
          createdAt: h.createdAt,
        })),
      }))

      let quotes: MarketplaceCustomerQuote[] = (res.quotes || []).map((q: any) => ({
        id: q.id,
        quoteNumber: q.quoteNumber,
        status: q.status || 'draft',
        approvedBy: q.approvedBy ?? null,
        approvedAt: q.approvedAt ?? null,
        subtotal: String(q.subtotal || '0.00'),
        discount: String(q.discount || '0.00'),
        total: String(q.total || '0.00'),
        validUntil: q.validUntil ?? null,
        notes: q.notes ?? null,
        createdAt: q.createdAt,
        updatedAt: q.updatedAt,
        items: (q.items || []).map((qi: any, idx: number) => ({
          id: qi.id || `${q.id}-${idx}`,
          description: qi.description,
          quantity: String(qi.quantity || '1'),
          unitPrice: String(qi.unitPrice || '0.00'),
          total: String(qi.total || '0.00'),
          unit: qi.unit ?? 'UN',
          itemType: qi.itemType || 'product',
          sortOrder: Number(qi.sortOrder ?? idx + 1),
          inventoryItemId: qi.inventoryItemId ?? null,
        })),
      }))

      // Fallback direto na tabela quotes caso a RPC no banco ainda não retorne o campo quotes
      if (!Array.isArray(res.quotes)) {
        const { data: fallbackQuotes } = await supabase
          .from('quotes')
          .select(
            'id, quote_number, status, approved_by, approved_at, subtotal, discount, total, valid_until, notes, created_at, updated_at, quote_items(id, description, quantity, unit_price, total, unit, item_type, sort_order, inventory_item_id)',
          )
          .eq('organization_id', orgId)
          .eq('customer_id', customerId)
          .order('created_at', { ascending: false })

        if (fallbackQuotes) {
          quotes = fallbackQuotes.map((fq: any) => ({
            id: fq.id,
            quoteNumber: fq.quote_number,
            status: fq.status || 'draft',
            approvedBy: fq.approved_by ?? null,
            approvedAt: fq.approved_at ?? null,
            subtotal: String(fq.subtotal || '0.00'),
            discount: String(fq.discount || '0.00'),
            total: String(fq.total || '0.00'),
            validUntil: fq.valid_until ?? null,
            notes: fq.notes ?? null,
            createdAt: fq.created_at,
            updatedAt: fq.updated_at,
            items: (fq.quote_items || []).map((qi: any, idx: number) => ({
              id: qi.id,
              description: qi.description,
              quantity: String(qi.quantity || '1'),
              unitPrice: String(qi.unit_price || '0.00'),
              total: String(qi.total || '0.00'),
              unit: qi.unit ?? 'UN',
              itemType: qi.item_type || 'product',
              sortOrder: Number(qi.sort_order ?? idx + 1),
              inventoryItemId: qi.inventory_item_id ?? null,
            })),
          }))
        }
      }

      const notifications: MarketplaceCustomerNotification[] = (res.notifications || []).map((n: any) => ({
        id: n.id,
        orderId: n.orderId,
        title: n.title,
        message: n.message,
        eventType: n.eventType,
        isRead: Boolean(n.isRead),
        createdAt: n.createdAt,
      }))

      return {
        success: true,
        data: { orders, quotes, notifications },
      }
    } catch (err) {
      logger.error('Erro ao buscar pedidos e orçamentos do cliente', err)
      return { success: false, error: 'Erro inesperado ao consultar suas compras e orçamentos.' }
    }
  },

  /**
   * Permite que o cliente autenticado aprove ou recuse um orçamento diretamente pela sua área
   */
  async respondToCustomerQuote(params: {
    organizationId: UUID
    customerId: UUID
    customerDocument: string
    quoteId: UUID
    decision: 'approve' | 'reject'
  }): Promise<ServiceResult<{ status: string; message: string }>> {
    try {
      const { data: rpcData, error: rpcError } = await supabase.rpc(
        'public_marketplace_respond_customer_quote',
        {
          p_org_id: params.organizationId,
          p_customer_id: params.customerId,
          p_customer_document: params.customerDocument,
          p_quote_id: params.quoteId,
          p_decision: params.decision,
        },
      )

      const res = rpcData as any
      if (!rpcError && res?.success) {
        return {
          success: true,
          data: {
            status: res.status,
            message: res.message || 'Orçamento atualizado com sucesso.',
          },
        }
      }

      if (res && !res.success && res.message) {
        return { success: false, error: res.message }
      }

      // Fallback direto na tabela quotes caso a RPC ainda não esteja publicada
      const nextStatus = params.decision === 'approve' ? 'approved' : 'rejected'
      const { error: updateError } = await supabase
        .from('quotes')
        .update({
          status: nextStatus,
          approved_by: params.decision === 'approve' ? 'client' : null,
          approved_at: params.decision === 'approve' ? new Date().toISOString() : null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', params.quoteId)
        .eq('organization_id', params.organizationId)
        .eq('customer_id', params.customerId)

      if (updateError) {
        return {
          success: false,
          error: 'Não foi possível registrar sua resposta para o orçamento.',
        }
      }

      return {
        success: true,
        data: {
          status: nextStatus,
          message:
            params.decision === 'approve'
              ? 'Orçamento aprovado com sucesso!'
              : 'Orçamento recusado.',
        },
      }
    } catch (err) {
      logger.error('Erro ao responder orçamento pelo cliente', err)
      return {
        success: false,
        error: 'Erro inesperado ao atualizar o status do orçamento.',
      }
    }
  },

  /**
   * Permite que o cliente cancele um pedido ainda pendente de pagamento
   */
  async cancelCustomerPendingOrder(params: {
    organizationId: UUID
    orderId: UUID
    customerName: string
    reason?: string
  }): Promise<ServiceResult<void>> {
    try {
      const apiBase = getApiBaseUrl()
      const response = await fetch(`${apiBase}/api/mercadopago/marketplace-cancel-refund`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationId: params.organizationId,
          orderId: params.orderId,
          reason: params.reason || 'Cancelado pelo cliente antes do pagamento',
          actorType: 'customer',
          actorName: params.customerName,
        }),
      })

      if (response.ok) {
        return { success: true, data: undefined }
      }

      // Fallback direto via RPC
      const { data: rpcData, error } = await supabase.rpc('cancel_marketplace_order', {
        p_org_id: params.organizationId,
        p_order_id: params.orderId,
        p_reason: params.reason || 'Cancelado pelo cliente antes do pagamento',
        p_actor_type: 'customer',
        p_actor_name: params.customerName,
        p_refund_confirmed: false,
      })

      const res = rpcData as any
      if (error || !res?.success) {
        return {
          success: false,
          error: res?.message || error?.message || 'Não foi possível cancelar o pedido.',
        }
      }

      return { success: true, data: undefined }
    } catch (err) {
      logger.error('Erro ao cancelar pedido pelo cliente', err)
      return { success: false, error: 'Erro ao processar cancelamento do pedido.' }
    }
  },

  /**
   * Inscreve-se nas atualizações em tempo real (Supabase Realtime) de um pedido do Marketplace
   */
  subscribeToOrderRealtime(
    orderId: UUID,
    onUpdate: (payload: { orderStatus?: string; paymentStatus?: string; paidAt?: string | null }) => void,
  ) {
    const channel = supabase
      .channel(`mkp_order_watch_${orderId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'marketplace_orders',
          filter: `id=eq.${orderId}`,
        },
        (payload) => {
          const row = payload.new as any
          onUpdate({
            orderStatus: row.order_status,
            paymentStatus: row.payment_status,
            paidAt: row.paid_at,
          })
        },
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  },

  /**
   * Mantido por retrocompatibilidade com testes unitários legados de createOrder
   */
  async createOrder(
    orgId: UUID,
    customerId: UUID,
    items: Array<{ inventoryItemId: UUID; quantity: number }>,
    notes?: string,
  ): Promise<ServiceResult<MarketplaceOrderCreated>> {
    try {
      if (!items || items.length === 0) {
        return { success: false, error: 'O carrinho está vazio.' }
      }

      for (const item of items) {
        if (!item.quantity || item.quantity <= 0) {
          return { success: false, error: 'A quantidade de cada produto deve ser maior que zero.' }
        }
      }

      const { data: rpcData, error: rpcError } = await supabase.rpc('public_marketplace_create_order', {
        p_org_id: orgId,
        p_customer_id: customerId,
        p_items: items,
        p_notes: notes || null,
      })

      const response = rpcData as (RpcResponse<{ order: MarketplaceOrderCreated }> & {
        order?: MarketplaceOrderCreated
      }) | null

      if (!rpcError && response?.success && response.order) {
        return {
          success: true,
          data: {
            ...response.order,
            orderNumber: response.order.orderNumber || response.order.quoteNumber,
          },
        }
      }

      if (response && !response.success && response.message) {
        return { success: false, error: response.message }
      }

      // Fallback com verificação rigorosa de estoque e preços reais do banco
      const itemIds = items.map((i) => i.inventoryItemId)
      const { data: dbItems, error: itemsError } = await supabase
        .from('inventory_items')
        .select('id, name, unit, unit_price, quantity_on_hand, is_active, can_sell, available_in_store')
        .eq('organization_id', orgId)
        .in('id', itemIds)

      if (itemsError || !dbItems) {
        logger.error('Erro ao verificar estoque dos itens', itemsError)
        return { success: false, error: 'Não foi possível validar a disponibilidade dos produtos.' }
      }

      const dbMap = new Map(dbItems.map((item) => [item.id, item]))
      let subtotal = 0

      for (const reqItem of items) {
        const product = dbMap.get(reqItem.inventoryItemId)
        if (!product) {
          return {
            success: false,
            error: 'Um dos produtos do carrinho não foi encontrado no catálogo.',
          }
        }

        if (!product.is_active || !product.can_sell || !product.available_in_store) {
          return {
            success: false,
            error: `O produto "${product.name}" não está mais disponível para venda no Marketplace.`,
          }
        }

        const stockOnHand = Number(product.quantity_on_hand)
        if (stockOnHand < reqItem.quantity) {
          return {
            success: false,
            error: `Estoque insuficiente para o produto "${product.name}". Quantidade disponível: ${stockOnHand}, solicitada: ${reqItem.quantity}.`,
          }
        }

        subtotal += reqItem.quantity * Number(product.unit_price)
      }

      const subtotalFixed = subtotal.toFixed(2)
      const orderNumber = `MKP-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}`

      const { data: quote, error: quoteError } = await supabase
        .from('quotes')
        .insert({
          organization_id: orgId,
          customer_id: customerId,
          quote_number: orderNumber,
          status: 'draft',
          subtotal: subtotalFixed,
          discount: '0.00',
          total: subtotalFixed,
          notes: `[Pedido Marketplace] Recebido pela loja virtual aguardando processamento.${notes ? ` Obs: ${notes}` : ''}`,
        })
        .select('id, created_at')
        .single()

      if (quoteError || !quote) {
        logger.error('Erro ao gerar ordem de compra', quoteError)
        return { success: false, error: 'Não foi possível registrar a Ordem de Compra. Tente novamente.' }
      }

      const quoteItemsPayload = items.map((item, index) => {
        const product = dbMap.get(item.inventoryItemId)!
        const unitPriceNum = Number(product.unit_price)
        const totalItem = (item.quantity * unitPriceNum).toFixed(2)
        return {
          organization_id: orgId,
          quote_id: quote.id,
          description: product.name,
          quantity: item.quantity,
          unit_price: product.unit_price,
          total: totalItem,
          sort_order: index + 1,
          inventory_item_id: product.id,
          unit: product.unit,
          item_type: 'product',
        }
      })

      await supabase.from('quote_items').insert(quoteItemsPayload)

      const { data: custData } = await supabase
        .from('customers')
        .select('name, document')
        .eq('id', customerId)
        .maybeSingle()

      return {
        success: true,
        data: {
          id: quote.id,
          orderNumber,
          quoteNumber: orderNumber,
          status: 'draft',
          statusLabel: 'Aguardando processamento',
          customerId,
          customerName: custData?.name ?? 'Cliente',
          customerDocument: custData?.document ?? '',
          subtotal: subtotalFixed,
          discount: '0.00',
          total: subtotalFixed,
          createdAt: quote.created_at,
          items: items.map((item) => {
            const product = dbMap.get(item.inventoryItemId)!
            return {
              inventoryItemId: product.id,
              description: product.name,
              quantity: item.quantity,
              unitPrice: String(product.unit_price),
              total: (item.quantity * Number(product.unit_price)).toFixed(2),
            }
          }),
        },
      }
    } catch (err) {
      logger.error('Erro inesperado ao criar ordem de compra', err)
      return { success: false, error: 'Erro inesperado ao gerar a Ordem de Compra.' }
    }
  },
}
