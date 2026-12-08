import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import {
  PackageCheck,
  ArrowLeft,
  Clock,
  CheckCircle2,
  XCircle,
  QrCode,
  FileText,
  Copy,
  Check,
  RefreshCw,
  Eye,
  X,
  Bell,
  User,
  ExternalLink,
  ShoppingBag,
  Search,
  Truck,
  Package,
  CreditCard,
  MapPin,
  AlertTriangle,
  Calendar,
  Hash,
  FileSpreadsheet,
  Download,
  ThumbsUp,
  ThumbsDown,
  Wrench,
} from 'lucide-react'
import { useOrganization } from '@modules/organizations/context/OrganizationContext'
import { formatCurrency } from '@shared/utils/monetary'
import { formatCustomerDocument } from '@modules/customers/utils/customer-document'
import { supabase } from '@app/config/supabase'
import { downloadQuotePdf } from '@modules/orcafacil/utils/quote-pdf'
import type { QuoteDetail } from '@modules/orcafacil/services/quote.service'
import { MarketplaceCartProvider, useMarketplaceCart } from '../context/MarketplaceCartContext'
import { MarketplaceHeader } from '../components/MarketplaceHeader'
import { MarketplaceCustomerAuthModal } from '../components/MarketplaceCustomerAuthModal'
import { marketplaceService } from '../services/marketplace.service'
import {
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  QUOTE_STATUS_LABELS,
  type MarketplaceOrder,
  type MarketplaceOrderStatus,
  type MarketplaceCustomerNotification,
  type MarketplaceCustomerQuote,
  type CustomerQuoteStatus,
  type StoreInfo,
} from '../types/marketplace'
import {
  getOrderStatusBadgeClass,
  getPaymentStatusBadgeClass,
} from '../components/MarketplaceOrderDetailsModal'

const ORDER_STEPS: Array<{
  key: MarketplaceOrderStatus
  label: string
  shortDesc: string
}> = [
  {
    key: 'awaiting_payment',
    label: 'Pedido Recebido',
    shortDesc: 'Aguardando pagamento',
  },
  {
    key: 'payment_confirmed',
    label: 'Pagamento Confirmado',
    shortDesc: 'Aprovado pela loja',
  },
  {
    key: 'in_separation',
    label: 'Em Separação',
    shortDesc: 'Preparando no estoque',
  },
  {
    key: 'shipped',
    label: 'Enviado / Retirada',
    shortDesc: 'Pronto ou em transporte',
  },
  {
    key: 'completed',
    label: 'Concluído',
    shortDesc: 'Compra entregue',
  },
]

const QUOTE_STEPS: Array<{
  key: CustomerQuoteStatus
  label: string
  shortDesc: string
}> = [
  {
    key: 'draft',
    label: 'Em Elaboração',
    shortDesc: 'Criado pela empresa',
  },
  {
    key: 'sent',
    label: 'Enviado / Em Aberto',
    shortDesc: 'Aguardando sua análise',
  },
  {
    key: 'approved',
    label: 'Aprovado',
    shortDesc: 'Proposta aceita',
  },
  {
    key: 'completed',
    label: 'Concluído / Faturado',
    shortDesc: 'Atendimento finalizado',
  },
]

function getOrderStepIndex(orderStatus: MarketplaceOrderStatus, paymentStatus: string): number {
  if (orderStatus === 'cancelled') return -1
  if (orderStatus === 'completed') return 4
  if (orderStatus === 'shipped' || orderStatus === 'ready_for_pickup') return 3
  if (orderStatus === 'in_separation') return 2
  if (orderStatus === 'payment_confirmed' || paymentStatus === 'approved') return 1
  return 0
}

function getQuoteStepIndex(status: CustomerQuoteStatus): number {
  if (status === 'rejected') return -1
  if (status === 'completed') return 3
  if (status === 'approved') return 2
  if (status === 'sent') return 1
  return 0
}

function getQuoteStatusBadgeClass(status: CustomerQuoteStatus): string {
  switch (status) {
    case 'approved':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200'
    case 'completed':
      return 'bg-purple-50 text-purple-700 border-purple-200'
    case 'sent':
      return 'bg-blue-50 text-blue-700 border-blue-200'
    case 'rejected':
      return 'bg-rose-50 text-rose-700 border-rose-200'
    case 'draft':
    default:
      return 'bg-amber-50 text-amber-800 border-amber-200'
  }
}

function getQuoteStatusLabel(quote: MarketplaceCustomerQuote): string {
  if (quote.status === 'approved') {
    if (quote.approvedBy === 'client' || quote.approvedBy === 'customer') {
      return 'Aprovado por você'
    }
    return 'Aprovado pela empresa'
  }
  return QUOTE_STATUS_LABELS[quote.status] || 'Em Elaboração'
}

