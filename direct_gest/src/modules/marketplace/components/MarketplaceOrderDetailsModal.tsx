import { useState } from 'react'
import {
  X,
  User,
  Package,
  CreditCard,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Truck,
  XCircle,
  RefreshCw,
  ShieldAlert,
  FileText,
  MapPin,
  Phone,
  Mail,
  Hash,
  ArrowRight,
  ExternalLink,
} from 'lucide-react'
import { formatCurrency } from '@shared/utils/monetary'
import { formatPhoneNumber } from '@shared/utils/phone'
import { formatCustomerDocument } from '@modules/customers/utils/customer-document'
import {
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  getAllowedNextOrderStatuses,
  type MarketplaceOrder,
  type MarketplaceOrderStatus,
  type MarketplacePaymentStatus,
} from '../types/marketplace'
import { marketplaceOrdersService } from '../services/marketplace-orders.service'
import { marketplaceService } from '../services/marketplace.service'

interface MarketplaceOrderDetailsModalProps {
  order: MarketplaceOrder | null
  organizationId: string
  actorName: string
  canManageOrders: boolean
  canCancelOrders: boolean
  onClose: () => void
  onOrderUpdated: () => void
}

export function getPaymentStatusBadgeClass(status: MarketplacePaymentStatus): string {
  switch (status) {
    case 'approved':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800'
    case 'pending':
    case 'in_process':
      return 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800'
    case 'rejected':
    case 'expired':
    case 'cancelled':
      return 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800'
    case 'refunded':
    case 'in_dispute':
      return 'bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-950/70 dark:text-purple-300 dark:border-purple-800'
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200'
  }
}

export function getOrderStatusBadgeClass(status: MarketplaceOrderStatus): string {
  switch (status) {
    case 'awaiting_payment':
      return 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/70 dark:text-amber-300'
    case 'payment_confirmed':
      return 'bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-950/70 dark:text-teal-300'
    case 'in_separation':
      return 'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/70 dark:text-blue-300'
    case 'ready_for_pickup':
      return 'bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-indigo-950/70 dark:text-indigo-300'
    case 'shipped':
      return 'bg-violet-100 text-violet-800 border-violet-200 dark:bg-violet-950/70 dark:text-violet-300'
    case 'completed':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300'
    case 'cancelled':
      return 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/70 dark:text-rose-300'
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200'
  }
}

