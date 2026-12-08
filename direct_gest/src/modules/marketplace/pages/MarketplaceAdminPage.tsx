import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Store,
  Search,
  Filter,
  RefreshCw,
  ExternalLink,
  Clock,
  CheckCircle2,
  Package,
  Truck,
  XCircle,
  ShoppingBag,
  Eye,
  BarChart3,
  CreditCard,
  TrendingUp,
  Settings,
  AlertCircle,
  Copy,
  Check,
  Link2,
} from 'lucide-react'
import { useOrganization } from '@modules/organizations/context/OrganizationContext'
import { useAuth } from '@modules/auth/context/AuthContext'
import { isSystemOwner } from '@shared/utils/system-owner'
import { useModuleAccess } from '@modules/access-control/context/ModuleAccessContext'
import { formatCurrency } from '@shared/utils/monetary'
import { formatPhoneNumber } from '@shared/utils/phone'
import { formatCustomerDocument } from '@modules/customers/utils/customer-document'
import {
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  type MarketplaceOrder,
  type MarketplaceOrderStatus,
  type MarketplacePaymentStatus,
  type MarketplacePaymentMethod,
  type MarketplaceAdminIndicators,
} from '../types/marketplace'
import { marketplaceOrdersService } from '../services/marketplace-orders.service'
import { marketplaceService } from '../services/marketplace.service'
import {
  MarketplaceOrderDetailsModal,
  getOrderStatusBadgeClass,
  getPaymentStatusBadgeClass,
} from '../components/MarketplaceOrderDetailsModal'
import { StoreLinkAndBannerModal } from '../components/StoreLinkAndBannerModal'

const INITIAL_INDICATORS: MarketplaceAdminIndicators = {
  totalOrders: 0,
  awaitingPayment: 0,
  paymentConfirmed: 0,
  inSeparation: 0,
  readyForPickup: 0,
  shipped: 0,
  completed: 0,
  cancelled: 0,
  approvedRevenue: 0,
  pendingRevenue: 0,
  cancelledAmount: 0,
  refundedAmount: 0,
  averageTicket: 0,
}

