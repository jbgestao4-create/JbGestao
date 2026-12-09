import { supabase } from '@app/config/supabase'
import { logger } from '@shared/lib/logger'
import { emitAuditLog } from '@shared/services/audit-logger.service'
import type { ServiceResult, UUID } from '@shared/types/common'
import type {
  MarketplaceOrder,
  MarketplaceOrderStatus,
  MarketplacePaymentStatus,
  MarketplacePaymentMethod,
  MarketplaceAdminIndicators,
  MarketplaceSalesReport,
  MarketplacePaymentTransaction,
  MarketplaceOrderHistoryEvent,
  MarketplaceOrderItem,
  OrganizationMercadoPagoConfig,
} from '../types/marketplace'

const MP_CONFIG_STORAGE_PREFIX = 'jb_org_mp_settings_'

interface LocalStoredMpConfig {
  accessToken: string
  publicKey: string
  webhookSecret: string
  accountId: string
  accountName: string
  accountEmail: string
  isSandbox: boolean
  notificationUrl: string
  isActive: boolean
  connectionVerified: boolean
  lastTestedAt: string | null
  updatedAt: string
}

function getLocalMpConfig(orgId: string): LocalStoredMpConfig | null {
  if (!orgId || typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(`${MP_CONFIG_STORAGE_PREFIX}${orgId}`)
    if (!raw) return null
    return JSON.parse(raw) as LocalStoredMpConfig
  } catch {
    return null
  }
}

function setLocalMpConfig(orgId: string, cfg: LocalStoredMpConfig): void {
  if (!orgId || typeof window === 'undefined') return
  try {
    window.localStorage.setItem(`${MP_CONFIG_STORAGE_PREFIX}${orgId}`, JSON.stringify(cfg))
  } catch {
    // ignore storage errors
  }
}

function maskAccessToken(token?: string | null): string {
  const clean = (token || '').trim()
  if (clean.length <= 10) return ''
  return `${clean.slice(0, 12)}••••••••••••••••${clean.slice(-6)}`
}

function getApiBaseUrl(): string {
  return ''
}

export interface MarketplaceOrdersFilter {
  orderNumber?: string
  customerName?: string
  customerDocument?: string
  startDate?: string
  endDate?: string
  orderStatus?: MarketplaceOrderStatus | 'all'
  paymentStatus?: MarketplacePaymentStatus | 'all'
  paymentMethod?: MarketplacePaymentMethod | 'all'
  searchQuery?: string
}

function mapTransactionRow(row: any): MarketplacePaymentTransaction {
  return {
    id: row.id,
    mpPaymentId: row.mp_payment_id ? Number(row.mp_payment_id) : null,
    paymentMethod: row.payment_method,
    status: row.status,
    statusDetail: row.status_detail,
    amount: Number(row.amount || 0),
    qrCode: row.qr_code,
    qrCodeBase64: row.qr_code_base64,
    ticketUrl: row.ticket_url,
    boletoUrl: row.boleto_url || row.ticket_url,
    boletoBarcode: row.boleto_barcode,
    requestedAt: row.requested_at || row.created_at,
    expiresAt: row.expires_at,
    confirmedAt: row.confirmed_at,
    cancelledAt: row.cancelled_at,
    refundedAt: row.refunded_at,
  }
}

function mapOrderItemRow(row: any): MarketplaceOrderItem {
  return {
    id: row.id,
    inventoryItemId: row.inventory_item_id,
    productCode: row.product_code,
    productName: row.product_name,
    description: row.product_name,
    productDescription: row.product_description,
    unit: row.unit || 'UN',
    imagePath: row.image_path,
    quantity: Number(row.quantity || 0),
    unitPrice: String(Number(row.unit_price || 0).toFixed(2)),
    discount: String(Number(row.discount || 0).toFixed(2)),
    subtotal: String(Number(row.subtotal || 0).toFixed(2)),
    total: String(Number(row.total || 0).toFixed(2)),
  }
}

function mapHistoryRow(row: any): MarketplaceOrderHistoryEvent {
  return {
    id: row.id,
    previousOrderStatus: row.previous_order_status,
    newOrderStatus: row.new_order_status,
    previousPaymentStatus: row.previous_payment_status,
    newPaymentStatus: row.new_payment_status,
    title: row.title,
    description: row.description,
    actorType: row.actor_type || 'system',
    actorUserId: row.actor_user_id,
    actorName: row.actor_name,
    createdAt: row.created_at,
  }
}