export function MarketplaceOrderDetailsModal({
  order,
  organizationId,
  actorName,
  canManageOrders,
  canCancelOrders,
  onClose,
  onOrderUpdated,
}: MarketplaceOrderDetailsModalProps) {
  const [statusNotes, setStatusNotes] = useState('')
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false)
  const [isCheckingPayment, setIsCheckingPayment] = useState(false)
  const [showCancelConfirm, setShowCancelConfirm] = useState(false)
  const [cancelReason, setCancelReason] = useState('')
  const [isCancelling, setIsCancelling] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  )

  if (!order) return null

  const allowedTransitions = getAllowedNextOrderStatuses(order.orderStatus, order.paymentStatus)
  const cleanDoc = (order.customerDocument || '').replace(/[.\-/ ]/g, '')
  const docType = cleanDoc.length > 11 ? 'company' : 'individual'

  const handleTransitionStatus = async (nextStatus: MarketplaceOrderStatus) => {
    setFeedback(null)
    setIsUpdatingStatus(true)

    const res = await marketplaceOrdersService.updateOrderStatus({
      organizationId,
      orderId: order.id,
      newStatus: nextStatus,
      notes: statusNotes.trim() || undefined,
      actorName,
    })

    setIsUpdatingStatus(false)

    if (res.success) {
      setStatusNotes('')
      setFeedback({
        type: 'success',
        message: `Status do pedido atualizado para "${ORDER_STATUS_LABELS[nextStatus]}" com sucesso!`,
      })
      onOrderUpdated()
    } else {
      setFeedback({
        type: 'error',
        message: res.error,
      })
    }
  }

  const handleSyncMercadoPagoStatus = async () => {
    setFeedback(null)
    setIsCheckingPayment(true)

    const res = await marketplaceService.checkOrderPaymentStatus({
      organizationId,
      orderId: order.id,
      mpPaymentId: order.latestTransaction?.mpPaymentId,
    })

    setIsCheckingPayment(false)

    if (res.success) {
      setFeedback({
        type: 'success',
        message: res.data.isApproved
          ? 'Pagamento confirmado no Mercado Pago! Pedido e estoque atualizados.'
          : `Situação consultada no Mercado Pago: ${res.data.status}.`,
      })
      onOrderUpdated()
    } else {
      setFeedback({
        type: 'error',
        message: res.error,
      })
    }
  }

  const handleConfirmCancelOrRefund = async () => {
    if (!cancelReason.trim()) {
      setFeedback({
        type: 'error',
        message: 'Informe a justificativa obrigatória para o cancelamento/estorno.',
      })
      return
    }

    setFeedback(null)
    setIsCancelling(true)

    const res = await marketplaceOrdersService.cancelOrRefundOrder({
      organizationId,
      orderId: order.id,
      reason: cancelReason.trim(),
      actorName,
    })

    setIsCancelling(false)

    if (res.success) {
      setShowCancelConfirm(false)
      setCancelReason('')
      setFeedback({
        type: 'success',
        message: res.data.refundProcessed
          ? 'Pedido cancelado, pagamento estornado no Mercado Pago e produtos devolvidos ao estoque!'
          : 'Pedido cancelado com sucesso!',
      })
      onOrderUpdated()
    } else {
      setFeedback({
        type: 'error',
        message: res.error,
      })
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-detail-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto bg-black/60 backdrop-blur-xs"
    >
      <div className="relative w-full max-w-5xl max-h-[92vh] flex flex-col rounded-3xl bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden animate-in fade-in zoom-in-95">
        {/* CABEÇALHO DO MODAL */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 px-6 py-4 bg-slate-50/80 dark:bg-slate-800/50">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-2xl bg-purple-100 dark:bg-purple-950/70 text-purple-700 dark:text-purple-300 flex items-center justify-center font-bold">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="order-detail-title"
                  className="text-lg font-black text-slate-900 dark:text-white font-mono"
                >
                  Pedido #{order.orderNumber}
                </h2>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${getOrderStatusBadgeClass(
                    order.orderStatus,
                  )}`}
                >
                  {ORDER_STATUS_LABELS[order.orderStatus]}
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${getPaymentStatusBadgeClass(
                    order.paymentStatus,
                  )}`}
                >
                  Pgto: {PAYMENT_STATUS_LABELS[order.paymentStatus]}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Realizado em{' '}
                {new Date(order.createdAt).toLocaleString('pt-BR', {
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar detalhes do pedido"
            className="h-9 w-9 rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800 hover:text-slate-700 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* CORPO COM SCROLL */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Feedback de ação */}
          {feedback && (
            <div
              role="alert"
              className={`p-4 rounded-2xl border text-xs font-semibold flex items-center justify-between gap-3 ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200'
                  : 'bg-rose-50 border-rose-200 text-rose-900 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-200'
              }`}
            >
              <div className="flex items-center gap-2">
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                )}
                <span>{feedback.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                ✕
              </button>
            </div>
          )}

          {/* PAINEL DE AÇÕES OPERACIONAIS (Requisito 5.2 e 5.3) */}
          {canManageOrders && order.orderStatus !== 'cancelled' && (
            <div className="rounded-2xl border border-purple-200 dark:border-purple-900/60 bg-purple-50/50 dark:bg-purple-950/20 p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Truck className="w-4 h-4 text-purple-600" />
                    Controle Operacional do Pedido
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {order.paymentStatus !== 'approved'
                      ? 'Aguardando confirmação do pagamento pelo Mercado Pago. O pedido só poderá entrar em separação após pagamento aprovado.'
                      : allowedTransitions.length > 0
                        ? 'Selecione a próxima etapa operacional do pedido abaixo:'
                        : 'Este pedido já foi concluído.'}
                  </p>
                </div>

                {order.latestTransaction?.mpPaymentId && (
                  <button
                    type="button"
                    disabled={isCheckingPayment}
                    onClick={() => void handleSyncMercadoPagoStatus()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-800 text-xs font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 transition cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isCheckingPayment ? 'animate-spin' : ''}`} />
                    {isCheckingPayment ? 'Consultando API...' : 'Sincronizar Pagamento no Mercado Pago'}
                  </button>
                )}
              </div>

              {allowedTransitions.length > 0 && (
                <div className="space-y-3 pt-2 border-t border-purple-200/60 dark:border-purple-900/40">
                  <div>
                    <label
                      htmlFor="admin-status-notes"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Observação / Código de Rastreio ou Instruções para o Cliente (opcional):
                    </label>
                    <input
                      id="admin-status-notes"
                      type="text"
                      value={statusNotes}
                      onChange={(e) => setStatusNotes(e.target.value)}
                      placeholder="Ex: Separado no balcão 2 / Código de rastreio Correios..."
                      className="w-full h-10 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {allowedTransitions.map((nextStatus) => (
                      <button
                        key={nextStatus}
                        type="button"
                        disabled={isUpdatingStatus}
                        onClick={() => void handleTransitionStatus(nextStatus)}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-xs transition cursor-pointer disabled:opacity-50"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                        Avançar para: {ORDER_STATUS_LABELS[nextStatus]}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* SEÇÃO 1: DADOS DO CLIENTE (Requisito 2.3) */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-2xs">
              <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                <User className="w-4 h-4 text-blue-600" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                  Dados do Cliente
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="sm:col-span-2">
                  <span className="text-slate-400 block">Nome Completo / Razão Social</span>
                  <strong className="text-slate-900 dark:text-white text-sm font-bold">
                    {order.customerName}
                  </strong>
                </div>

                <div>
                  <span className="text-slate-400 block">CPF / CNPJ</span>
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                    {order.customerDocument
                      ? formatCustomerDocument(order.customerDocument, docType)
                      : 'Não informado'}
                  </span>
                </div>

                <div>
                  <span className="text-slate-400 block">Telefone / WhatsApp</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                    <Phone className="w-3 h-3 text-slate-400" />
                    {order.customerPhone ? formatPhoneNumber(order.customerPhone) : 'Não informado'}
                  </span>
                </div>

                <div className="sm:col-span-2">
                  <span className="text-slate-400 block">E-mail</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                    <Mail className="w-3 h-3 text-slate-400" />
                    {order.customerEmail || 'Não informado'}
                  </span>
                </div>

                <div className="sm:col-span-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-slate-400 flex items-center gap-1 mb-0.5">
                    <MapPin className="w-3 h-3" /> Endereço Informado
                  </span>
                  <p className="font-medium text-slate-800 dark:text-slate-200 leading-relaxed">
                    {order.customerAddress ||
                      [
                        order.customerStreet,
                        order.customerAddressNumber ? `nº ${order.customerAddressNumber}` : '',
                        order.customerComplement,
                        order.customerNeighborhood,
                        order.customerCity && order.customerState
                          ? `${order.customerCity}/${order.customerState}`
                          : order.customerCity,
                      ]
                        .filter(Boolean)
                        .join(', ') ||
                      'Endereço não informado'}
                  </p>
                  {order.customerPostalCode && (
                    <span className="text-[11px] text-slate-500 font-mono">
                      CEP: {order.customerPostalCode}
                    </span>
                  )}
                </div>

                {(order.notes || order.customerNotes) && (
                  <div className="sm:col-span-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <span className="text-slate-400 block">Informações Complementares / Observações</span>
                    <p className="text-slate-700 dark:text-slate-300 mt-0.5">
                      {order.notes || order.customerNotes}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* SEÇÃO 3: INFORMAÇÕES FINANCEIRAS (Requisito 2.3) */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-2xs">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-emerald-600" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                    Informações Financeiras
                  </h3>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${getPaymentStatusBadgeClass(
                    order.paymentStatus,
                  )}`}
                >
                  {PAYMENT_STATUS_LABELS[order.paymentStatus]}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-slate-400 block">Forma de Pagamento</span>
                  <strong className="text-slate-900 dark:text-white font-bold">
                    {PAYMENT_METHOD_LABELS[order.paymentMethod]}
                  </strong>
                </div>

                <div>
                  <span className="text-slate-400 block">ID Transação Mercado Pago</span>
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                    <Hash className="w-3 h-3 text-slate-400" />
                    {order.latestTransaction?.mpPaymentId
                      ? order.latestTransaction.mpPaymentId
                      : 'Aguardando geração'}
                  </span>
                </div>

                <div>
                  <span className="text-slate-400 block">Data da Solicitação</span>
                  <span className="text-slate-800 dark:text-slate-200">
                    {order.latestTransaction?.requestedAt
                      ? new Date(order.latestTransaction.requestedAt).toLocaleString('pt-BR')
                      : new Date(order.createdAt).toLocaleString('pt-BR')}
                  </span>
                </div>

                <div>
                  <span className="text-slate-400 block">Data da Confirmação</span>
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    {order.paidAt || order.latestTransaction?.confirmedAt
                      ? new Date(
                          (order.paidAt || order.latestTransaction?.confirmedAt)!,
                        ).toLocaleString('pt-BR')
                      : 'Pendente'}
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Valor dos Produtos (Subtotal):</span>
                  <span className="font-semibold">{formatCurrency(order.subtotal)}</span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Descontos Aplicados:</span>
                  <span className="font-semibold text-emerald-600">
                    - {formatCurrency(order.discount)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Frete:</span>
                  <span className="font-semibold">
                    {order.shippingAmount > 0 ? formatCurrency(order.shippingAmount) : 'Grátis / Retirada'}
                  </span>
                </div>
                <div className="flex justify-between text-sm font-black text-slate-900 dark:text-white pt-2 border-t border-slate-200 dark:border-slate-800">
                  <span>Valor Total do Pedido:</span>
                  <span className="text-purple-700 dark:text-purple-400 text-base">
                    {formatCurrency(order.total)}
                  </span>
                </div>
              </div>

              {order.latestTransaction?.boletoUrl && order.paymentMethod === 'boleto' && (
                <div className="pt-2">
                  <a
                    href={order.latestTransaction.boletoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-purple-600 hover:underline"
                  >
                    Visualizar Boleto Gerado <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}

              <div className="pt-2 flex items-center justify-between text-[11px] text-slate-500 border-t border-slate-100 dark:border-slate-800">
                <span>Situação do Estoque:</span>
                <span className="font-bold">
                  {order.stockRestored
                    ? 'Estoque Devolvido (Cancelamento/Estorno)'
                    : order.stockDeducted
                      ? 'Baixa Definitiva Realizada no Estoque'
                      : order.stockReserved
                        ? 'Reserva Temporária Ativa'
                        : 'Sem Reserva Ativa'}
                </span>
              </div>
            </div>
          </div>

          {/* SEÇÃO 2: PRODUTOS ADQUIRIDOS (Requisito 2.3) */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-2xs">
            <div className="flex items-center justify-between px-5 py-3.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Package className="w-4 h-4 text-purple-600" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                  Produtos Adquiridos ({order.items.length})
                </h3>
              </div>
              <span className="text-xs text-slate-500">
                Retrato comercial gravado no momento da compra
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/50 dark:bg-slate-800/40 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-3 px-4">Código</th>
                    <th className="py-3 px-4">Produto / Descrição</th>
                    <th className="py-3 px-4 text-center">Quantidade</th>
                    <th className="py-3 px-4 text-right">Valor Unitário</th>
                    <th className="py-3 px-4 text-right">Desconto</th>
                    <th className="py-3 px-4 text-right">Subtotal</th>
                    <th className="py-3 px-4 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {order.items.map((item, idx) => (
                    <tr key={item.id || `${item.inventoryItemId}-${idx}`}>
                      <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-400">
                        #{item.productCode || '—'}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900 dark:text-white">
                          {item.productName}
                        </div>
                        {item.productDescription && (
                          <div className="text-[11px] text-slate-500 line-clamp-1">
                            {item.productDescription}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center font-semibold text-slate-800 dark:text-slate-200">
                        {item.quantity} {item.unit || 'UN'}
                      </td>
                      <td className="py-3 px-4 text-right text-slate-700 dark:text-slate-300">
                        {formatCurrency(Number(item.unitPrice || 0))}
                      </td>
                      <td className="py-3 px-4 text-right text-emerald-600">
                        {Number(item.discount || 0) > 0
                          ? `- ${formatCurrency(Number(item.discount))}`
                          : 'R$ 0,00'}
                      </td>
                      <td className="py-3 px-4 text-right text-slate-700 dark:text-slate-300">
                        {formatCurrency(Number(item.subtotal || item.total || 0))}
                      </td>
                      <td className="py-3 px-4 text-right font-black text-slate-900 dark:text-white">
                        {formatCurrency(Number(item.total || 0))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* SEÇÃO 4: HISTÓRICO / LINHA DO TEMPO DO PEDIDO (Requisito 2.3) */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-2xs">
            <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <Clock className="w-4 h-4 text-indigo-600" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                Histórico e Linha do Tempo do Pedido
              </h3>
            </div>

            {order.history.length === 0 ? (
              <p className="text-xs text-slate-400">Nenhum evento registrado ainda.</p>
            ) : (
              <ol className="relative border-l-2 border-purple-200 dark:border-purple-900 ml-3 space-y-4">
                {order.history.map((event) => (
                  <li key={event.id} className="ml-5">
                    <span className="absolute -left-2 flex h-4 w-4 items-center justify-center rounded-full bg-purple-600 ring-4 ring-white dark:ring-slate-900" />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                        {event.title}
                      </h4>
                      <time className="text-[11px] font-mono text-slate-500">
                        {new Date(event.createdAt).toLocaleString('pt-BR')}
                      </time>
                    </div>
                    {event.description && (
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                        {event.description}
                      </p>
                    )}
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      Responsável: <strong>{event.actorName || event.actorType}</strong>
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </div>

          {/* SEÇÃO 5: CANCELAMENTO E ESTORNO (Requisito 5.3) */}
          {canCancelOrders && order.orderStatus !== 'cancelled' && (
            <div className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/20 p-5">
              {!showCancelConfirm ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h4 className="text-xs font-bold text-rose-900 dark:text-rose-200 flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4 text-rose-600" />
                      {order.paymentStatus === 'approved'
                        ? 'Cancelamento com Estorno Automático no Mercado Pago'
                        : 'Cancelamento do Pedido'}
                    </h4>
                    <p className="text-[11px] text-rose-700 dark:text-rose-300 mt-0.5">
                      {order.paymentStatus === 'approved'
                        ? 'Como o pagamento já foi aprovado, cancelar este pedido solicitará o reembolso (estorno) na API do Mercado Pago e devolverá os itens ao estoque.'
                        : 'Cancela a solicitação de compra e libera imediatamente a reserva temporária dos produtos no estoque.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCancelConfirm(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-300 bg-white hover:bg-rose-600 hover:text-white text-rose-700 text-xs font-bold transition cursor-pointer shrink-0"
                  >
                    <XCircle className="w-4 h-4" />
                    {order.paymentStatus === 'approved'
                      ? 'Cancelar e Estornar Pagamento'
                      : 'Cancelar Pedido'}
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-rose-900 dark:text-rose-200">
                      Confirme o motivo do cancelamento{order.paymentStatus === 'approved' ? ' e estorno' : ''}:
                    </h4>
                    <button
                      type="button"
                      onClick={() => setShowCancelConfirm(false)}
                      className="text-xs text-slate-500 hover:text-slate-800"
                    >
                      Voltar
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="Informe a justificativa do cancelamento para registro na auditoria e notificação ao cliente..."
                    className="w-full rounded-xl border border-rose-300 bg-white dark:bg-slate-900 p-3 text-xs text-slate-900 dark:text-white"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowCancelConfirm(false)}
                      disabled={isCancelling}
                      className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700"
                    >
                      Desistir
                    </button>
                    <button
                      type="button"
                      disabled={isCancelling || !cancelReason.trim()}
                      onClick={() => void handleConfirmCancelOrRefund()}
                      className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
                    >
                      <XCircle className="w-4 h-4" />
                      {isCancelling
                        ? 'Processando...'
                        : order.paymentStatus === 'approved'
                          ? 'Confirmar Cancelamento e Estorno'
                          : 'Confirmar Cancelamento'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