function OrderProgressStepper({ order }: { order: MarketplaceOrder }) {
  if (order.orderStatus === 'cancelled') {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-3.5 flex items-center gap-3 text-xs text-rose-800">
        <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
        <div>
          <strong className="font-bold block">Compra Cancelada</strong>
          <span>
            {order.cancellationReason
              ? `Motivo: ${order.cancellationReason}`
              : 'Este pedido foi cancelado.'}
            {order.paymentStatus === 'refunded' && ' • O valor pago foi estornado.'}
          </span>
        </div>
      </div>
    )
  }

  const currentIdx = getOrderStepIndex(order.orderStatus, order.paymentStatus)

  return (
    <div className="py-2">
      <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
        {ORDER_STEPS.map((step, idx) => {
          const isCompleted = idx < currentIdx || order.orderStatus === 'completed'
          const isCurrent = idx === currentIdx && order.orderStatus !== 'completed'

          const stepTitle =
            step.key === 'shipped' && order.orderStatus === 'ready_for_pickup'
              ? 'Pronto p/ Retirada'
              : step.label

          return (
            <div key={step.key} className="flex flex-col">
              <div className="flex items-center gap-1.5 mb-1.5">
                <div
                  className={`h-2 flex-1 rounded-full transition-all ${
                    isCompleted
                      ? 'bg-emerald-500'
                      : isCurrent
                        ? 'bg-purple-600 animate-pulse'
                        : 'bg-gray-200'
                  }`}
                />
              </div>
              <div className="flex items-start gap-1">
                {isCompleted ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                ) : isCurrent ? (
                  <Clock className="w-3.5 h-3.5 text-purple-600 shrink-0 mt-0.5" />
                ) : (
                  <span className="w-3.5 h-3.5 rounded-full border border-gray-300 inline-block shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <span
                    className={`block text-[11px] font-bold truncate ${
                      isCompleted
                        ? 'text-emerald-800'
                        : isCurrent
                          ? 'text-purple-700'
                          : 'text-gray-400'
                    }`}
                  >
                    {stepTitle}
                  </span>
                  <span className="hidden sm:block text-[10px] text-gray-400 truncate">
                    {step.shortDesc}
                  </span>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function QuoteProgressStepper({ quote }: { quote: MarketplaceCustomerQuote }) {
  if (quote.status === 'rejected') {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-3.5 flex items-center gap-3 text-xs text-rose-800">
        <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
        <div>
          <strong className="font-bold block">Orçamento Recusado</strong>
          <span>Esta proposta comercial foi marcada como recusada.</span>
        </div>
      </div>
    )
  }

  const currentIdx = getQuoteStepIndex(quote.status)

  return (
    <div className="py-2">
      <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
        {QUOTE_STEPS.map((step, idx) => {
          const isCompleted = idx < currentIdx || quote.status === 'completed'
          const isCurrent = idx === currentIdx && quote.status !== 'completed'

          return (
            <div key={step.key} className="flex flex-col">
              <div className="flex items-center gap-1.5 mb-1.5">
                <div
                  className={`h-2 flex-1 rounded-full transition-all ${
                    isCompleted
                      ? 'bg-emerald-500'
                      : isCurrent
                        ? 'bg-indigo-600 animate-pulse'
                        : 'bg-gray-200'
                  }`}
                />
              </div>
              <div className="flex items-start gap-1">
                {isCompleted ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                ) : isCurrent ? (
                  <Clock className="w-3.5 h-3.5 text-indigo-600 shrink-0 mt-0.5" />
                ) : (
                  <span className="w-3.5 h-3.5 rounded-full border border-gray-300 inline-block shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <span
                    className={`block text-[11px] font-bold truncate ${
                      isCompleted
                        ? 'text-emerald-800'
                        : isCurrent
                          ? 'text-indigo-700'
                          : 'text-gray-400'
                    }`}
                  >
                    {step.label}
                  </span>
                  <span className="hidden sm:block text-[10px] text-gray-400 truncate">
                    {step.shortDesc}
                  </span>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function CustomerOrdersContent({ storeInfo }: { storeInfo: StoreInfo | null }) {
  const { authenticatedCustomer, setAuthenticatedCustomer } = useMarketplaceCart()
  const [searchParams, setSearchParams] = useSearchParams()
  const location = useLocation()

  const initialSection =
    searchParams.get('tab') === 'quotes' ||
    searchParams.get('tab') === 'orcamentos' ||
    location.pathname.includes('orcamentos')
      ? 'quotes'
      : 'orders'

  const [activeSection, setActiveSection] = useState<'orders' | 'quotes'>(initialSection)

  const [orders, setOrders] = useState<MarketplaceOrder[]>([])
  const [quotes, setQuotes] = useState<MarketplaceCustomerQuote[]>([])
  const [notifications, setNotifications] = useState<MarketplaceCustomerNotification[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selectedOrder, setSelectedOrder] = useState<MarketplaceOrder | null>(null)
  const [selectedQuote, setSelectedQuote] = useState<MarketplaceCustomerQuote | null>(null)
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false)
  const [copiedPix, setCopiedPix] = useState(false)
  const [copiedBarcode, setCopiedBarcode] = useState(false)
  const [isSyncingPayment, setIsSyncingPayment] = useState(false)
  const [isReissuing, setIsReissuing] = useState(false)
  const [isCancellingOrder, setIsCancellingOrder] = useState(false)
  const [isRespondingQuoteId, setIsRespondingQuoteId] = useState<string | null>(null)
  const [actionFeedback, setActionFeedback] = useState<string | null>(null)

  // Filtros da aba de Compras
  const [statusTab, setStatusTab] = useState<
    'all' | 'awaiting_payment' | 'in_progress' | 'completed' | 'cancelled'
  >('all')

  // Filtros da aba de Orçamentos
  const [quoteStatusTab, setQuoteStatusTab] = useState<
    'all' | 'open' | 'approved' | 'completed' | 'rejected'
  >('all')

  const [searchQuery, setSearchQuery] = useState('')

  const storeQuery = storeInfo?.id ? `?org=${storeInfo.id}` : ''
  const primaryColor = storeInfo?.customization?.primaryColor || '#7c3aed'

  const handleSwitchSection = (section: 'orders' | 'quotes') => {
    setActiveSection(section)
    const nextParams = new URLSearchParams(searchParams)
    if (section === 'quotes') {
      nextParams.set('tab', 'orcamentos')
    } else {
      nextParams.delete('tab')
    }
    setSearchParams(nextParams, { replace: true })
  }

  const loadCustomerOrdersAndQuotes = async () => {
    if (!storeInfo?.id || !authenticatedCustomer?.id || !authenticatedCustomer?.document) return
    setIsLoading(true)
    setError(null)

    const res = await marketplaceService.getCustomerOrders(
      storeInfo.id,
      authenticatedCustomer.id,
      authenticatedCustomer.document,
    )

    setIsLoading(false)

    if (res.success) {
      setOrders(res.data.orders)
      setQuotes(res.data.quotes || [])
      setNotifications(res.data.notifications)
      if (selectedOrder) {
        const refreshed = res.data.orders.find((o) => o.id === selectedOrder.id)
        if (refreshed) setSelectedOrder(refreshed)
      }
      if (selectedQuote) {
        const refreshedQuote = (res.data.quotes || []).find((q) => q.id === selectedQuote.id)
        if (refreshedQuote) setSelectedQuote(refreshedQuote)
      }
    } else {
      setError(res.error)
    }
  }

  useEffect(() => {
    if (storeInfo?.id && authenticatedCustomer?.id) {
      void loadCustomerOrdersAndQuotes()
    }
  }, [storeInfo?.id, authenticatedCustomer?.id])

  // Atualização instantânea via Supabase Realtime para Compras e Orçamentos do cliente
  useEffect(() => {
    if (!storeInfo?.id || !authenticatedCustomer?.id) return

    const channel = supabase
      .channel(`customer_portal_live_${authenticatedCustomer.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'marketplace_orders',
          filter: `customer_id=eq.${authenticatedCustomer.id}`,
        },
        () => {
          void loadCustomerOrdersAndQuotes()
        },
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'quotes',
          filter: `customer_id=eq.${authenticatedCustomer.id}`,
        },
        () => {
          void loadCustomerOrdersAndQuotes()
        },
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [storeInfo?.id, authenticatedCustomer?.id])

  // Resumo das compras do cliente
  const summary = useMemo(() => {
    const total = orders.length
    const awaitingPayment = orders.filter(
      (o) =>
        o.orderStatus === 'awaiting_payment' &&
        ['pending', 'in_process', 'expired', 'rejected'].includes(o.paymentStatus),
    ).length
    const inProgress = orders.filter((o) =>
      ['payment_confirmed', 'in_separation', 'ready_for_pickup', 'shipped'].includes(o.orderStatus),
    ).length
    const completed = orders.filter((o) => o.orderStatus === 'completed').length
    const cancelled = orders.filter((o) => o.orderStatus === 'cancelled').length

    return { total, awaitingPayment, inProgress, completed, cancelled }
  }, [orders])

  // Resumo dos orçamentos do cliente
  const quotesSummary = useMemo(() => {
    const total = quotes.length
    const open = quotes.filter((q) => q.status === 'draft' || q.status === 'sent').length
    const approved = quotes.filter((q) => q.status === 'approved').length
    const completed = quotes.filter((q) => q.status === 'completed').length
    const rejected = quotes.filter((q) => q.status === 'rejected').length

    return { total, open, approved, completed, rejected }
  }, [quotes])

  // Compras filtradas por aba de status e busca por número ou produto
  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      if (statusTab === 'awaiting_payment') {
        if (order.orderStatus !== 'awaiting_payment') return false
      } else if (statusTab === 'in_progress') {
        if (
          !['payment_confirmed', 'in_separation', 'ready_for_pickup', 'shipped'].includes(
            order.orderStatus,
          )
        ) {
          return false
        }
      } else if (statusTab === 'completed') {
        if (order.orderStatus !== 'completed') return false
      } else if (statusTab === 'cancelled') {
        if (order.orderStatus !== 'cancelled') return false
      }

      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase()
        const matchNumber = order.orderNumber.toLowerCase().includes(q)
        const matchProduct = order.items.some(
          (i) =>
            i.productName.toLowerCase().includes(q) ||
            (i.productCode && i.productCode.toLowerCase().includes(q)),
        )
        if (!matchNumber && !matchProduct) return false
      }

      return true
    })
  }, [orders, statusTab, searchQuery])

  // Orçamentos filtrados por aba de status e busca por número ou item
  const filteredQuotes = useMemo(() => {
    return quotes.filter((quote) => {
      if (quoteStatusTab === 'open') {
        if (quote.status !== 'draft' && quote.status !== 'sent') return false
      } else if (quoteStatusTab === 'approved') {
        if (quote.status !== 'approved') return false
      } else if (quoteStatusTab === 'completed') {
        if (quote.status !== 'completed') return false
      } else if (quoteStatusTab === 'rejected') {
        if (quote.status !== 'rejected') return false
      }

      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase()
        const matchNumber = quote.quoteNumber.toLowerCase().includes(q)
        const matchNotes = quote.notes && quote.notes.toLowerCase().includes(q)
        const matchItem = quote.items.some((i) => i.description.toLowerCase().includes(q))
        if (!matchNumber && !matchNotes && !matchItem) return false
      }

      return true
    })
  }, [quotes, quoteStatusTab, searchQuery])

  const handleCheckPayment = async (order: MarketplaceOrder) => {
    if (!storeInfo?.id) return
    setIsSyncingPayment(true)
    setActionFeedback(null)
    const res = await marketplaceService.checkOrderPaymentStatus({
      organizationId: storeInfo.id,
      orderId: order.id,
      mpPaymentId: order.latestTransaction?.mpPaymentId,
    })
    await loadCustomerOrdersAndQuotes()
    setIsSyncingPayment(false)

    if (res.success && res.data.isApproved) {
      setActionFeedback(
        'Pagamento confirmado com sucesso! Seu pedido já está sendo processado pela loja.',
      )
    } else {
      setActionFeedback(
        'Status consultado: ainda aguardando confirmação do pagamento pelo Mercado Pago.',
      )
    }
    setTimeout(() => setActionFeedback(null), 5000)
  }

  const handleReissuePayment = async (order: MarketplaceOrder) => {
    if (!storeInfo?.id) return
    setIsReissuing(true)
    setActionFeedback(null)
    const res = await marketplaceService.generateOrderPayment({
      organizationId: storeInfo.id,
      orderId: order.id,
      paymentMethod: order.paymentMethod,
    })
    await loadCustomerOrdersAndQuotes()
    setIsReissuing(false)

    if (res.success) {
      setActionFeedback('Nova cobrança gerada com sucesso para o seu pedido!')
    }
    setTimeout(() => setActionFeedback(null), 5000)
  }

  const handleCancelPendingOrder = async (order: MarketplaceOrder) => {
    if (!storeInfo?.id || !authenticatedCustomer) return
    if (
      !window.confirm(
        `Deseja realmente cancelar o pedido #${order.orderNumber}? Esta ação liberará os itens reservados.`,
      )
    ) {
      return
    }

    setIsCancellingOrder(true)
    const res = await marketplaceService.cancelCustomerPendingOrder({
      organizationId: storeInfo.id,
      orderId: order.id,
      customerName: authenticatedCustomer.name,
      reason: 'Cancelado pelo cliente na área Minhas Compras antes do pagamento',
    })
    await loadCustomerOrdersAndQuotes()
    setIsCancellingOrder(false)

    if (res.success) {
      setActionFeedback(`Pedido #${order.orderNumber} cancelado com sucesso.`)
      setTimeout(() => setActionFeedback(null), 5000)
    }
  }

  const handleRespondQuote = async (
    quote: MarketplaceCustomerQuote,
    decision: 'approve' | 'reject',
  ) => {
    if (!storeInfo?.id || !authenticatedCustomer?.id || !authenticatedCustomer?.document) return

    const confirmText =
      decision === 'approve'
        ? `Deseja confirmar a aprovação do Orçamento #${quote.quoteNumber} no valor de ${formatCurrency(quote.total)}?`
        : `Deseja recusar o Orçamento #${quote.quoteNumber}?`

    if (!window.confirm(confirmText)) return

    setIsRespondingQuoteId(quote.id)
    setActionFeedback(null)

    const res = await marketplaceService.respondToCustomerQuote({
      organizationId: storeInfo.id,
      customerId: authenticatedCustomer.id,
      customerDocument: authenticatedCustomer.document,
      quoteId: quote.id,
      decision,
    })

    await loadCustomerOrdersAndQuotes()
    setIsRespondingQuoteId(null)

    if (res.success) {
      setActionFeedback(res.data.message)
      setTimeout(() => setActionFeedback(null), 5000)
    } else {
      setError(res.error)
    }
  }

  const handleDownloadQuotePdf = (quote: MarketplaceCustomerQuote) => {
    if (!storeInfo || !authenticatedCustomer) return

    const quoteForPdf: QuoteDetail = {
      id: quote.id,
      organizationId: storeInfo.id,
      customerId: authenticatedCustomer.id || storeInfo.id,
      customerName: authenticatedCustomer.name,
      customerPhone: authenticatedCustomer.phone || null,
      customerEmail: authenticatedCustomer.email || null,
      customerAddress: authenticatedCustomer.address || null,
      quoteNumber: quote.quoteNumber,
      status: quote.status,
      subtotal: quote.subtotal,
      discount: quote.discount,
      total: quote.total,
      validUntil: quote.validUntil,
      notes: quote.notes,
      createdAt: quote.createdAt,
      updatedAt: quote.updatedAt,
      creatorName: storeInfo.name,
      sellerName: storeInfo.name,
      items: quote.items.map((item) => ({
        id: item.id,
        description: item.description,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        total: item.total,
        sortOrder: item.sortOrder,
        inventoryItemId: item.inventoryItemId ?? null,
        unit: item.unit,
        itemType: item.itemType,
      })),
    }

    try {
      downloadQuotePdf(quoteForPdf, {
        organizationName: storeInfo.name,
      })
    } catch {
      alert('Não foi possível gerar o PDF deste orçamento no momento.')
    }
  }

  if (!authenticatedCustomer) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center space-y-5">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-purple-100 text-purple-700 shadow-xs">
          <User className="w-8 h-8" />
        </div>
        <div>
          <h1 className="text-xl font-black text-gray-900">
            Consulte Suas Compras e Orçamentos
          </h1>
          <p className="text-xs text-gray-500 mt-1 leading-relaxed">
            Entre na sua conta ou informe seu CPF/CNPJ para visualizar todas as compras realizadas na loja virtual, acompanhar o status dos seus orçamentos, aprovar propostas e acessar seus códigos Pix ou boletos.
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => setIsAuthModalOpen(true)}
            className="rounded-xl bg-purple-600 hover:bg-purple-700 px-6 py-3 text-xs font-bold text-white shadow-md transition cursor-pointer"
          >
            Entrar / Consultar Compras e Orçamentos
          </button>
          <Link
            to={`/marketplace${storeQuery}`}
            className="rounded-xl border border-gray-300 bg-white hover:bg-gray-50 px-5 py-3 text-xs font-bold text-gray-700 transition"
          >
            Voltar à Loja
          </Link>
        </div>

        {storeInfo && (
          <MarketplaceCustomerAuthModal
            isOpen={isAuthModalOpen}
            orgId={storeInfo.id}
            onClose={() => setIsAuthModalOpen(false)}
            onAuthenticated={(cust) => {
              setAuthenticatedCustomer(cust)
              setIsAuthModalOpen(false)
            }}
          />
        )}
      </div>
    )
  }

  const cleanDoc = (authenticatedCustomer.document || '').replace(/[.\-/ ]/g, '')
  const docType = cleanDoc.length > 11 ? 'company' : 'individual'

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* CABEÇALHO DA ÁREA DO CLIENTE (COMPRAS + ORÇAMENTOS) */}
      <div className="rounded-3xl border border-gray-200 bg-white p-6 sm:p-8 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <Link
              to={`/marketplace${storeQuery}`}
              style={{ color: primaryColor }}
              className="inline-flex items-center gap-1.5 text-xs font-bold hover:underline mb-2"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Voltar ao catálogo da loja
            </Link>
            <h1 className="text-2xl font-black text-gray-900 flex items-center gap-2.5">
              <PackageCheck className="w-7 h-7" style={{ color: primaryColor }} />
              Minhas Compras e Orçamentos
            </h1>
            <p className="text-xs text-gray-500 mt-1">
              Cliente: <strong className="text-gray-800">{authenticatedCustomer.name}</strong> • Documento:{' '}
              <span className="font-mono">
                {formatCustomerDocument(authenticatedCustomer.document, docType)}
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadCustomerOrdersAndQuotes()}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 px-4 py-2.5 text-xs font-bold text-gray-700 transition cursor-pointer self-start sm:self-center shadow-2xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Atualizar Status
          </button>
        </div>

        {/* SELETOR PRINCIPAL: MINHAS COMPRAS VS MEUS ORÇAMENTOS */}
        <div className="mt-6 flex flex-wrap items-center gap-2.5 border-b border-gray-100 pb-5">
          <button
            type="button"
            onClick={() => handleSwitchSection('orders')}
            className={`inline-flex items-center gap-2 rounded-2xl px-5 py-3 text-xs sm:text-sm font-black transition cursor-pointer ${
              activeSection === 'orders'
                ? 'bg-purple-600 text-white shadow-md shadow-purple-500/20'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Minhas Compras ({orders.length})</span>
            {summary.awaitingPayment > 0 && (
              <span
                className={`ml-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  activeSection === 'orders'
                    ? 'bg-amber-400 text-gray-950'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {summary.awaitingPayment} aguardando pgto
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => handleSwitchSection('quotes')}
            className={`inline-flex items-center gap-2 rounded-2xl px-5 py-3 text-xs sm:text-sm font-black transition cursor-pointer ${
              activeSection === 'quotes'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/20'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Meus Orçamentos ({quotes.length})</span>
            {quotesSummary.open > 0 && (
              <span
                className={`ml-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  activeSection === 'quotes'
                    ? 'bg-amber-400 text-gray-950'
                    : 'bg-indigo-100 text-indigo-800'
                }`}
              >
                {quotesSummary.open} em aberto
              </span>
            )}
          </button>
        </div>

        {/* CARDS DE RESUMO DOS STATUS (COMPRAS OU ORÇAMENTOS) */}
        {activeSection === 'orders' ? (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mt-5">
            <button
              type="button"
              onClick={() => setStatusTab('all')}
              className={`text-left p-3.5 rounded-2xl border transition cursor-pointer ${
                statusTab === 'all'
                  ? 'border-purple-600 bg-purple-50/70 ring-1 ring-purple-600'
                  : 'border-gray-200 bg-gray-50/50 hover:bg-gray-100/70'
              }`}
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 block">
                Todas as Compras
              </span>
              <span className="text-xl font-black text-gray-900 mt-0.5 block">{summary.total}</span>
            </button>

            <button
              type="button"
              onClick={() => setStatusTab('awaiting_payment')}
              className={`text-left p-3.5 rounded-2xl border transition cursor-pointer ${
                statusTab === 'awaiting_payment'
                  ? 'border-amber-500 bg-amber-50 ring-1 ring-amber-500'
                  : 'border-amber-200/80 bg-amber-50/40 hover:bg-amber-50'
              }`}
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 block">
                Aguardando Pgto
              </span>
              <span className="text-xl font-black text-amber-700 mt-0.5 block">
                {summary.awaitingPayment}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setStatusTab('in_progress')}
              className={`text-left p-3.5 rounded-2xl border transition cursor-pointer ${
                statusTab === 'in_progress'
                  ? 'border-blue-500 bg-blue-50 ring-1 ring-blue-500'
                  : 'border-blue-200/80 bg-blue-50/40 hover:bg-blue-50'
              }`}
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-blue-800 block">
                Em Andamento
              </span>
              <span className="text-xl font-black text-blue-700 mt-0.5 block">
                {summary.inProgress}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setStatusTab('completed')}
              className={`text-left p-3.5 rounded-2xl border transition cursor-pointer ${
                statusTab === 'completed'
                  ? 'border-emerald-500 bg-emerald-50 ring-1 ring-emerald-500'
                  : 'border-emerald-200/80 bg-emerald-50/40 hover:bg-emerald-50'
              }`}
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 block">
                Concluídas
              </span>
              <span className="text-xl font-black text-emerald-700 mt-0.5 block">
                {summary.completed}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setStatusTab('cancelled')}
              className={`text-left p-3.5 rounded-2xl border transition cursor-pointer ${
                statusTab === 'cancelled'
                  ? 'border-rose-500 bg-rose-50 ring-1 ring-rose-500'
                  : 'border-rose-200/80 bg-rose-50/40 hover:bg-rose-50'
              }`}
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-rose-800 block">
                Canceladas
              </span>
              <span className="text-xl font-black text-rose-700 mt-0.5 block">
                {summary.cancelled}
              </span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mt-5">
            <button
              type="button"
              onClick={() => setQuoteStatusTab('all')}
              className={`text-left p-3.5 rounded-2xl border transition cursor-pointer ${
                quoteStatusTab === 'all'
                  ? 'border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-600'
                  : 'border-gray-200 bg-gray-50/50 hover:bg-gray-100/70'
              }`}
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 block">
                Todos os Orçamentos
              </span>
              <span className="text-xl font-black text-gray-900 mt-0.5 block">
                {quotesSummary.total}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setQuoteStatusTab('open')}
              className={`text-left p-3.5 rounded-2xl border transition cursor-pointer ${
                quoteStatusTab === 'open'
                  ? 'border-blue-500 bg-blue-50 ring-1 ring-blue-500'
                  : 'border-blue-200/80 bg-blue-50/40 hover:bg-blue-50'
              }`}
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-blue-800 block">
                Em Aberto / Análise
              </span>
              <span className="text-xl font-black text-blue-700 mt-0.5 block">
                {quotesSummary.open}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setQuoteStatusTab('approved')}
              className={`text-left p-3.5 rounded-2xl border transition cursor-pointer ${
                quoteStatusTab === 'approved'
                  ? 'border-emerald-500 bg-emerald-50 ring-1 ring-emerald-500'
                  : 'border-emerald-200/80 bg-emerald-50/40 hover:bg-emerald-50'
              }`}
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 block">
                Aprovados
              </span>
              <span className="text-xl font-black text-emerald-700 mt-0.5 block">
                {quotesSummary.approved}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setQuoteStatusTab('completed')}
              className={`text-left p-3.5 rounded-2xl border transition cursor-pointer ${
                quoteStatusTab === 'completed'
                  ? 'border-purple-500 bg-purple-50 ring-1 ring-purple-500'
                  : 'border-purple-200/80 bg-purple-50/40 hover:bg-purple-50'
              }`}
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-purple-800 block">
                Concluídos
              </span>
              <span className="text-xl font-black text-purple-700 mt-0.5 block">
                {quotesSummary.completed}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setQuoteStatusTab('rejected')}
              className={`text-left p-3.5 rounded-2xl border transition cursor-pointer ${
                quoteStatusTab === 'rejected'
                  ? 'border-rose-500 bg-rose-50 ring-1 ring-rose-500'
                  : 'border-rose-200/80 bg-rose-50/40 hover:bg-rose-50'
              }`}
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-rose-800 block">
                Recusados
              </span>
              <span className="text-xl font-black text-rose-700 mt-0.5 block">
                {quotesSummary.rejected}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* NOTIFICAÇÕES RECENTES DO CLIENTE */}
      {notifications.length > 0 && (
        <div className="rounded-2xl border border-purple-200 bg-purple-50/50 p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-purple-900">
            <Bell className="w-4 h-4 text-purple-600" />
            Avisos e Atualizações Recentes
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {notifications.slice(0, 4).map((n) => (
              <div
                key={n.id}
                className="rounded-xl bg-white p-3 border border-purple-100 text-xs shadow-2xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-gray-900">{n.title}</strong>
                  <span className="text-[10px] text-gray-400">
                    {new Date(n.createdAt).toLocaleString('pt-BR', {
                      day: '2-digit',
                      month: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <p className="text-gray-600 mt-1 text-[11px] leading-relaxed">{n.message}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {actionFeedback && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-bold text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{actionFeedback}</span>
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
          {error}
        </div>
      )}

      {/* BARRA DE PESQUISA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              activeSection === 'orders'
                ? 'Buscar compra pelo número do pedido ou nome do produto...'
                : 'Buscar orçamento pelo número, observação ou item/serviço...'
            }
            className="w-full h-11 pl-10 pr-4 rounded-xl border border-gray-300 bg-white text-xs sm:text-sm text-gray-900 focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
          />
        </div>
        {activeSection === 'orders' ? (
          <p className="text-xs text-gray-500 font-medium">
            Exibindo <strong>{filteredOrders.length}</strong> de <strong>{orders.length}</strong>{' '}
            {orders.length === 1 ? 'compra realizada' : 'compras realizadas'}
          </p>
        ) : (
          <p className="text-xs text-gray-500 font-medium">
            Exibindo <strong>{filteredQuotes.length}</strong> de <strong>{quotes.length}</strong>{' '}
            {quotes.length === 1 ? 'orçamento registrado' : 'orçamentos registrados'}
          </p>
        )}
      </div>

      {/* ===================================================================== */}
      {/* SEÇÃO 1: LISTA DE COMPRAS REALIZADAS NO MARKETPLACE                  */}
      {/* ===================================================================== */}
      {activeSection === 'orders' && (
        <>
          {isLoading ? (
            <div className="rounded-3xl border border-gray-200 bg-white py-16 text-center text-xs text-gray-400">
              Carregando histórico das suas compras...
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="rounded-3xl border border-gray-200 bg-white py-16 text-center space-y-3">
              <ShoppingBag className="w-10 h-10 text-gray-300 mx-auto" />
              <p className="text-sm font-bold text-gray-700">
                {orders.length === 0
                  ? 'Você ainda não realizou nenhuma compra nesta loja'
                  : 'Nenhuma compra encontrada para o filtro selecionado'}
              </p>
              <div className="flex flex-wrap justify-center gap-2.5">
                <Link
                  to={`/marketplace${storeQuery}`}
                  className="inline-flex items-center gap-2 rounded-xl bg-purple-600 hover:bg-purple-700 px-5 py-2.5 text-xs font-bold text-white transition"
                >
                  Explorar Produtos da Loja
                </Link>
                {quotes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleSwitchSection('quotes')}
                    className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 px-5 py-2.5 text-xs font-bold text-indigo-700 transition cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    Ver Meus Orçamentos ({quotes.length})
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredOrders.map((order) => {
                const isPendingPayment =
                  order.paymentStatus === 'pending' && order.orderStatus !== 'cancelled'
                const isExpiredOrRejected =
                  ['expired', 'rejected'].includes(order.paymentStatus) &&
                  order.orderStatus !== 'cancelled'

                return (
                  <article
                    key={order.id}
                    className="rounded-3xl border border-gray-200 bg-white p-5 sm:p-6 shadow-xs hover:border-purple-300 transition space-y-4"
                  >
                    {/* Topo do Card da Compra */}
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-gray-100 pb-4">
                      <div className="flex flex-wrap items-center gap-3">
                        <div className="flex items-center gap-1.5 rounded-xl bg-purple-50 px-3 py-1.5 text-sm font-black font-mono text-purple-700 border border-purple-200/60">
                          <Hash className="w-4 h-4" />
                          {order.orderNumber}
                        </div>

                        <div className="flex items-center gap-1.5 text-xs text-gray-500">
                          <Calendar className="w-3.5 h-3.5 text-gray-400" />
                          <span>
                            {new Date(order.createdAt).toLocaleString('pt-BR', {
                              day: '2-digit',
                              month: '2-digit',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>

                        <span className="inline-flex items-center gap-1 rounded-lg bg-gray-100 px-2.5 py-1 text-xs font-bold text-gray-700">
                          <CreditCard className="w-3.5 h-3.5 text-gray-500" />
                          {PAYMENT_METHOD_LABELS[order.paymentMethod]}
                        </span>
                      </div>

                      {/* Badges de Status do Pagamento e Status do Pedido */}
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${getPaymentStatusBadgeClass(
                            order.paymentStatus,
                          )}`}
                        >
                          {order.paymentStatus === 'approved' && (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          {['pending', 'in_process'].includes(order.paymentStatus) && (
                            <Clock className="w-3.5 h-3.5" />
                          )}
                          {['rejected', 'expired', 'cancelled'].includes(order.paymentStatus) && (
                            <XCircle className="w-3.5 h-3.5" />
                          )}
                          Pagamento: {PAYMENT_STATUS_LABELS[order.paymentStatus]}
                        </span>

                        <span
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${getOrderStatusBadgeClass(
                            order.orderStatus,
                          )}`}
                        >
                          {order.orderStatus === 'in_separation' && (
                            <Package className="w-3.5 h-3.5" />
                          )}
                          {(order.orderStatus === 'shipped' ||
                            order.orderStatus === 'ready_for_pickup') && (
                            <Truck className="w-3.5 h-3.5" />
                          )}
                          {order.orderStatus === 'completed' && (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          Status: {ORDER_STATUS_LABELS[order.orderStatus]}
                        </span>
                      </div>
                    </div>

                    {/* Barra Visual de Progresso do Status da Compra */}
                    <OrderProgressStepper order={order} />

                    {/* Resumo dos Produtos Comprados e Valor Total */}
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-2 border-t border-gray-100">
                      <div className="flex-1 space-y-1.5">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block">
                          Produtos da Compra ({order.items.length})
                        </span>
                        <div className="flex flex-wrap gap-2">
                          {order.items.map((item, idx) => (
                            <div
                              key={item.id || idx}
                              className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-gray-50/70 px-3 py-1.5 text-xs"
                            >
                              {item.imagePath ? (
                                <img
                                  src={item.imagePath}
                                  alt={item.productName}
                                  className="h-6 w-6 rounded-md object-cover"
                                />
                              ) : (
                                <Package className="h-4 w-4 text-gray-400" />
                              )}
                              <span className="font-bold text-gray-800">{item.productName}</span>
                              <span className="text-gray-500">
                                × {item.quantity} {item.unit || 'UN'}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between md:justify-end gap-4 shrink-0">
                        <div className="text-left md:text-right">
                          <span className="text-[11px] text-gray-400 block font-medium">
                            Valor Total da Compra
                          </span>
                          <span className="text-lg font-black text-purple-700">
                            {formatCurrency(order.total)}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {isPendingPayment && (
                            <button
                              type="button"
                              onClick={() => setSelectedOrder(order)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition cursor-pointer"
                            >
                              {order.paymentMethod === 'pix' ? (
                                <>
                                  <QrCode className="w-3.5 h-3.5" />
                                  Pagar com Pix
                                </>
                              ) : (
                                <>
                                  <FileText className="w-3.5 h-3.5" />
                                  Ver Boleto
                                </>
                              )}
                            </button>
                          )}

                          {isExpiredOrRejected && (
                            <button
                              type="button"
                              disabled={isReissuing}
                              onClick={() => void handleReissuePayment(order)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition cursor-pointer"
                            >
                              <RefreshCw
                                className={`w-3.5 h-3.5 ${isReissuing ? 'animate-spin' : ''}`}
                              />
                              Gerar Nova Cobrança
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setSelectedOrder(order)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-purple-200 bg-purple-50 hover:bg-purple-100 px-4 py-2 text-xs font-bold text-purple-700 transition cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Ver Detalhes e Histórico
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </>
      )}

      {/* ===================================================================== */}
      {/* SEÇÃO 2: LISTA DE ORÇAMENTOS DO CLIENTE COM STATUS E APROVAÇÃO       */}
      {/* ===================================================================== */}
      {activeSection === 'quotes' && (
        <>
          {isLoading ? (
            <div className="rounded-3xl border border-gray-200 bg-white py-16 text-center text-xs text-gray-400">
              Carregando histórico dos seus orçamentos...
            </div>
          ) : filteredQuotes.length === 0 ? (
            <div className="rounded-3xl border border-gray-200 bg-white py-16 text-center space-y-3">
              <FileSpreadsheet className="w-10 h-10 text-gray-300 mx-auto" />
              <p className="text-sm font-bold text-gray-700">
                {quotes.length === 0
                  ? 'Você ainda não possui nenhum orçamento registrado nesta empresa'
                  : 'Nenhum orçamento encontrado para o filtro selecionado'}
              </p>
              <p className="text-xs text-gray-500 max-w-md mx-auto">
                Os orçamentos comerciais elaborados para o seu CPF/CNPJ aparecem automaticamente aqui com seus respectivos status.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredQuotes.map((quote) => {
                const canRespond = quote.status === 'sent' || quote.status === 'draft'
                const isResponding = isRespondingQuoteId === quote.id
                const isExpiredValidity =
                  quote.validUntil &&
                  new Date(quote.validUntil).getTime() < new Date().setHours(0, 0, 0, 0)

                return (
                  <article
                    key={quote.id}
                    className="rounded-3xl border border-gray-200 bg-white p-5 sm:p-6 shadow-xs hover:border-indigo-300 transition space-y-4"
                  >
                    {/* Topo do Card do Orçamento */}
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-gray-100 pb-4">
                      <div className="flex flex-wrap items-center gap-3">
                        <div className="flex items-center gap-1.5 rounded-xl bg-indigo-50 px-3 py-1.5 text-sm font-black font-mono text-indigo-700 border border-indigo-200/60">
                          <FileSpreadsheet className="w-4 h-4" />
                          Orçamento #{quote.quoteNumber}
                        </div>

                        <div className="flex items-center gap-1.5 text-xs text-gray-500">
                          <Calendar className="w-3.5 h-3.5 text-gray-400" />
                          <span>
                            Emitido em{' '}
                            {new Date(quote.createdAt).toLocaleDateString('pt-BR', {
                              day: '2-digit',
                              month: '2-digit',
                              year: 'numeric',
                            })}
                          </span>
                        </div>

                        {quote.validUntil && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold ${
                              isExpiredValidity && canRespond
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : 'bg-gray-100 text-gray-700'
                            }`}
                          >
                            <Clock className="w-3.5 h-3.5" />
                            Validade:{' '}
                            {new Date(quote.validUntil).toLocaleDateString('pt-BR', {
                              day: '2-digit',
                              month: '2-digit',
                              year: 'numeric',
                            })}
                          </span>
                        )}
                      </div>

                      {/* Badge de Status do Orçamento */}
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-bold border ${getQuoteStatusBadgeClass(
                            quote.status,
                          )}`}
                        >
                          {quote.status === 'approved' && <CheckCircle2 className="w-3.5 h-3.5" />}
                          {quote.status === 'completed' && <CheckCircle2 className="w-3.5 h-3.5" />}
                          {(quote.status === 'sent' || quote.status === 'draft') && (
                            <Clock className="w-3.5 h-3.5" />
                          )}
                          {quote.status === 'rejected' && <XCircle className="w-3.5 h-3.5" />}
                          Status: {getQuoteStatusLabel(quote)}
                        </span>
                      </div>
                    </div>

                    {/* Barra Visual de Progresso do Status do Orçamento */}
                    <QuoteProgressStepper quote={quote} />

                    {/* Resumo dos Itens/Serviços do Orçamento e Ações */}
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-2 border-t border-gray-100">
                      <div className="flex-1 space-y-1.5">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block">
                          Itens e Serviços do Orçamento ({quote.items.length})
                        </span>
                        <div className="flex flex-wrap gap-2">
                          {quote.items.map((item, idx) => (
                            <div
                              key={item.id || idx}
                              className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-gray-50/70 px-3 py-1.5 text-xs"
                            >
                              {item.itemType === 'service' ? (
                                <Wrench className="h-3.5 w-3.5 text-indigo-500" />
                              ) : (
                                <Package className="h-3.5 w-3.5 text-gray-400" />
                              )}
                              <span className="font-bold text-gray-800">{item.description}</span>
                              <span className="text-gray-500">
                                × {Number(item.quantity).toLocaleString('pt-BR')}{' '}
                                {item.unit || 'UN'}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between md:justify-end gap-4 shrink-0">
                        <div className="text-left md:text-right">
                          <span className="text-[11px] text-gray-400 block font-medium">
                            Valor Total do Orçamento
                          </span>
                          <span className="text-lg font-black text-indigo-700">
                            {formatCurrency(quote.total)}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {canRespond && (
                            <>
                              <button
                                type="button"
                                disabled={isResponding}
                                onClick={() => void handleRespondQuote(quote, 'approve')}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition cursor-pointer disabled:opacity-50"
                              >
                                <ThumbsUp className="w-3.5 h-3.5" />
                                Aprovar Orçamento
                              </button>
                              <button
                                type="button"
                                disabled={isResponding}
                                onClick={() => void handleRespondQuote(quote, 'reject')}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 px-3 py-2 text-xs font-bold text-rose-600 transition cursor-pointer disabled:opacity-50"
                              >
                                <ThumbsDown className="w-3.5 h-3.5" />
                                Recusar
                              </button>
                            </>
                          )}

                          <button
                            type="button"
                            onClick={() => handleDownloadQuotePdf(quote)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 px-3.5 py-2 text-xs font-bold text-gray-700 transition cursor-pointer"
                            title="Baixar PDF do Orçamento"
                          >
                            <Download className="w-3.5 h-3.5" />
                            PDF
                          </button>

                          <button
                            type="button"
                            onClick={() => setSelectedQuote(quote)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 px-4 py-2 text-xs font-bold text-indigo-700 transition cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Ver Detalhes
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </>
      )}

      {/* MODAL COMPLETO DE DETALHAMENTO DA COMPRA PARA O CLIENTE */}
      {selectedOrder && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="customer-order-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto bg-black/60 backdrop-blur-xs"
        >
          <div className="relative w-full max-w-3xl max-h-[90vh] flex flex-col rounded-3xl bg-white shadow-2xl overflow-hidden">
            {/* Header do Modal */}
            <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4 bg-gray-50">
              <div>
                <div className="flex items-center gap-2">
                  <h2
                    id="customer-order-modal-title"
                    className="text-lg font-black text-gray-900 font-mono"
                  >
                    Compra #{selectedOrder.orderNumber}
                  </h2>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${getOrderStatusBadgeClass(
                      selectedOrder.orderStatus,
                    )}`}
                  >
                    {ORDER_STATUS_LABELS[selectedOrder.orderStatus]}
                  </span>
                </div>
                <p className="text-xs text-gray-500 mt-0.5">
                  Realizada em {new Date(selectedOrder.createdAt).toLocaleString('pt-BR')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                aria-label="Fechar detalhes"
                className="h-8 w-8 rounded-full flex items-center justify-center text-gray-400 hover:bg-gray-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Progresso Visual */}
              <div className="rounded-2xl border border-gray-200 bg-white p-4">
                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block mb-2">
                  Progresso da Sua Compra
                </span>
                <OrderProgressStepper order={selectedOrder} />
              </div>

              {/* Informações do Pagamento (Pix, Boleto ou Confirmado) */}
              <div className="rounded-2xl border border-gray-200 bg-gray-50/70 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-xs text-gray-500 block">Forma e Status do Pagamento</span>
                    <div className="flex items-center gap-2 mt-1">
                      <span
                        className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold border ${getPaymentStatusBadgeClass(
                          selectedOrder.paymentStatus,
                        )}`}
                      >
                        {PAYMENT_STATUS_LABELS[selectedOrder.paymentStatus]}
                      </span>
                      <span className="text-xs font-bold text-gray-700">
                        • {PAYMENT_METHOD_LABELS[selectedOrder.paymentMethod]}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {selectedOrder.paymentStatus !== 'approved' &&
                      selectedOrder.orderStatus !== 'cancelled' && (
                        <>
                          <button
                            type="button"
                            disabled={isSyncingPayment}
                            onClick={() => void handleCheckPayment(selectedOrder)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-purple-300 bg-white px-3.5 py-2 text-xs font-bold text-purple-700 hover:bg-purple-50 cursor-pointer"
                          >
                            <RefreshCw
                              className={`w-3.5 h-3.5 ${isSyncingPayment ? 'animate-spin' : ''}`}
                            />
                            {isSyncingPayment ? 'Verificando...' : 'Verificar Pagamento'}
                          </button>

                          <button
                            type="button"
                            disabled={isCancellingOrder}
                            onClick={() => void handleCancelPendingOrder(selectedOrder)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Cancelar Pedido
                          </button>
                        </>
                      )}
                  </div>
                </div>

                {selectedOrder.paymentStatus === 'pending' && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-900 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      Estamos aguardando a confirmação do pagamento. Assim que ele for confirmado, seu pedido será encaminhado para a empresa.
                    </span>
                  </div>
                )}

                {/* QR Code Pix se ainda estiver pendente */}
                {selectedOrder.paymentStatus === 'pending' &&
                  selectedOrder.paymentMethod === 'pix' &&
                  selectedOrder.latestTransaction && (
                    <div className="rounded-xl border border-emerald-200 bg-white p-4 space-y-3 text-center">
                      {selectedOrder.latestTransaction.qrCodeBase64 && (
                        <img
                          src={`data:image/png;base64,${selectedOrder.latestTransaction.qrCodeBase64}`}
                          alt="QR Code Pix"
                          className="w-44 h-44 mx-auto object-contain border border-gray-200 rounded-xl p-2"
                        />
                      )}
                      {selectedOrder.latestTransaction.qrCode && (
                        <div className="flex gap-2">
                          <input
                            type="text"
                            readOnly
                            value={selectedOrder.latestTransaction.qrCode}
                            className="flex-1 rounded-xl border border-gray-300 px-3 py-2 text-xs font-mono"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard.writeText(
                                selectedOrder.latestTransaction?.qrCode || '',
                              )
                              setCopiedPix(true)
                              setTimeout(() => setCopiedPix(false), 2500)
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                          >
                            {copiedPix ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                            {copiedPix ? 'Copiado!' : 'Copiar Pix'}
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                {/* Boleto se ainda estiver pendente */}
                {selectedOrder.paymentStatus === 'pending' &&
                  selectedOrder.paymentMethod === 'boleto' &&
                  selectedOrder.latestTransaction && (
                    <div className="rounded-xl border border-purple-200 bg-white p-4 space-y-3">
                      {selectedOrder.latestTransaction.boletoBarcode && (
                        <div className="flex gap-2">
                          <input
                            type="text"
                            readOnly
                            value={selectedOrder.latestTransaction.boletoBarcode}
                            className="flex-1 rounded-xl border border-gray-300 px-3 py-2 text-xs font-mono"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard.writeText(
                                selectedOrder.latestTransaction?.boletoBarcode || '',
                              )
                              setCopiedBarcode(true)
                              setTimeout(() => setCopiedBarcode(false), 2500)
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                          >
                            {copiedBarcode ? (
                              <Check className="w-4 h-4" />
                            ) : (
                              <Copy className="w-4 h-4" />
                            )}
                            {copiedBarcode ? 'Copiado!' : 'Copiar Linha'}
                          </button>
                        </div>
                      )}
                      {(selectedOrder.latestTransaction.boletoUrl ||
                        selectedOrder.latestTransaction.ticketUrl) && (
                        <a
                          href={
                            selectedOrder.latestTransaction.boletoUrl ||
                            selectedOrder.latestTransaction.ticketUrl ||
                            '#'
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 rounded-xl bg-purple-600 px-4 py-2.5 text-xs font-bold text-white"
                        >
                          <FileText className="w-4 h-4" />
                          Abrir / Baixar Boleto Bancário
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  )}

                {/* Botão para solicitar nova cobrança caso tenha expirado */}
                {['expired', 'rejected'].includes(selectedOrder.paymentStatus) &&
                  selectedOrder.orderStatus !== 'cancelled' && (
                    <div className="pt-2">
                      <button
                        type="button"
                        disabled={isReissuing}
                        onClick={() => void handleReissuePayment(selectedOrder)}
                        className="inline-flex items-center gap-2 rounded-xl bg-purple-600 px-4 py-2.5 text-xs font-bold text-white cursor-pointer"
                      >
                        <QrCode className="w-4 h-4" />
                        {isReissuing
                          ? 'Gerando nova cobrança...'
                          : 'Gerar Nova Cobrança para este Pedido'}
                      </button>
                    </div>
                  )}
              </div>

              {/* Endereço Informado na Compra */}
              {selectedOrder.customerAddress && (
                <div className="rounded-2xl border border-gray-200 bg-white p-4 text-xs space-y-1">
                  <span className="font-bold uppercase tracking-wider text-gray-400 flex items-center gap-1 text-[11px]">
                    <MapPin className="w-3.5 h-3.5 text-purple-600" />
                    Endereço Informado na Compra
                  </span>
                  <p className="font-medium text-gray-800">{selectedOrder.customerAddress}</p>
                </div>
              )}

              {/* Tabela de Produtos Comprados */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
                  Produtos Adquiridos ({selectedOrder.items.length})
                </h3>
                <div className="rounded-2xl border border-gray-200 overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-gray-50 border-b border-gray-200 text-gray-500">
                      <tr>
                        <th className="py-2.5 px-3">Produto</th>
                        <th className="py-2.5 px-3 text-center">Qtd</th>
                        <th className="py-2.5 px-3 text-right">Unitário</th>
                        <th className="py-2.5 px-3 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {selectedOrder.items.map((item, idx) => (
                        <tr key={item.id || idx}>
                          <td className="py-2.5 px-3 font-bold text-gray-900">
                            {item.productName}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            {item.quantity} {item.unit || 'UN'}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {formatCurrency(Number(item.unitPrice))}
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold">
                            {formatCurrency(Number(item.total))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-purple-50/50 border-t border-gray-200 font-bold">
                      {selectedOrder.discount > 0 && (
                        <tr>
                          <td colSpan={3} className="py-2 px-3 text-right text-emerald-700">
                            Descontos:
                          </td>
                          <td className="py-2 px-3 text-right text-emerald-700">
                            - {formatCurrency(selectedOrder.discount)}
                          </td>
                        </tr>
                      )}
                      <tr>
                        <td colSpan={3} className="py-3 px-3 text-right">
                          Valor Total da Compra:
                        </td>
                        <td className="py-3 px-3 text-right text-purple-700 font-black">
                          {formatCurrency(selectedOrder.total)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              {/* Linha do Tempo de Atualizações do Pedido */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-3">
                  Linha do Tempo de Atualizações
                </h3>
                <ol className="relative border-l-2 border-purple-200 ml-3 space-y-3">
                  {selectedOrder.history.map((h) => (
                    <li key={h.id} className="ml-4">
                      <span className="absolute -left-1.5 flex h-3 w-3 rounded-full bg-purple-600" />
                      <div className="flex items-center justify-between text-xs">
                        <strong className="text-gray-900">{h.title}</strong>
                        <span className="text-[11px] text-gray-400">
                          {new Date(h.createdAt).toLocaleString('pt-BR')}
                        </span>
                      </div>
                      {h.description && (
                        <p className="text-xs text-gray-600 mt-0.5">{h.description}</p>
                      )}
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL COMPLETO DE DETALHAMENTO DO ORÇAMENTO PARA O CLIENTE */}
      {selectedQuote && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="customer-quote-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto bg-black/60 backdrop-blur-xs"
        >
          <div className="relative w-full max-w-3xl max-h-[90vh] flex flex-col rounded-3xl bg-white shadow-2xl overflow-hidden">
            {/* Header do Modal do Orçamento */}
            <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4 bg-gray-50">
              <div>
                <div className="flex items-center gap-2">
                  <h2
                    id="customer-quote-modal-title"
                    className="text-lg font-black text-gray-900 font-mono"
                  >
                    Orçamento #{selectedQuote.quoteNumber}
                  </h2>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${getQuoteStatusBadgeClass(
                      selectedQuote.status,
                    )}`}
                  >
                    {getQuoteStatusLabel(selectedQuote)}
                  </span>
                </div>
                <p className="text-xs text-gray-500 mt-0.5">
                  Emitido em {new Date(selectedQuote.createdAt).toLocaleString('pt-BR')}
                  {selectedQuote.validUntil &&
                    ` • Validade: ${new Date(selectedQuote.validUntil).toLocaleDateString('pt-BR')}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedQuote(null)}
                aria-label="Fechar detalhes do orçamento"
                className="h-8 w-8 rounded-full flex items-center justify-center text-gray-400 hover:bg-gray-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Progresso Visual do Orçamento */}
              <div className="rounded-2xl border border-gray-200 bg-white p-4">
                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block mb-2">
                  Status e Progresso do Orçamento
                </span>
                <QuoteProgressStepper quote={selectedQuote} />
              </div>

              {/* Ações do Orçamento (Aprovar / Recusar / PDF) */}
              <div className="rounded-2xl border border-indigo-100 bg-indigo-50/50 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-gray-700">
                  <strong className="font-bold text-gray-900 block">
                    Proposta Comercial #{selectedQuote.quoteNumber}
                  </strong>
                  <span>
                    {selectedQuote.status === 'approved'
                      ? `Orçamento aprovado${
                          selectedQuote.approvedAt
                            ? ` em ${new Date(selectedQuote.approvedAt).toLocaleString('pt-BR')}`
                            : ''
                        }.`
                      : selectedQuote.status === 'completed'
                        ? 'Este orçamento já foi concluído/faturado pela empresa.'
                        : selectedQuote.status === 'rejected'
                          ? 'Este orçamento encontra-se recusado.'
                          : 'Você pode aprovar esta proposta online ou baixar o PDF detalhado.'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(selectedQuote.status === 'sent' || selectedQuote.status === 'draft') && (
                    <>
                      <button
                        type="button"
                        disabled={isRespondingQuoteId === selectedQuote.id}
                        onClick={() => void handleRespondQuote(selectedQuote, 'approve')}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition cursor-pointer"
                      >
                        <ThumbsUp className="w-3.5 h-3.5" />
                        Aprovar Orçamento
                      </button>

                      <button
                        type="button"
                        disabled={isRespondingQuoteId === selectedQuote.id}
                        onClick={() => void handleRespondQuote(selectedQuote, 'reject')}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-600 transition cursor-pointer"
                      >
                        <ThumbsDown className="w-3.5 h-3.5" />
                        Recusar
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => handleDownloadQuotePdf(selectedQuote)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 px-4 py-2 text-xs font-bold text-gray-700 transition cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Baixar PDF
                  </button>
                </div>
              </div>

              {/* Tabela de Itens e Serviços do Orçamento */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
                  Itens e Serviços Orçados ({selectedQuote.items.length})
                </h3>
                <div className="rounded-2xl border border-gray-200 overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-gray-50 border-b border-gray-200 text-gray-500">
                      <tr>
                        <th className="py-2.5 px-3">Descrição</th>
                        <th className="py-2.5 px-3 text-center">Tipo</th>
                        <th className="py-2.5 px-3 text-center">Qtd</th>
                        <th className="py-2.5 px-3 text-right">Unitário</th>
                        <th className="py-2.5 px-3 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {selectedQuote.items.map((item, idx) => (
                        <tr key={item.id || idx}>
                          <td className="py-2.5 px-3 font-bold text-gray-900">
                            {item.description}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <span
                              className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-bold ${
                                item.itemType === 'service'
                                  ? 'bg-indigo-50 text-indigo-700'
                                  : 'bg-gray-100 text-gray-700'
                              }`}
                            >
                              {item.itemType === 'service' ? 'Serviço' : 'Produto'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            {Number(item.quantity).toLocaleString('pt-BR')} {item.unit || 'UN'}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {formatCurrency(Number(item.unitPrice))}
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold">
                            {formatCurrency(Number(item.total))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-indigo-50/50 border-t border-gray-200 font-bold">
                      <tr>
                        <td colSpan={4} className="py-2 px-3 text-right text-gray-600">
                          Subtotal:
                        </td>
                        <td className="py-2 px-3 text-right text-gray-800">
                          {formatCurrency(Number(selectedQuote.subtotal))}
                        </td>
                      </tr>
                      {Number(selectedQuote.discount) > 0 && (
                        <tr>
                          <td colSpan={4} className="py-2 px-3 text-right text-emerald-700">
                            Desconto:
                          </td>
                          <td className="py-2 px-3 text-right text-emerald-700">
                            - {formatCurrency(Number(selectedQuote.discount))}
                          </td>
                        </tr>
                      )}
                      <tr>
                        <td colSpan={4} className="py-3 px-3 text-right">
                          Valor Total do Orçamento:
                        </td>
                        <td className="py-3 px-3 text-right text-indigo-700 font-black">
                          {formatCurrency(Number(selectedQuote.total))}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              {/* Observações do Orçamento */}
              {selectedQuote.notes && (
                <div className="rounded-2xl border border-gray-200 bg-gray-50 p-4 text-xs space-y-1">
                  <span className="font-bold uppercase tracking-wider text-gray-400 block text-[11px]">
                    Observações e Condições Comerciais
                  </span>
                  <p className="text-gray-700 whitespace-pre-line leading-relaxed">
                    {selectedQuote.notes}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export function MarketplaceCustomerOrdersPage() {
  const [searchParams] = useSearchParams()
  const { currentOrganization } = useOrganization()
  const orgParam = searchParams.get('org')
  const slugParam = searchParams.get('slug')

  const [storeInfo, setStoreInfo] = useState<StoreInfo | null>(null)

  useEffect(() => {
    let active = true
    const targetOrgId = orgParam || currentOrganization?.id || null

    void marketplaceService.getStoreInfo(targetOrgId, slugParam).then((res) => {
      if (active && res.success) {
        setStoreInfo(res.data)
      }
    })

    return () => {
      active = false
    }
  }, [orgParam, slugParam, currentOrganization?.id])

  return (
    <MarketplaceCartProvider orgId={storeInfo?.id ?? orgParam ?? currentOrganization?.id ?? null}>
      <div className="min-h-screen bg-gray-50 flex flex-col text-gray-900">
        <MarketplaceHeader storeInfo={storeInfo} hideSearch />
        <main className="flex-1">
          <CustomerOrdersContent storeInfo={storeInfo} />
        </main>
      </div>
    </MarketplaceCartProvider>
  )
}