function mapOrderRow(row: any): MarketplaceOrder {
  const items = Array.isArray(row.marketplace_order_items)
    ? row.marketplace_order_items.map(mapOrderItemRow)
    : []
  const txs = Array.isArray(row.marketplace_payment_transactions)
    ? [...row.marketplace_payment_transactions]
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        .map(mapTransactionRow)
    : []
  const history = Array.isArray(row.marketplace_order_status_history)
    ? [...row.marketplace_order_status_history]
        .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
        .map(mapHistoryRow)
    : []

  return {
    id: row.id,
    organizationId: row.organization_id,
    customerId: row.customer_id,
    orderNumber: row.order_number,
    customerName: row.customer_name,
    customerDocument: row.customer_document,
    customerEmail: row.customer_email,
    customerPhone: row.customer_phone,
    customerAddress: row.customer_address,
    customerPostalCode: row.customer_postal_code,
    customerCity: row.customer_city,
    customerState: row.customer_state,
    customerNeighborhood: row.customer_neighborhood,
    customerStreet: row.customer_street,
    customerAddressNumber: row.customer_address_number,
    customerComplement: row.customer_complement,
    customerNotes: row.customer_notes,
    subtotal: Number(row.subtotal || 0),
    discount: Number(row.discount || 0),
    shippingAmount: Number(row.shipping_amount || 0),
    total: Number(row.total || 0),
    itemsCount: Number(row.items_count || items.length || 0),
    paymentMethod: row.payment_method,
    paymentStatus: row.payment_status,
    orderStatus: row.order_status,
    stockReserved: Boolean(row.stock_reserved),
    stockDeducted: Boolean(row.stock_deducted),
    stockRestored: Boolean(row.stock_restored),
    cancellationReason: row.cancellation_reason,
    cancelledAt: row.cancelled_at,
    paidAt: row.paid_at,
    completedAt: row.completed_at,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    items,
    latestTransaction: txs[0] || null,
    transactions: txs,
    history,
  }
}