export function MarketplaceAdminPage() {
  const { currentOrganization, userRole } = useOrganization()
  const { user, profile } = useAuth()
  const { canAccessDashboardModule, inventoryAccessLevel } = useModuleAccess()

  const [activeView, setActiveView] = useState<'orders' | 'reports'>('orders')
  const [orders, setOrders] = useState<MarketplaceOrder[]>([])
  const [indicators, setIndicators] = useState<MarketplaceAdminIndicators>(INITIAL_INDICATORS)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [copiedStoreUrl, setCopiedStoreUrl] = useState(false)

  const [searchQuery, setSearchQuery] = useState('')
  const [orderNumberFilter, setOrderNumberFilter] = useState('')
  const [customerNameFilter, setCustomerNameFilter] = useState('')
  const [customerDocFilter, setCustomerDocFilter] = useState('')
  const [startDateFilter, setStartDateFilter] = useState('')
  const [endDateFilter, setEndDateFilter] = useState('')
  const [orderStatusFilter, setOrderStatusFilter] = useState<MarketplaceOrderStatus | 'all'>('all')
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<MarketplacePaymentStatus | 'all'>(
    'all',
  )
  const [paymentMethodFilter, setPaymentMethodFilter] = useState<MarketplacePaymentMethod | 'all'>(
    'all',
  )
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false)

  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null)
  const [showStoreLinkModal, setShowStoreLinkModal] = useState(false)
  const [storeSlug, setStoreSlug] = useState<string>(currentOrganization?.slug || '')

  const organizationId = currentOrganization?.id || ''
  const actorName = profile?.displayName || user?.email || 'Administrador'

  useEffect(() => {
    setStoreSlug(currentOrganization?.slug || '')
    if (!organizationId) return
    let active = true
    void marketplaceService.getStoreInfo(organizationId).then((res) => {
      if (active && res.success && res.data?.slug) {
        setStoreSlug(res.data.slug)
      }
    })
    return () => {
      active = false
    }
  }, [organizationId, currentOrganization?.slug])

  const isOwnerOrAdmin = userRole === 'owner' || userRole === 'admin'
  const canManageOrders =
    isOwnerOrAdmin ||
    canAccessDashboardModule('MOD-13') ||
    canAccessDashboardModule('MOD-01') ||
    (canAccessDashboardModule('MOD-02') && inventoryAccessLevel >= 2)
  const canCancelOrders =
    isOwnerOrAdmin || canAccessDashboardModule('MOD-13') || canAccessDashboardModule('MOD-01')
  const canConfigureMercadoPago =
    (isOwnerOrAdmin || canAccessDashboardModule('MOD-07')) && canAccessDashboardModule('MOD-13')

  const isDeveloperOwner = isSystemOwner(user)
  const isLocalhost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  const canUseLocalStore = isLocalhost && isDeveloperOwner

  const publicStorePath = storeSlug
    ? `/${storeSlug}`
    : organizationId
      ? `/marketplace?org=${organizationId}`
      : '/marketplace'

  const effectiveOrigin = canUseLocalStore
    ? window.location.origin
    : 'https://directgest.vercel.app'
  const currentHostLabel = canUseLocalStore
    ? window.location.host
    : 'directgest.vercel.app'

  const publicStoreDisplayUrl = `${effectiveOrigin}${publicStorePath}`

  const loadOrdersData = async () => {
    if (!organizationId) return
    setIsLoading(true)
    setLoadError(null)

    const res = await marketplaceOrdersService.listOrders(organizationId, {
      orderNumber: orderNumberFilter,
      customerName: customerNameFilter,
      customerDocument: customerDocFilter,
      startDate: startDateFilter || undefined,
      endDate: endDateFilter || undefined,
      orderStatus: orderStatusFilter,
      paymentStatus: paymentStatusFilter,
      paymentMethod: paymentMethodFilter,
      searchQuery,
    })

    setIsLoading(false)

    if (res.success) {
      setOrders(res.data.orders)
      setIndicators(res.data.indicators)
    } else {
      setLoadError(res.error)
    }
  }

  useEffect(() => {
    void loadOrdersData()
  }, [
    organizationId,
    startDateFilter,
    endDateFilter,
    orderStatusFilter,
    paymentStatusFilter,
    paymentMethodFilter,
  ])

  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      if (orderNumberFilter.trim()) {
        if (!order.orderNumber.toLowerCase().includes(orderNumberFilter.trim().toLowerCase())) {
          return false
        }
      }
      if (customerNameFilter.trim()) {
        if (!order.customerName.toLowerCase().includes(customerNameFilter.trim().toLowerCase())) {
          return false
        }
      }
      if (customerDocFilter.trim()) {
        const cleanFilter = customerDocFilter.replace(/[.\-/ ]/g, '').toLowerCase()
        const cleanDoc = (order.customerDocument || '').replace(/[.\-/ ]/g, '').toLowerCase()
        if (!cleanDoc.includes(cleanFilter)) return false
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase()
        const cleanQ = q.replace(/[.\-/ ]/g, '')
        const matchNum = order.orderNumber.toLowerCase().includes(q)
        const matchName = order.customerName.toLowerCase().includes(q)
        const matchDoc =
          cleanQ.length > 0 &&
          (order.customerDocument || '').replace(/[.\-/ ]/g, '').toLowerCase().includes(cleanQ)
        const matchPhone =
          cleanQ.length > 0 && (order.customerPhone || '').replace(/\D/g, '').includes(cleanQ)
        const matchItems = order.items.some(
          (i) =>
            i.productName.toLowerCase().includes(q) ||
            (i.productCode && i.productCode.toLowerCase().includes(q)),
        )
        if (!matchNum && !matchName && !matchDoc && !matchPhone && !matchItems) {
          return false
        }
      }
      return true
    })
  }, [orders, orderNumberFilter, customerNameFilter, customerDocFilter, searchQuery])

  const selectedOrder = useMemo(
    () => orders.find((o) => o.id === selectedOrderId) || null,
    [orders, selectedOrderId],
  )

  const salesReport = useMemo(
    () => marketplaceOrdersService.buildSalesReport(filteredOrders),
    [filteredOrders],
  )

  const handleCopyPublicStoreLink = () => {
    void navigator.clipboard.writeText(publicStoreDisplayUrl)
    setCopiedStoreUrl(true)
    setTimeout(() => setCopiedStoreUrl(false), 2500)
  }

  const handleClearFilters = () => {
    setSearchQuery('')
    setOrderNumberFilter('')
    setCustomerNameFilter('')
    setCustomerDocFilter('')
    setStartDateFilter('')
    setEndDateFilter('')
    setOrderStatusFilter('all')
    setPaymentStatusFilter('all')
    setPaymentMethodFilter('all')
  }

  return (
    <div className="space-y-6 pb-12">
      <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-purple-600 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-md">
              <Store className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                  Gestão de Vendas do Marketplace
                </h1>
                <span className="rounded-full bg-purple-100 dark:bg-purple-950/80 px-2.5 py-0.5 text-xs font-bold text-purple-800 dark:text-purple-300">
                  Administração
                </span>
              </div>
              <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                Acompanhe pedidos recebidos pela loja virtual, pagamentos via Mercado Pago, separação e movimentações de estoque de{' '}
                <strong>{currentOrganization?.name}</strong>.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowStoreLinkModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5820D] hover:bg-[#D96B00] px-4 py-2 text-xs font-bold text-white shadow-sm transition cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Link da Loja</span>
            </button>

            <button
              type="button"
              onClick={handleCopyPublicStoreLink}
              className="inline-flex items-center gap-1.5 rounded-xl border border-purple-200 dark:border-slate-700 bg-purple-50/70 dark:bg-slate-800 px-3.5 py-2 text-xs font-bold text-purple-700 dark:text-purple-300 hover:bg-purple-100 transition cursor-pointer"
              title={publicStoreDisplayUrl}
            >
              {copiedStoreUrl ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" /> Link Copiado!
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />{' '}
                  {storeSlug ? `${currentHostLabel}/${storeSlug}` : 'Copiar Link da Loja Virtual'}
                </>
              )}
            </button>

            {canUseLocalStore ? (
              <Link
                to={publicStorePath}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition"
              >
                <span>Abrir Loja Virtual Pública</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            ) : (
              <a
                href={publicStoreDisplayUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition"
              >
                <span>Abrir Loja Virtual Pública</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}

            {canConfigureMercadoPago && (
              <>
                <Link
                  to="/settings/organization?tab=marketplace-customization"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-purple-300 dark:border-purple-800 bg-purple-50 dark:bg-purple-950/50 px-3.5 py-2 text-xs font-bold text-purple-800 dark:text-purple-300 hover:bg-purple-100 transition"
                >
                  <Settings className="w-3.5 h-3.5" />
                  Customizar Loja (/marketplace)
                </Link>
                <Link
                  to="/settings/organization?tab=marketplace"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-3.5 py-2 text-xs font-bold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 transition"
                >
                  <Settings className="w-3.5 h-3.5" />
                  Configurar Mercado Pago
                </Link>
              </>
            )}

            <button
              type="button"
              onClick={() => void loadOrdersData()}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-200 transition cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              Atualizar
            </button>
          </div>
        </div>

        <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveView('orders')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              activeView === 'orders'
                ? 'bg-purple-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <ShoppingBag className="w-4 h-4" />
            Gerenciamento de Pedidos ({indicators.totalOrders})
          </button>

          <button
            type="button"
            onClick={() => setActiveView('reports')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              activeView === 'reports'
                ? 'bg-purple-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            Relatórios e Indicadores de Vendas
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
        <button
          type="button"
          onClick={() => setOrderStatusFilter('all')}
          className={`text-left p-4 rounded-2xl border transition cursor-pointer ${
            orderStatusFilter === 'all'
              ? 'border-purple-500 bg-purple-50/60 dark:bg-purple-950/30 ring-1 ring-purple-500'
              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-purple-300'
          }`}
        >
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
            Total Recebidos
          </span>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">
            {indicators.totalOrders}
          </div>
          <span className="text-[10px] text-slate-400 block mt-0.5">Pedidos no período</span>
        </button>

        <button
          type="button"
          onClick={() => setOrderStatusFilter('awaiting_payment')}
          className={`text-left p-4 rounded-2xl border transition cursor-pointer ${
            orderStatusFilter === 'awaiting_payment'
              ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 ring-1 ring-amber-500'
              : 'border-amber-200/80 dark:border-amber-900/40 bg-amber-50/40 dark:bg-amber-950/15 hover:border-amber-400'
          }`}
        >
          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-400 block">
            Aguardando Pgto
          </span>
          <div className="text-2xl font-black text-amber-700 dark:text-amber-300 mt-1">
            {indicators.awaitingPayment}
          </div>
          <span className="text-[10px] text-amber-600 block mt-0.5">
            {formatCurrency(indicators.pendingRevenue)}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setOrderStatusFilter('all')
            setPaymentStatusFilter(paymentStatusFilter === 'approved' ? 'all' : 'approved')
          }}
          className={`text-left p-4 rounded-2xl border transition cursor-pointer ${
            paymentStatusFilter === 'approved'
              ? 'border-teal-500 bg-teal-50 dark:bg-teal-950/40 ring-1 ring-teal-500'
              : 'border-teal-200/80 dark:border-teal-900/40 bg-teal-50/40 dark:bg-teal-950/15 hover:border-teal-400'
          }`}
        >
          <span className="text-[10px] font-bold uppercase tracking-wider text-teal-800 dark:text-teal-400 block">
            Pgtos Confirmados
          </span>
          <div className="text-2xl font-black text-teal-700 dark:text-teal-300 mt-1">
            {indicators.paymentConfirmed}
          </div>
          <span className="text-[10px] text-teal-600 block mt-0.5">
            {formatCurrency(indicators.approvedRevenue)}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setOrderStatusFilter('in_separation')}
          className={`text-left p-4 rounded-2xl border transition cursor-pointer ${
            orderStatusFilter === 'in_separation'
              ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/40 ring-1 ring-blue-500'
              : 'border-blue-200/80 dark:border-blue-900/40 bg-blue-50/40 dark:bg-blue-950/15 hover:border-blue-400'
          }`}
        >
          <span className="text-[10px] font-bold uppercase tracking-wider text-blue-800 dark:text-blue-400 block">
            Em Separação
          </span>
          <div className="text-2xl font-black text-blue-700 dark:text-blue-300 mt-1">
            {indicators.inSeparation}
          </div>
          <span className="text-[10px] text-blue-600 block mt-0.5">No estoque</span>
        </button>

        <button
          type="button"
          onClick={() => setOrderStatusFilter('shipped')}
          className={`text-left p-4 rounded-2xl border transition cursor-pointer ${
            orderStatusFilter === 'shipped'
              ? 'border-violet-500 bg-violet-50 dark:bg-violet-950/40 ring-1 ring-violet-500'
              : 'border-violet-200/80 dark:border-violet-900/40 bg-violet-50/40 dark:bg-violet-950/15 hover:border-violet-400'
          }`}
        >
          <span className="text-[10px] font-bold uppercase tracking-wider text-violet-800 dark:text-violet-400 block">
            Pedidos Enviados
          </span>
          <div className="text-2xl font-black text-violet-700 dark:text-violet-300 mt-1">
            {indicators.shipped + indicators.readyForPickup}
          </div>
          <span className="text-[10px] text-violet-600 block mt-0.5">
            Enviados / Retirada
          </span>
        </button>

        <button
          type="button"
          onClick={() => setOrderStatusFilter('completed')}
          className={`text-left p-4 rounded-2xl border transition cursor-pointer ${
            orderStatusFilter === 'completed'
              ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 ring-1 ring-emerald-500'
              : 'border-emerald-200/80 dark:border-emerald-900/40 bg-emerald-50/40 dark:bg-emerald-950/15 hover:border-emerald-400'
          }`}
        >
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-400 block">
            Concluídos
          </span>
          <div className="text-2xl font-black text-emerald-700 dark:text-emerald-300 mt-1">
            {indicators.completed}
          </div>
          <span className="text-[10px] text-emerald-600 block mt-0.5">Entregues</span>
        </button>

        <button
          type="button"
          onClick={() => setOrderStatusFilter('cancelled')}
          className={`text-left p-4 rounded-2xl border transition cursor-pointer ${
            orderStatusFilter === 'cancelled'
              ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/40 ring-1 ring-rose-500'
              : 'border-rose-200/80 dark:border-rose-900/40 bg-rose-50/40 dark:bg-rose-950/15 hover:border-rose-400'
          }`}
        >
          <span className="text-[10px] font-bold uppercase tracking-wider text-rose-800 dark:text-rose-400 block">
            Cancelados
          </span>
          <div className="text-2xl font-black text-rose-700 dark:text-rose-300 mt-1">
            {indicators.cancelled}
          </div>
          <span className="text-[10px] text-rose-600 block mt-0.5">
            Estornos: {formatCurrency(indicators.refundedAmount)}
          </span>
        </button>
      </div>

      {activeView === 'orders' && (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Pesquisar pedido por número, nome do cliente, CPF/CNPJ, telefone ou produto..."
                aria-label="Pesquisar pedidos"
                className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white focus:border-purple-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-purple-500/20"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filtrar por status do pedido"
                value={orderStatusFilter}
                onChange={(e) =>
                  setOrderStatusFilter(e.target.value as MarketplaceOrderStatus | 'all')
                }
                className="h-11 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <option value="all">Status do Pedido: Todos</option>
                <option value="awaiting_payment">Aguardando pagamento</option>
                <option value="payment_confirmed">Pagamento confirmado</option>
                <option value="in_separation">Em separação</option>
                <option value="ready_for_pickup">Pronto para retirada</option>
                <option value="shipped">Enviado</option>
                <option value="completed">Concluído</option>
                <option value="cancelled">Cancelado</option>
              </select>

              <select
                aria-label="Filtrar por status do pagamento"
                value={paymentStatusFilter}
                onChange={(e) =>
                  setPaymentStatusFilter(e.target.value as MarketplacePaymentStatus | 'all')
                }
                className="h-11 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <option value="all">Status do Pagamento: Todos</option>
                <option value="pending">Pendente</option>
                <option value="in_process">Em processamento</option>
                <option value="approved">Aprovado</option>
                <option value="rejected">Recusado</option>
                <option value="expired">Expirado</option>
                <option value="cancelled">Cancelado</option>
                <option value="refunded">Reembolsado</option>
                <option value="in_dispute">Em disputa</option>
              </select>

              <select
                aria-label="Filtrar por forma de pagamento"
                value={paymentMethodFilter}
                onChange={(e) =>
                  setPaymentMethodFilter(e.target.value as MarketplacePaymentMethod | 'all')
                }
                className="h-11 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <option value="all">Forma de Pagamento: Todas</option>
                <option value="pix">Pix</option>
                <option value="boleto">Boleto bancário</option>
              </select>

              <button
                type="button"
                onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
                className={`h-11 px-3.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  showAdvancedFilters
                    ? 'border-purple-500 bg-purple-50 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300'
                    : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                <Filter className="w-3.5 h-3.5" />
                Filtros Avançados
              </button>
            </div>
          </div>

          {showAdvancedFilters && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                  Número do Pedido
                </label>
                <input
                  type="text"
                  value={orderNumberFilter}
                  onChange={(e) => setOrderNumberFilter(e.target.value)}
                  placeholder="Ex: PED-2026..."
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                  Nome do Cliente
                </label>
                <input
                  type="text"
                  value={customerNameFilter}
                  onChange={(e) => setCustomerNameFilter(e.target.value)}
                  placeholder="Filtrar por cliente..."
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                  CPF / CNPJ
                </label>
                <input
                  type="text"
                  value={customerDocFilter}
                  onChange={(e) => setCustomerDocFilter(e.target.value)}
                  placeholder="Digite CPF ou CNPJ..."
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                  Data Inicial
                </label>
                <input
                  type="date"
                  value={startDateFilter}
                  onChange={(e) => setStartDateFilter(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                  Data Final
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="date"
                    value={endDateFilter}
                    onChange={(e) => setEndDateFilter(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="px-2.5 h-9 rounded-lg border border-slate-300 bg-white text-[11px] font-semibold text-slate-600 hover:bg-slate-100 shrink-0"
                  >
                    Limpar
                  </button>
                </div>
              </div>
            </div>
          )}

          {loadError && (
            <div className="p-4 rounded-2xl border border-rose-200 bg-rose-50 text-xs text-rose-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{loadError}</span>
            </div>
          )}

          <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 uppercase font-bold text-[10px] tracking-wider">
                  <tr>
                    <th className="py-3.5 px-4">Nº do Pedido</th>
                    <th className="py-3.5 px-4">Data / Horário</th>
                    <th className="py-3.5 px-4">Cliente</th>
                    <th className="py-3.5 px-4">CPF / CNPJ</th>
                    <th className="py-3.5 px-4">Telefone</th>
                    <th className="py-3.5 px-4 text-center">Qtd. Itens</th>
                    <th className="py-3.5 px-4 text-right">Valor Total</th>
                    <th className="py-3.5 px-4">Pagamento</th>
                    <th className="py-3.5 px-4">Status Pgto</th>
                    <th className="py-3.5 px-4">Status do Pedido</th>
                    <th className="py-3.5 px-4 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                  {isLoading ? (
                    <tr>
                      <td colSpan={11} className="py-12 text-center text-slate-400">
                        Carregando pedidos do Marketplace...
                      </td>
                    </tr>
                  ) : filteredOrders.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="py-12 text-center text-slate-400">
                        <div className="flex flex-col items-center gap-2">
                          <ShoppingBag className="w-8 h-8 text-slate-300" />
                          <span className="font-semibold text-slate-600 dark:text-slate-300">
                            Nenhum pedido encontrado
                          </span>
                          <span className="text-xs text-slate-400">
                            Os pedidos realizados pelos clientes na loja virtual aparecerão automaticamente aqui.
                          </span>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredOrders.map((order) => {
                      const cleanDoc = (order.customerDocument || '').replace(/[.\-/ ]/g, '')
                      const docType = cleanDoc.length > 11 ? 'company' : 'individual'
                      const totalUnits = order.items.reduce((acc, i) => acc + i.quantity, 0)

                      return (
                        <tr
                          key={order.id}
                          onClick={() => setSelectedOrderId(order.id)}
                          className="hover:bg-purple-50/40 dark:hover:bg-slate-800/50 transition cursor-pointer"
                        >
                          <td className="py-3.5 px-4 font-mono font-bold text-purple-700 dark:text-purple-400 whitespace-nowrap">
                            #{order.orderNumber}
                          </td>
                          <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {new Date(order.createdAt).toLocaleString('pt-BR', {
                              day: '2-digit',
                              month: '2-digit',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </td>
                          <td className="py-3.5 px-4 font-bold text-slate-900 dark:text-white">
                            {order.customerName}
                          </td>
                          <td className="py-3.5 px-4 font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {order.customerDocument
                              ? formatCustomerDocument(order.customerDocument, docType)
                              : '—'}
                          </td>
                          <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {order.customerPhone ? formatPhoneNumber(order.customerPhone) : '—'}
                          </td>
                          <td className="py-3.5 px-4 text-center font-semibold text-slate-700 dark:text-slate-300">
                            {totalUnits > 0 ? totalUnits : order.itemsCount}
                          </td>
                          <td className="py-3.5 px-4 text-right font-black text-slate-900 dark:text-white whitespace-nowrap">
                            {formatCurrency(order.total)}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 px-2 py-1 text-[11px] font-bold text-slate-700 dark:text-slate-300">
                              <CreditCard className="w-3 h-3" />
                              {PAYMENT_METHOD_LABELS[order.paymentMethod]}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border ${getPaymentStatusBadgeClass(
                                order.paymentStatus,
                              )}`}
                            >
                              {order.paymentStatus === 'approved' && (
                                <CheckCircle2 className="w-3 h-3" />
                              )}
                              {['pending', 'in_process'].includes(order.paymentStatus) && (
                                <Clock className="w-3 h-3" />
                              )}
                              {['rejected', 'expired', 'cancelled'].includes(
                                order.paymentStatus,
                              ) && <XCircle className="w-3 h-3" />}
                              {PAYMENT_STATUS_LABELS[order.paymentStatus]}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border ${getOrderStatusBadgeClass(
                                order.orderStatus,
                              )}`}
                            >
                              {order.orderStatus === 'in_separation' && (
                                <Package className="w-3 h-3" />
                              )}
                              {order.orderStatus === 'shipped' && <Truck className="w-3 h-3" />}
                              {order.orderStatus === 'completed' && (
                                <CheckCircle2 className="w-3 h-3" />
                              )}
                              {ORDER_STATUS_LABELS[order.orderStatus]}
                            </span>
                          </td>
                          <td
                            className="py-3.5 px-4 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => setSelectedOrderId(order.id)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-purple-50 dark:bg-purple-950/60 hover:bg-purple-100 px-3 py-1.5 text-xs font-bold text-purple-700 dark:text-purple-300 transition cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Detalhes
                            </button>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeView === 'reports' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="p-5 rounded-2xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/60 dark:bg-emerald-950/20">
              <span className="text-[11px] font-bold uppercase text-emerald-800 dark:text-emerald-400">
                Faturamento Aprovado
              </span>
              <div className="text-2xl font-black text-emerald-700 dark:text-emerald-300 mt-1">
                {formatCurrency(salesReport.indicators.approvedRevenue)}
              </div>
              <span className="text-[11px] text-emerald-600 block mt-1">
                {salesReport.indicators.paymentConfirmed} pedidos pagos
              </span>
            </div>

            <div className="p-5 rounded-2xl border border-blue-200 dark:border-blue-900/50 bg-blue-50/60 dark:bg-blue-950/20">
              <span className="text-[11px] font-bold uppercase text-blue-800 dark:text-blue-400">
                Ticket Médio (Aprovados)
              </span>
              <div className="text-2xl font-black text-blue-700 dark:text-blue-300 mt-1">
                {formatCurrency(salesReport.indicators.averageTicket)}
              </div>
              <span className="text-[11px] text-blue-600 block mt-1">
                Média por venda confirmada
              </span>
            </div>

            <div className="p-5 rounded-2xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/60 dark:bg-amber-950/20">
              <span className="text-[11px] font-bold uppercase text-amber-800 dark:text-amber-400">
                Pagamentos Pendentes
              </span>
              <div className="text-2xl font-black text-amber-700 dark:text-amber-300 mt-1">
                {formatCurrency(salesReport.indicators.pendingRevenue)}
              </div>
              <span className="text-[11px] text-amber-600 block mt-1">
                Não contabilizado no faturamento
              </span>
            </div>

            <div className="p-5 rounded-2xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/60 dark:bg-rose-950/20">
              <span className="text-[11px] font-bold uppercase text-rose-800 dark:text-rose-400">
                Cancelamentos (Sem Pgto)
              </span>
              <div className="text-2xl font-black text-rose-700 dark:text-rose-300 mt-1">
                {formatCurrency(salesReport.indicators.cancelledAmount)}
              </div>
              <span className="text-[11px] text-rose-600 block mt-1">
                {salesReport.indicators.cancelled} pedidos cancelados
              </span>
            </div>

            <div className="p-5 rounded-2xl border border-purple-200 dark:border-purple-900/50 bg-purple-50/60 dark:bg-purple-950/20">
              <span className="text-[11px] font-bold uppercase text-purple-800 dark:text-purple-400">
                Estornos / Reembolsos
              </span>
              <div className="text-2xl font-black text-purple-700 dark:text-purple-300 mt-1">
                {formatCurrency(salesReport.indicators.refundedAmount)}
              </div>
              <span className="text-[11px] text-purple-600 block mt-1">
                Valores devolvidos via MP
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs space-y-4">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-purple-600" />
                Vendas por Forma de Pagamento
              </h3>
              <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 uppercase text-[10px] font-bold">
                    <tr>
                      <th className="py-3 px-4">Modalidade</th>
                      <th className="py-3 px-4 text-center">Qtd. Pedidos</th>
                      <th className="py-3 px-4 text-right">Aprovado (Recebido)</th>
                      <th className="py-3 px-4 text-right">Pendente</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {salesReport.byPaymentMethod.map((row) => (
                      <tr key={row.method}>
                        <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                          {row.label}
                        </td>
                        <td className="py-3 px-4 text-center font-semibold">{row.ordersCount}</td>
                        <td className="py-3 px-4 text-right font-bold text-emerald-600">
                          {formatCurrency(row.approvedRevenue)}
                        </td>
                        <td className="py-3 px-4 text-right font-semibold text-amber-600">
                          {formatCurrency(row.pendingAmount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs space-y-4">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-600" />
                Produtos Mais Vendidos (Maior Saída de Estoque)
              </h3>
              {salesReport.topSellingProducts.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">
                  Nenhuma venda com pagamento confirmado registrada no período selecionado.
                </p>
              ) : (
                <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 uppercase text-[10px] font-bold">
                      <tr>
                        <th className="py-3 px-4">Código</th>
                        <th className="py-3 px-4">Produto</th>
                        <th className="py-3 px-4 text-center">Qtd. Vendida</th>
                        <th className="py-3 px-4 text-right">Total Faturado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {salesReport.topSellingProducts.slice(0, 10).map((prod) => (
                        <tr key={prod.inventoryItemId}>
                          <td className="py-3 px-4 font-mono text-slate-500">
                            #{prod.productCode}
                          </td>
                          <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                            {prod.productName}
                          </td>
                          <td className="py-3 px-4 text-center font-semibold">
                            {prod.quantitySold} {prod.unit}
                          </td>
                          <td className="py-3 px-4 text-right font-black text-emerald-600">
                            {formatCurrency(prod.totalRevenue)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <MarketplaceOrderDetailsModal
        order={selectedOrder}
        organizationId={organizationId}
        actorName={actorName}
        canManageOrders={canManageOrders}
        canCancelOrders={canCancelOrders}
        onClose={() => setSelectedOrderId(null)}
        onOrderUpdated={() => void loadOrdersData()}
      />

      <StoreLinkAndBannerModal
        isOpen={showStoreLinkModal}
        organizationId={organizationId}
        organizationName={currentOrganization?.name || 'Minha Loja'}
        currentSlug={storeSlug}
        onClose={() => setShowStoreLinkModal(false)}
        onSlugSaved={(newSlug) => setStoreSlug(newSlug)}
      />
    </div>
  )
}