export const marketplaceOrdersService = {
  async listOrders(
    organizationId: UUID,
    filters?: MarketplaceOrdersFilter,
  ): Promise<
    ServiceResult<{
      orders: MarketplaceOrder[]
      indicators: MarketplaceAdminIndicators
    }>
  > {
    try {
      await supabase.rpc('release_expired_marketplace_reservations', { p_org_id: organizationId })

      let query = supabase
        .from('marketplace_orders')
        .select(
          `
          *,
          marketplace_order_items (*),
          marketplace_payment_transactions (*),
          marketplace_order_status_history (*)
        `,
        )
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false })

      if (filters?.startDate) {
        query = query.gte('created_at', `${filters.startDate}T00:00:00.000Z`)
      }
      if (filters?.endDate) {
        query = query.lte('created_at', `${filters.endDate}T23:59:59.999Z`)
      }

      const { data, error } = await query

      if (error) {
        logger.error('Erro ao listar pedidos do marketplace', error)
        return { success: false, error: 'Não foi possível carregar os pedidos do Marketplace.' }
      }

      const allPeriodOrders = (data || []).map(mapOrderRow)
      const indicators = this.calculateIndicators(allPeriodOrders)

      const filtered = allPeriodOrders.filter((order) => {
        if (filters?.orderStatus && filters.orderStatus !== 'all' && order.orderStatus !== filters.orderStatus) {
          return false
        }
        if (filters?.paymentStatus && filters.paymentStatus !== 'all' && order.paymentStatus !== filters.paymentStatus) {
          return false
        }
        if (filters?.paymentMethod && filters.paymentMethod !== 'all' && order.paymentMethod !== filters.paymentMethod) {
          return false
        }
        if (filters?.orderNumber?.trim()) {
          const term = filters.orderNumber.trim().toLowerCase()
          if (!order.orderNumber.toLowerCase().includes(term)) return false
        }
        if (filters?.customerName?.trim()) {
          const term = filters.customerName.trim().toLowerCase()
          if (!order.customerName.toLowerCase().includes(term)) return false
        }
        if (filters?.customerDocument?.trim()) {
          const cleanTerm = filters.customerDocument.replace(/[.\-/ ]/g, '').toLowerCase()
          const cleanOrderDoc = (order.customerDocument || '').replace(/[.\-/ ]/g, '').toLowerCase()
          if (!cleanOrderDoc.includes(cleanTerm)) return false
        }
        if (filters?.searchQuery?.trim()) {
          const q = filters.searchQuery.trim().toLowerCase()
          const cleanQ = q.replace(/[.\-/ ]/g, '')
          const matchesNumber = order.orderNumber.toLowerCase().includes(q)
          const matchesCustomer = order.customerName.toLowerCase().includes(q)
          const matchesDoc =
            cleanQ.length > 0 &&
            (order.customerDocument || '').replace(/[.\-/ ]/g, '').toLowerCase().includes(cleanQ)
          const matchesPhone =
            cleanQ.length > 0 &&
            (order.customerPhone || '').replace(/\D/g, '').includes(cleanQ)
          const matchesProduct = order.items.some(
            (i) =>
              i.productName.toLowerCase().includes(q) ||
              (i.productCode && i.productCode.toLowerCase().includes(q)),
          )
          const matchesMpId = order.latestTransaction?.mpPaymentId
            ? String(order.latestTransaction.mpPaymentId).includes(q)
            : false

          if (!matchesNumber && !matchesCustomer && !matchesDoc && !matchesPhone && !matchesProduct && !matchesMpId) {
            return false
          }
        }
        return true
      })

      return {
        success: true,
        data: {
          orders: filtered,
          indicators,
        },
      }
    } catch (err) {
      logger.error('Exceção ao listar pedidos do marketplace', err)
      return { success: false, error: 'Erro inesperado ao consultar os pedidos.' }
    }
  },

  async getOrderById(organizationId: UUID, orderId: UUID): Promise<ServiceResult<MarketplaceOrder>> {
    try {
      const { data, error } = await supabase
        .from('marketplace_orders')
        .select(
          `
          *,
          marketplace_order_items (*),
          marketplace_payment_transactions (*),
          marketplace_order_status_history (*)
        `,
        )
        .eq('organization_id', organizationId)
        .eq('id', orderId)
        .maybeSingle()

      if (error) {
        logger.error('Erro ao buscar pedido do marketplace', error)
        return { success: false, error: 'Não foi possível carregar os detalhes do pedido.' }
      }

      if (!data) {
        return {
          success: false,
          error: 'Pedido não encontrado ou pertencente a outra empresa.',
        }
      }

      return { success: true, data: mapOrderRow(data) }
    } catch (err) {
      logger.error('Exceção ao buscar pedido por ID', err)
      return { success: false, error: 'Erro inesperado ao consultar o pedido.' }
    }
  },

  calculateIndicators(orders: MarketplaceOrder[]): MarketplaceAdminIndicators {
    const totalOrders = orders.length
    const awaitingPayment = orders.filter((o) => o.orderStatus === 'awaiting_payment').length
    const paymentConfirmed = orders.filter(
      (o) => o.paymentStatus === 'approved' && o.orderStatus !== 'cancelled',
    ).length
    const inSeparation = orders.filter((o) => o.orderStatus === 'in_separation').length
    const readyForPickup = orders.filter((o) => o.orderStatus === 'ready_for_pickup').length
    const shipped = orders.filter((o) => o.orderStatus === 'shipped').length
    const completed = orders.filter((o) => o.orderStatus === 'completed').length
    const cancelled = orders.filter((o) => o.orderStatus === 'cancelled').length

    const approvedOrders = orders.filter(
      (o) => o.paymentStatus === 'approved' && o.orderStatus !== 'cancelled',
    )
    const approvedRevenue = Number(
      approvedOrders.reduce((acc, cur) => acc + cur.total, 0).toFixed(2),
    )

    const pendingRevenue = Number(
      orders
        .filter((o) => ['pending', 'in_process'].includes(o.paymentStatus) && o.orderStatus !== 'cancelled')
        .reduce((acc, cur) => acc + cur.total, 0)
        .toFixed(2),
    )

    const cancelledAmount = Number(
      orders
        .filter((o) => o.orderStatus === 'cancelled' && o.paymentStatus !== 'refunded')
        .reduce((acc, cur) => acc + cur.total, 0)
        .toFixed(2),
    )

    const refundedAmount = Number(
      orders
        .filter((o) => o.paymentStatus === 'refunded')
        .reduce((acc, cur) => acc + cur.total, 0)
        .toFixed(2),
    )

    const averageTicket =
      approvedOrders.length > 0
        ? Number((approvedRevenue / approvedOrders.length).toFixed(2))
        : 0

    return {
      totalOrders,
      awaitingPayment,
      paymentConfirmed,
      inSeparation,
      readyForPickup,
      shipped,
      completed,
      cancelled,
      approvedRevenue,
      pendingRevenue,
      cancelledAmount,
      refundedAmount,
      averageTicket,
    }
  },

  buildSalesReport(orders: MarketplaceOrder[]): MarketplaceSalesReport {
    const indicators = this.calculateIndicators(orders)

    const methodLabels: Record<MarketplacePaymentMethod, string> = {
      pix: 'Pix',
      boleto: 'Boleto bancário',
    }
    const methods: MarketplacePaymentMethod[] = ['pix', 'boleto']
    const byPaymentMethod = methods.map((method) => {
      const methodOrders = orders.filter((o) => o.paymentMethod === method)
      const approved = methodOrders.filter(
        (o) => o.paymentStatus === 'approved' && o.orderStatus !== 'cancelled',
      )
      const pending = methodOrders.filter(
        (o) => ['pending', 'in_process'].includes(o.paymentStatus) && o.orderStatus !== 'cancelled',
      )
      return {
        method,
        label: methodLabels[method],
        ordersCount: methodOrders.length,
        approvedRevenue: Number(approved.reduce((acc, o) => acc + o.total, 0).toFixed(2)),
        pendingAmount: Number(pending.reduce((acc, o) => acc + o.total, 0).toFixed(2)),
      }
    })

    const productMap = new Map<
      string,
      {
        inventoryItemId: UUID
        productCode: string
        productName: string
        unit: string
        quantitySold: number
        totalRevenue: number
        ordersCount: number
      }
    >()

    for (const order of orders) {
      if (order.paymentStatus !== 'approved' || order.orderStatus === 'cancelled') continue
      for (const item of order.items) {
        const current = productMap.get(item.inventoryItemId) || {
          inventoryItemId: item.inventoryItemId,
          productCode: item.productCode || '—',
          productName: item.productName,
          unit: item.unit || 'UN',
          quantitySold: 0,
          totalRevenue: 0,
          ordersCount: 0,
        }
        current.quantitySold = Number((current.quantitySold + item.quantity).toFixed(4))
        current.totalRevenue = Number((current.totalRevenue + Number(item.total || 0)).toFixed(2))
        current.ordersCount += 1
        productMap.set(item.inventoryItemId, current)
      }
    }

    const topSellingProducts = Array.from(productMap.values()).sort(
      (a, b) => b.quantitySold - a.quantitySold || b.totalRevenue - a.totalRevenue,
    )

    const dayMap = new Map<
      string,
      { date: string; ordersCount: number; approvedRevenue: number; pendingAmount: number }
    >()

    for (const order of orders) {
      const dayKey = order.createdAt.slice(0, 10)
      const current = dayMap.get(dayKey) || {
        date: dayKey,
        ordersCount: 0,
        approvedRevenue: 0,
        pendingAmount: 0,
      }
      current.ordersCount += 1
      if (order.paymentStatus === 'approved' && order.orderStatus !== 'cancelled') {
        current.approvedRevenue = Number((current.approvedRevenue + order.total).toFixed(2))
      } else if (['pending', 'in_process'].includes(order.paymentStatus) && order.orderStatus !== 'cancelled') {
        current.pendingAmount = Number((current.pendingAmount + order.total).toFixed(2))
      }
      dayMap.set(dayKey, current)
    }

    const salesByDay = Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date))

    return {
      indicators,
      byPaymentMethod,
      topSellingProducts,
      salesByDay,
    }
  },

  async updateOrderStatus(params: {
    organizationId: UUID
    orderId: UUID
    newStatus: MarketplaceOrderStatus
    notes?: string
    actorName?: string
  }): Promise<ServiceResult<{ orderStatus: MarketplaceOrderStatus; statusLabel: string }>> {
    try {
      const { data: rpcData, error } = await supabase.rpc('admin_update_marketplace_order_status', {
        p_org_id: params.organizationId,
        p_order_id: params.orderId,
        p_new_status: params.newStatus,
        p_notes: params.notes?.trim() || null,
        p_actor_name: params.actorName?.trim() || null,
      })

      const res = rpcData as any
      if (error || !res?.success) {
        return {
          success: false,
          error: res?.message || error?.message || 'Não foi possível atualizar o status do pedido.',
        }
      }

      void emitAuditLog({
        empresaId: params.organizationId,
        modulo: 'VENDAS',
        acao: 'EDICAO',
        descricao: `Atualizou status operacional do pedido Marketplace para "${res.statusLabel || params.newStatus}"`,
        entidade: 'marketplace_orders',
        entidadeId: params.orderId,
        dadosNovos: {
          order_status: params.newStatus,
          notes: params.notes,
        },
      })

      return {
        success: true,
        data: {
          orderStatus: params.newStatus,
          statusLabel: res.statusLabel || params.newStatus,
        },
      }
    } catch (err) {
      logger.error('Erro ao atualizar status do pedido', err)
      return { success: false, error: 'Erro inesperado ao atualizar o status do pedido.' }
    }
  },

  async cancelOrRefundOrder(params: {
    organizationId: UUID
    orderId: UUID
    reason: string
    actorName?: string
  }): Promise<
    ServiceResult<{
      orderStatus: 'cancelled'
      paymentStatus: MarketplacePaymentStatus
      refundProcessed: boolean
      stockRestored: boolean
    }>
  > {
    try {
      if (!params.reason?.trim()) {
        return { success: false, error: 'Informe a justificativa para o cancelamento/estorno.' }
      }

      const apiBase = getApiBaseUrl()
      const { data: sessionData } = await supabase.auth.getSession()
      const accessToken = sessionData?.session?.access_token
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (accessToken) {
        headers.Authorization = `Bearer ${accessToken}`
      }
      const response = await fetch(`${apiBase}/api/mercadopago/marketplace-cancel-refund`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          organizationId: params.organizationId,
          orderId: params.orderId,
          reason: params.reason.trim(),
          actorType: 'admin',
          actorName: params.actorName || 'Equipe Administrativa',
        }),
      })

      const data = await response.json().catch(() => ({}))

      if (response.ok && data.success) {
        void emitAuditLog({
          empresaId: params.organizationId,
          modulo: 'VENDAS',
          acao: 'EXCLUSAO',
          descricao: `Cancelou pedido do Marketplace (Motivo: ${params.reason.trim()})`,
          entidade: 'marketplace_orders',
          entidadeId: params.orderId,
          dadosNovos: {
            reason: params.reason.trim(),
            refundProcessed: data.refundProcessed,
            stockRestored: data.stockRestored,
          },
        })

        return {
          success: true,
          data: {
            orderStatus: 'cancelled',
            paymentStatus: data.paymentStatus || 'cancelled',
            refundProcessed: Boolean(data.refundProcessed),
            stockRestored: Boolean(data.stockRestored),
          },
        }
      }

      if (response.status >= 400 && response.status < 500 && data.error) {
        return { success: false, error: data.error }
      }

      const { data: rpcData, error: rpcError } = await supabase.rpc('cancel_marketplace_order', {
        p_org_id: params.organizationId,
        p_order_id: params.orderId,
        p_reason: params.reason.trim(),
        p_actor_type: 'admin',
        p_actor_name: params.actorName || 'Equipe Administrativa',
        p_refund_confirmed: false,
      })

      const rpcRes = rpcData as any
      if (rpcError || !rpcRes?.success) {
        return {
          success: false,
          error: rpcRes?.message || rpcError?.message || data.error || 'Não foi possível cancelar o pedido.',
        }
      }

      return {
        success: true,
        data: {
          orderStatus: 'cancelled',
          paymentStatus: rpcRes.paymentStatus || 'cancelled',
          refundProcessed: false,
          stockRestored: Boolean(rpcRes.stockRestored),
        },
      }
    } catch (err) {
      logger.error('Erro ao cancelar/estornar pedido do marketplace', err)
      return { success: false, error: 'Erro inesperado ao processar o cancelamento.' }
    }
  },

  async getOrganizationMercadoPagoConfig(
    organizationId: UUID,
  ): Promise<ServiceResult<OrganizationMercadoPagoConfig>> {
    const defaultWebhook = 'https://directgest.vercel.app/api/mercadopago/marketplace-webhook'
    try {
      const localCfg = getLocalMpConfig(organizationId)

      const { data, error } = await supabase.rpc('org_get_marketplace_mp_settings', {
        p_org_id: organizationId,
      })

      let logsCount = 0
      let lastWebhookAt: string | null = null
      try {
        const { count, data: latestLog } = await supabase
          .from('marketplace_webhook_logs')
          .select('created_at', { count: 'exact' })
          .eq('organization_id', organizationId)
          .order('created_at', { ascending: false })
          .limit(1)
        logsCount = count ?? 0
        lastWebhookAt = latestLog?.[0]?.created_at ?? null
      } catch {
        // Tabela marketplace_webhook_logs pode ainda não existir no schema cache
      }

      if (!error && data) {
        const raw = data as any
        return {
          success: true,
          data: {
            id: raw.id,
            organizationId: raw.organizationId || organizationId,
            hasAccessToken: Boolean(raw.hasAccessToken),
            maskedAccessToken: raw.maskedAccessToken || '',
            publicKey: raw.publicKey || '',
            hasWebhookSecret: Boolean(raw.hasWebhookSecret),
            accountId: raw.accountId || '',
            accountName: raw.accountName || '',
            accountEmail: raw.accountEmail || '',
            isSandbox: Boolean(raw.isSandbox),
            notificationUrl: raw.notificationUrl || defaultWebhook,
            isActive: Boolean(raw.isActive),
            connectionVerified: Boolean(raw.connectionVerified),
            lastTestedAt: raw.lastTestedAt || null,
            updatedAt: raw.updatedAt,
            webhookLogsCount: logsCount,
            lastWebhookAt,
          },
        }
      }

      // Fallback 1: consulta direta na tabela organization_mercadopago_settings
      const { data: rowData, error: rowErr } = await supabase
        .from('organization_mercadopago_settings')
        .select('*')
        .eq('organization_id', organizationId)
        .maybeSingle()

      if (!rowErr && rowData) {
        const row = rowData as any
        const hasToken = Boolean(row.access_token && String(row.access_token).trim().length > 10)
        return {
          success: true,
          data: {
            id: row.id,
            organizationId: row.organization_id || organizationId,
            hasAccessToken: hasToken,
            maskedAccessToken: hasToken ? maskAccessToken(row.access_token) : '',
            publicKey: row.public_key || '',
            hasWebhookSecret: Boolean(row.webhook_secret && String(row.webhook_secret).trim().length > 0),
            accountId: row.account_id || '',
            accountName: row.account_name || '',
            accountEmail: row.account_email || '',
            isSandbox: Boolean(row.is_sandbox),
            notificationUrl: row.notification_url || defaultWebhook,
            isActive: Boolean(row.is_active),
            connectionVerified: Boolean(row.connection_verified),
            lastTestedAt: row.last_tested_at || null,
            updatedAt: row.updated_at,
            webhookLogsCount: logsCount,
            lastWebhookAt,
          },
        }
      }

      // Fallback 2: configuração salva localmente enquanto a migration SQL não foi aplicada no banco
      if (localCfg) {
        const hasToken = Boolean(localCfg.accessToken && localCfg.accessToken.trim().length > 10)
        return {
          success: true,
          data: {
            organizationId,
            hasAccessToken: hasToken,
            maskedAccessToken: hasToken ? maskAccessToken(localCfg.accessToken) : '',
            publicKey: localCfg.publicKey || '',
            hasWebhookSecret: Boolean(localCfg.webhookSecret && localCfg.webhookSecret.trim().length > 0),
            accountId: localCfg.accountId || '',
            accountName: localCfg.accountName || '',
            accountEmail: localCfg.accountEmail || '',
            isSandbox: Boolean(localCfg.isSandbox),
            notificationUrl: localCfg.notificationUrl || defaultWebhook,
            isActive: Boolean(localCfg.isActive),
            connectionVerified: Boolean(localCfg.connectionVerified),
            lastTestedAt: localCfg.lastTestedAt || null,
            updatedAt: localCfg.updatedAt,
            webhookLogsCount: logsCount,
            lastWebhookAt,
          },
        }
      }

      return {
        success: true,
        data: {
          organizationId,
          hasAccessToken: false,
          maskedAccessToken: '',
          publicKey: '',
          hasWebhookSecret: false,
          accountId: '',
          accountName: '',
          accountEmail: '',
          isSandbox: false,
          notificationUrl: defaultWebhook,
          isActive: false,
          connectionVerified: false,
          lastTestedAt: null,
          webhookLogsCount: 0,
          lastWebhookAt: null,
        },
      }
    } catch (err: any) {
      logger.error('Erro ao carregar configurações MP da organização', err)
      return {
        success: false,
        error: err.message || 'Falha ao carregar configurações do Mercado Pago.',
      }
    }
  },

  async saveOrganizationMercadoPagoConfig(params: {
    organizationId: UUID
    accessToken?: string
    publicKey: string
    webhookSecret?: string
    accountId?: string
    accountName?: string
    accountEmail?: string
    isSandbox: boolean
    notificationUrl: string
    isActive: boolean
    connectionVerified?: boolean
  }): Promise<ServiceResult<OrganizationMercadoPagoConfig>> {
    const defaultWebhook = 'https://directgest.vercel.app/api/mercadopago/marketplace-webhook'
    try {
      const existingLocal = getLocalMpConfig(params.organizationId)
      const cleanToken =
        params.accessToken && params.accessToken.trim() && !params.accessToken.includes('•')
          ? params.accessToken.trim()
          : existingLocal?.accessToken || ''
      const cleanSecret =
        params.webhookSecret && params.webhookSecret.trim() && !params.webhookSecret.includes('•')
          ? params.webhookSecret.trim()
          : existingLocal?.webhookSecret || ''
      const nowIso = new Date().toISOString()

      const nextLocal: LocalStoredMpConfig = {
        accessToken: cleanToken,
        publicKey: params.publicKey.trim(),
        webhookSecret: cleanSecret,
        accountId: params.accountId?.trim() || existingLocal?.accountId || '',
        accountName: params.accountName?.trim() || existingLocal?.accountName || '',
        accountEmail: params.accountEmail?.trim() || existingLocal?.accountEmail || '',
        isSandbox: Boolean(params.isSandbox),
        notificationUrl: params.notificationUrl.trim() || defaultWebhook,
        isActive: cleanToken.length > 10 ? Boolean(params.isActive) : Boolean(params.isActive),
        connectionVerified: Boolean(params.connectionVerified),
        lastTestedAt: params.connectionVerified ? nowIso : existingLocal?.lastTestedAt || null,
        updatedAt: nowIso,
      }
      setLocalMpConfig(params.organizationId, nextLocal)

      // 1. Tenta salvar via RPC oficial org_save_marketplace_mp_settings
      const { data, error } = await supabase.rpc('org_save_marketplace_mp_settings', {
        p_org_id: params.organizationId,
        p_access_token: params.accessToken ?? null,
        p_public_key: params.publicKey.trim(),
        p_webhook_secret: params.webhookSecret ?? null,
        p_account_id: params.accountId?.trim() || '',
        p_account_name: params.accountName?.trim() || '',
        p_account_email: params.accountEmail?.trim() || '',
        p_is_sandbox: params.isSandbox,
        p_notification_url: params.notificationUrl.trim() || defaultWebhook,
        p_is_active: params.isActive,
        p_connection_verified: Boolean(params.connectionVerified),
      })

      if (!error && data) {
        void emitAuditLog({
          empresaId: params.organizationId,
          modulo: 'CONFIGURACOES',
          acao: 'EDICAO',
          descricao: 'Atualizou as credenciais da Integração Mercado Pago • Marketplace',
          entidade: 'organization_mercadopago_settings',
          entidadeId: params.organizationId,
        })

        return this.getOrganizationMercadoPagoConfig(params.organizationId)
      }

      // 2. Fallback direto na tabela organization_mercadopago_settings caso a RPC não esteja no schema cache
      const { data: existingRow } = await supabase
        .from('organization_mercadopago_settings')
        .select('*')
        .eq('organization_id', params.organizationId)
        .maybeSingle()

      const finalDbToken =
        params.accessToken && params.accessToken.trim() && !params.accessToken.includes('•')
          ? params.accessToken.trim()
          : (existingRow as any)?.access_token || cleanToken

      const finalDbSecret =
        params.webhookSecret && params.webhookSecret.trim() && !params.webhookSecret.includes('•')
          ? params.webhookSecret.trim()
          : (existingRow as any)?.webhook_secret || cleanSecret

      if (existingRow) {
        await supabase
          .from('organization_mercadopago_settings')
          .update({
            access_token: finalDbToken,
            public_key: params.publicKey.trim(),
            webhook_secret: finalDbSecret,
            account_id: params.accountId?.trim() || (existingRow as any).account_id || '',
            account_name: params.accountName?.trim() || (existingRow as any).account_name || '',
            account_email: params.accountEmail?.trim() || (existingRow as any).account_email || '',
            is_sandbox: Boolean(params.isSandbox),
            notification_url: params.notificationUrl.trim() || defaultWebhook,
            is_active: Boolean(params.isActive),
            connection_verified: Boolean(params.connectionVerified),
            last_tested_at: params.connectionVerified ? nowIso : (existingRow as any).last_tested_at,
            updated_at: nowIso,
          })
          .eq('organization_id', params.organizationId)
      } else {
        await supabase.from('organization_mercadopago_settings').insert({
          organization_id: params.organizationId,
          access_token: finalDbToken,
          public_key: params.publicKey.trim(),
          webhook_secret: finalDbSecret,
          account_id: params.accountId?.trim() || '',
          account_name: params.accountName?.trim() || '',
          account_email: params.accountEmail?.trim() || '',
          is_sandbox: Boolean(params.isSandbox),
          notification_url: params.notificationUrl.trim() || defaultWebhook,
          is_active: Boolean(params.isActive),
          connection_verified: Boolean(params.connectionVerified),
          last_tested_at: params.connectionVerified ? nowIso : null,
        })
      }

      void emitAuditLog({
        empresaId: params.organizationId,
        modulo: 'CONFIGURACOES',
        acao: 'EDICAO',
        descricao: 'Atualizou as credenciais da Integração Mercado Pago • Marketplace',
        entidade: 'organization_mercadopago_settings',
        entidadeId: params.organizationId,
      })

      return this.getOrganizationMercadoPagoConfig(params.organizationId)
    } catch (err: any) {
      logger.error('Erro ao salvar configurações MP da organização', err)
      return {
        success: false,
        error: err.message || 'Falha ao salvar configurações.',
      }
    }
  },

  async testOrganizationMercadoPagoConnection(params: {
    organizationId: UUID
    accessToken?: string
  }): Promise<{
    connected: boolean
    credentialsConfigured: boolean
    apiCommunicating: boolean
    accountReadyForCharges: boolean
    webhookConfigured: boolean
    webhookReceivingEvents: boolean
    accountName?: string
    email?: string
    userId?: number
    siteId?: string
    isSandbox?: boolean
    error?: string
  }> {
    try {
      const apiBase = getApiBaseUrl()
      const localCfg = getLocalMpConfig(params.organizationId)
      const cleanToken =
        params.accessToken && !params.accessToken.includes('•')
          ? params.accessToken.trim()
          : localCfg?.accessToken || undefined

      const response = await fetch(`${apiBase}/api/mercadopago/test-connection`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationId: params.organizationId,
          accessToken: cleanToken,
        }),
      })

      const data = await response.json().catch(() => ({}))

      if (!response.ok || !data.connected) {
        return {
          connected: false,
          credentialsConfigured: Boolean(cleanToken),
          apiCommunicating: response.ok,
          accountReadyForCharges: false,
          webhookConfigured: false,
          webhookReceivingEvents: false,
          accountName: data.accountName,
          email: data.email,
          userId: data.userId,
          error: data.error || 'Não foi possível autenticar na API do Mercado Pago.',
        }
      }

      const cfgRes = await this.getOrganizationMercadoPagoConfig(params.organizationId)
      const cfg = cfgRes.success ? cfgRes.data : null
      const webhookConfigured = Boolean(
        cfg?.notificationUrl && cfg.notificationUrl.startsWith('https://'),
      )
      const webhookReceivingEvents = Boolean((cfg?.webhookLogsCount ?? 0) > 0)

      return {
        connected: true,
        credentialsConfigured: true,
        apiCommunicating: true,
        accountReadyForCharges: true,
        webhookConfigured,
        webhookReceivingEvents,
        accountName: data.accountName,
        email: data.email,
        userId: data.userId,
        siteId: data.siteId,
        isSandbox: Boolean(data.isSandbox),
      }
    } catch (err: any) {
      return {
        connected: false,
        credentialsConfigured: false,
        apiCommunicating: false,
        accountReadyForCharges: false,
        webhookConfigured: false,
        webhookReceivingEvents: false,
        error: err.message || 'Falha de comunicação ao testar conexão com o Mercado Pago.',
      }
    }
  },
}
