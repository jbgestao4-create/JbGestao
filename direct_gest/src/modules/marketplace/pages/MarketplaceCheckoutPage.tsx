import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ShoppingBag,
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  QrCode,
  FileText,
  Copy,
  Check,
  RefreshCw,
  Clock,
  ShieldCheck,
  User,
  MapPin,
  Loader2,
  ExternalLink,
  PackageCheck,
} from 'lucide-react'
import { useOrganization } from '@modules/organizations/context/OrganizationContext'
import { formatCurrency } from '@shared/utils/monetary'
import { formatPhoneNumber } from '@shared/utils/phone'
import {
  formatCustomerDocument,
  validateCustomerDocument,
  sanitizeCustomerDocument,
} from '@modules/customers/utils/customer-document'
import {
  formatPostalCode,
  lookupPostalAddress,
  parseFormattedAddress,
} from '@modules/customers/utils/postal-code'
import { MarketplaceCartProvider, useMarketplaceCart } from '../context/MarketplaceCartContext'
import { MarketplaceHeader } from '../components/MarketplaceHeader'
import { MarketplaceCustomerAuthModal } from '../components/MarketplaceCustomerAuthModal'
import { marketplaceService } from '../services/marketplace.service'
import {
  PAYMENT_STATUS_LABELS,
  ORDER_STATUS_LABELS,
  type MarketplacePaymentMethod,
  type MarketplacePaymentTransaction,
  type MarketplaceOrderCreated,
  type StoreInfo,
} from '../types/marketplace'

function CheckoutContent({
  storeInfo,
  isLoadingStore,
}: {
  storeInfo: StoreInfo | null
  isLoadingStore: boolean
}) {
  const {
    cart,
    subtotal,
    discountTotal,
    total,
    clearCart,
    authenticatedCustomer,
    setAuthenticatedCustomer,
  } = useMarketplaceCart()

  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false)

  const [buyerName, setBuyerName] = useState('')
  const [buyerDocument, setBuyerDocument] = useState('')
  const [buyerEmail, setBuyerEmail] = useState('')
  const [buyerPhone, setBuyerPhone] = useState('')
  const [buyerPostalCode, setBuyerPostalCode] = useState('')
  const [buyerStreet, setBuyerStreet] = useState('')
  const [buyerNumber, setBuyerNumber] = useState('')
  const [buyerComplement, setBuyerComplement] = useState('')
  const [buyerNeighborhood, setBuyerNeighborhood] = useState('')
  const [buyerCity, setBuyerCity] = useState('')
  const [buyerState, setBuyerState] = useState('')
  const [orderNotes, setOrderNotes] = useState('')
  const [isLookingUpCep, setIsLookingUpCep] = useState(false)

  const [paymentMethod, setPaymentMethod] = useState<MarketplacePaymentMethod>('pix')

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [checkoutError, setCheckoutError] = useState<string | null>(null)
  const [createdOrder, setCreatedOrder] = useState<MarketplaceOrderCreated | null>(null)
  const [paymentTx, setPaymentTx] = useState<MarketplacePaymentTransaction | null>(null)
  const [livePaymentStatus, setLivePaymentStatus] = useState<string>('pending')
  const [liveOrderStatus, setLiveOrderStatus] = useState<string>('awaiting_payment')
  const [isCheckingStatus, setIsCheckingStatus] = useState(false)
  const [copiedPix, setCopiedPix] = useState(false)
  const [copiedBarcode, setCopiedBarcode] = useState(false)
  const [isReissuingPayment, setIsReissuingPayment] = useState(false)

  const storeQuery = storeInfo?.id ? `?org=${storeInfo.id}` : ''
  const primaryColor = storeInfo?.customization?.primaryColor || '#7c3aed'
  const displayStoreName =
    storeInfo?.customization?.storeDisplayName || storeInfo?.name || 'a empresa'

  useEffect(() => {
    if (!authenticatedCustomer) return
    const cleanDoc = (authenticatedCustomer.document || '').replace(/[.\-/ ]/g, '')
    const docType = cleanDoc.length > 11 ? 'company' : 'individual'
    const parsedAddr = parseFormattedAddress(authenticatedCustomer.address)

    const initialStreet = authenticatedCustomer.street || parsedAddr.street || ''
    const initialNumber = authenticatedCustomer.addressNumber || parsedAddr.addressNumber || ''
    const initialComplement = authenticatedCustomer.complement || parsedAddr.complement || ''
    const initialNeighborhood =
      authenticatedCustomer.neighborhood || parsedAddr.neighborhood || ''
    const initialCity = authenticatedCustomer.city || parsedAddr.city || ''
    const initialState = authenticatedCustomer.state || parsedAddr.state || ''
    const cleanCep = (authenticatedCustomer.postalCode || '').replace(/\D/g, '')

    setBuyerName(authenticatedCustomer.name || '')
    setBuyerDocument(formatCustomerDocument(cleanDoc, docType))
    setBuyerEmail(authenticatedCustomer.email || '')
    setBuyerPhone(authenticatedCustomer.phone ? formatPhoneNumber(authenticatedCustomer.phone) : '')
    setBuyerPostalCode(cleanCep ? formatPostalCode(cleanCep) : '')
    setBuyerStreet(initialStreet)
    setBuyerNumber(initialNumber)
    setBuyerComplement(initialComplement)
    setBuyerNeighborhood(initialNeighborhood)
    setBuyerCity(initialCity)
    setBuyerState(initialState)

    // Se algum campo estruturado ainda estiver vazio e houver CEP válido, completa via consulta de CEP
    if (
      cleanCep.length === 8 &&
      (!initialStreet || !initialNeighborhood || !initialCity || !initialState)
    ) {
      let active = true
      void lookupPostalAddress(cleanCep)
        .then((addr) => {
          if (!active) return
          if (!initialStreet && addr.street) setBuyerStreet(addr.street)
          if (!initialNeighborhood && addr.neighborhood) setBuyerNeighborhood(addr.neighborhood)
          if (!initialCity && addr.city) setBuyerCity(addr.city)
          if (!initialState && addr.state) setBuyerState(addr.state)
        })
        .catch(() => {
          // Mantém os campos já preenchidos se a consulta falhar
        })
      return () => {
        active = false
      }
    }
  }, [authenticatedCustomer])

  useEffect(() => {
    if (!createdOrder?.id || !storeInfo?.id) return

    const unsubscribe = marketplaceService.subscribeToOrderRealtime(createdOrder.id, (updated) => {
      if (updated.paymentStatus) {
        setLivePaymentStatus(updated.paymentStatus)
        if (updated.paymentStatus === 'approved') {
          clearCart()
        }
      }
      if (updated.orderStatus) {
        setLiveOrderStatus(updated.orderStatus)
      }
    })

    const interval = window.setInterval(() => {
      if (livePaymentStatus === 'approved') return
      void marketplaceService
        .checkOrderPaymentStatus({
          organizationId: storeInfo.id,
          orderId: createdOrder.id,
          mpPaymentId: paymentTx?.mpPaymentId,
        })
        .then((res) => {
          if (res.success && res.data) {
            if (res.data.isApproved) {
              setLivePaymentStatus('approved')
              setLiveOrderStatus('payment_confirmed')
              clearCart()
            } else if (res.data.status) {
              setLivePaymentStatus(res.data.status)
            }
          }
        })
    }, 12000)

    return () => {
      unsubscribe()
      window.clearInterval(interval)
    }
  }, [createdOrder?.id, storeInfo?.id, paymentTx?.mpPaymentId, livePaymentStatus])

  const handleCepLookup = async (val: string) => {
    const formatted = formatPostalCode(val)
    setBuyerPostalCode(formatted)
    const clean = formatted.replace(/\D/g, '')
    if (clean.length === 8) {
      setIsLookingUpCep(true)
      try {
        const addr = await lookupPostalAddress(clean)
        if (addr.street) setBuyerStreet(addr.street)
        if (addr.neighborhood) setBuyerNeighborhood(addr.neighborhood)
        if (addr.city) setBuyerCity(addr.city)
        if (addr.state) setBuyerState(addr.state)
      } catch {
        // Permite preenchimento manual
      } finally {
        setIsLookingUpCep(false)
      }
    }
  }

  const handleFinalizeCheckout = async (e: React.FormEvent) => {
    e.preventDefault()
    setCheckoutError(null)

    if (!storeInfo?.id) {
      setCheckoutError('Não foi possível identificar a loja.')
      return
    }

    if (!storeInfo.onlinePaymentEnabled) {
      setCheckoutError(
        'O pagamento online está temporariamente indisponível para esta empresa.',
      )
      return
    }

    if (cart.length === 0) {
      setCheckoutError('Seu carrinho de compras está vazio.')
      return
    }

    if (!authenticatedCustomer?.id) {
      setIsAuthModalOpen(true)
      return
    }

    const cleanDoc = buyerDocument.replace(/[.\-/ ]/g, '').toUpperCase()
    const docType = cleanDoc.length > 11 ? 'company' : 'individual'
    const docValidation = validateCustomerDocument(cleanDoc, docType)
    if (!docValidation.isValid) {
      setCheckoutError(docValidation.error || 'CPF ou CNPJ inválido.')
      return
    }

    if (!buyerEmail.trim() || !buyerEmail.includes('@')) {
      setCheckoutError('Informe um e-mail válido para envio do comprovante e boleto/Pix.')
      return
    }

    if (!buyerPhone.trim() || buyerPhone.replace(/\D/g, '').length < 10) {
      setCheckoutError('Informe seu telefone ou WhatsApp com DDD.')
      return
    }

    if (
      !buyerPostalCode.replace(/\D/g, '') ||
      !buyerStreet.trim() ||
      !buyerNumber.trim() ||
      !buyerCity.trim() ||
      !buyerState.trim()
    ) {
      setCheckoutError(
        'Preencha seu endereço completo (CEP, Logradouro, Número, Cidade e UF) para emissão da cobrança.',
      )
      return
    }

    setIsSubmitting(true)

    const itemsPayload = cart.map((item) => ({
      inventoryItemId: item.product.id,
      quantity: item.quantity,
    }))

    const validationRes = await marketplaceService.validateCartBeforeCheckout(
      storeInfo.id,
      itemsPayload,
    )

    if (!validationRes.success) {
      setIsSubmitting(false)
      setCheckoutError(validationRes.error)
      return
    }

    const customerOverrides = {
      name: buyerName.trim() || authenticatedCustomer.name,
      document: sanitizeCustomerDocument(cleanDoc, docType),
      email: buyerEmail.trim(),
      phone: buyerPhone.trim(),
      postalCode: buyerPostalCode.replace(/\D/g, ''),
      street: buyerStreet.trim(),
      addressNumber: buyerNumber.trim(),
      complement: buyerComplement.trim() || null,
      neighborhood: buyerNeighborhood.trim() || 'Centro',
      city: buyerCity.trim(),
      state: buyerState.trim().toUpperCase().slice(0, 2),
      address: `${buyerStreet.trim()}, nº ${buyerNumber.trim()}${
        buyerComplement.trim() ? ` (${buyerComplement.trim()})` : ''
      } - ${buyerNeighborhood.trim() || 'Centro'}, ${buyerCity.trim()}/${buyerState
        .trim()
        .toUpperCase()}`,
    }

    const orderRes = await marketplaceService.createCheckoutOrder({
      orgId: storeInfo.id,
      customerId: authenticatedCustomer.id,
      items: itemsPayload,
      paymentMethod,
      customerOverrides,
      notes: orderNotes.trim() || undefined,
    })

    if (!orderRes.success) {
      setIsSubmitting(false)
      setCheckoutError(orderRes.error)
      return
    }

    const order = orderRes.data

    setAuthenticatedCustomer({
      ...authenticatedCustomer,
      ...customerOverrides,
    })

    const payRes = await marketplaceService.generateOrderPayment({
      organizationId: storeInfo.id,
      orderId: order.id,
      paymentMethod,
      payer: customerOverrides,
    })

    setIsSubmitting(false)

    if (!payRes.success) {
      // Libera a reserva imediatamente se não foi possível gerar a cobrança/tela do PIX
      void marketplaceService.cancelCustomerPendingOrder({
        organizationId: storeInfo.id,
        orderId: order.id,
        customerName: customerOverrides.name,
        reason: 'Falha ao gerar cobrança de pagamento',
      })
      setCheckoutError(payRes.error)
      return
    }

    setCreatedOrder(order)
    setLiveOrderStatus('awaiting_payment')
    setPaymentTx(payRes.data)
    setLivePaymentStatus(payRes.data.status || 'pending')
  }

  const handleReissueExpiredPayment = async (newMethod?: MarketplacePaymentMethod) => {
    if (!storeInfo?.id || !createdOrder?.id) return
    const targetMethod = newMethod || paymentMethod
    setIsReissuingPayment(true)
    setCheckoutError(null)

    const payRes = await marketplaceService.generateOrderPayment({
      organizationId: storeInfo.id,
      orderId: createdOrder.id,
      paymentMethod: targetMethod,
      payer: {
        name: buyerName,
        document: buyerDocument,
        email: buyerEmail,
        phone: buyerPhone,
        postalCode: buyerPostalCode,
        street: buyerStreet,
        addressNumber: buyerNumber,
        neighborhood: buyerNeighborhood,
        city: buyerCity,
        state: buyerState,
      },
    })

    setIsReissuingPayment(false)

    if (!payRes.success) {
      setCheckoutError(payRes.error)
      return
    }

    setPaymentMethod(targetMethod)
    setPaymentTx(payRes.data)
    setLivePaymentStatus(payRes.data.status || 'pending')
  }

  const handleManualCheckStatus = async () => {
    if (!storeInfo?.id || !createdOrder?.id) return
    setIsCheckingStatus(true)
    const res = await marketplaceService.checkOrderPaymentStatus({
      organizationId: storeInfo.id,
      orderId: createdOrder.id,
      mpPaymentId: paymentTx?.mpPaymentId,
    })
    setIsCheckingStatus(false)

    if (res.success && res.data) {
      if (res.data.isApproved) {
        setLivePaymentStatus('approved')
        setLiveOrderStatus('payment_confirmed')
      } else if (res.data.status) {
        setLivePaymentStatus(res.data.status)
      }
    }
  }

  const isPaymentExpired =
    livePaymentStatus === 'expired' ||
    livePaymentStatus === 'rejected' ||
    (paymentTx?.expiresAt &&
      livePaymentStatus !== 'approved' &&
      new Date(paymentTx.expiresAt).getTime() <= Date.now())

  if (createdOrder) {
    const isApproved = livePaymentStatus === 'approved'

    return (
      <div className="mx-auto max-w-3xl px-4 py-8 space-y-6">
        <div className="rounded-3xl border border-gray-200 bg-white p-6 sm:p-8 shadow-lg space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-100 pb-5">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-purple-600">
                Acompanhamento do Pedido
              </span>
              <h2 className="text-2xl font-black text-gray-900 font-mono mt-0.5">
                Pedido #{createdOrder.orderNumber}
              </h2>
              <p className="text-xs text-gray-500 mt-0.5">
                Valor Total: <strong className="text-gray-900">{formatCurrency(Number(createdOrder.total))}</strong>
              </p>
            </div>

            <div className="flex flex-col items-start sm:items-end gap-1.5">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                  isApproved
                    ? 'bg-emerald-100 text-emerald-800'
                    : isPaymentExpired
                      ? 'bg-rose-100 text-rose-800'
                      : 'bg-amber-100 text-amber-800'
                }`}
              >
                {isApproved ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                ) : (
                  <Clock className="w-4 h-4" />
                )}
                Pagamento:{' '}
                {isApproved
                  ? 'Aprovado'
                  : isPaymentExpired
                    ? 'Expirado / Recusado'
                    : PAYMENT_STATUS_LABELS[livePaymentStatus as keyof typeof PAYMENT_STATUS_LABELS] ||
                      'Aguardando pagamento'}
              </span>
              <span className="text-[11px] text-gray-500">
                Status do Pedido:{' '}
                <strong>
                  {ORDER_STATUS_LABELS[liveOrderStatus as keyof typeof ORDER_STATUS_LABELS] ||
                    'Aguardando pagamento'}
                </strong>
              </span>
            </div>
          </div>

          {checkoutError && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <strong className="font-bold block">Atenção:</strong>
                <span>{checkoutError}</span>
              </div>
            </div>
          )}

          {isApproved ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 text-center space-y-4">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 shadow-sm">
                <CheckCircle2 className="h-10 w-10" />
              </div>
              <div>
                <h3 className="text-xl font-black text-emerald-950">
                  Pagamento Confirmado com Sucesso!
                </h3>
                <p className="text-xs sm:text-sm text-emerald-800 mt-1 max-w-md mx-auto leading-relaxed">
                  Recebemos a confirmação do seu pagamento para o pedido{' '}
                  <strong className="font-mono">#{createdOrder.orderNumber}</strong>. Seu pedido já foi encaminhado para{' '}
                  <strong>{displayStoreName}</strong> iniciar a separação dos seus produtos!
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <Link
                  to={`/marketplace/orders${storeQuery}`}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-6 py-3 text-xs sm:text-sm font-bold text-white shadow-sm transition"
                >
                  <PackageCheck className="w-4 h-4" />
                  Acompanhar Meu Pedido
                </Link>
                <Link
                  to={`/marketplace${storeQuery}`}
                  className="inline-flex items-center gap-2 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 px-5 py-3 text-xs sm:text-sm font-bold text-gray-700 transition"
                >
                  Voltar para a Loja
                </Link>
              </div>
            </div>
          ) : isPaymentExpired ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-6 text-center space-y-4">
              <AlertTriangle className="h-10 w-10 text-rose-600 mx-auto" />
              <div>
                <h3 className="text-base font-bold text-rose-900">
                  O prazo desta cobrança expirou ou o pagamento foi recusado
                </h3>
                <p className="text-xs text-rose-800 mt-1 max-w-md mx-auto">
                  Você pode gerar uma nova cobrança agora mesmo para o pedido{' '}
                  <strong className="font-mono">#{createdOrder.orderNumber}</strong> sem precisar montar o carrinho novamente.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  disabled={isReissuingPayment}
                  onClick={() => void handleReissueExpiredPayment('pix')}
                  className="inline-flex items-center gap-2 rounded-xl bg-purple-600 hover:bg-purple-700 px-5 py-2.5 text-xs font-bold text-white shadow-xs transition cursor-pointer disabled:opacity-50"
                >
                  <QrCode className="w-4 h-4" />
                  {isReissuingPayment ? 'Gerando...' : 'Gerar Novo QR Code Pix'}
                </button>
                <button
                  type="button"
                  disabled={isReissuingPayment}
                  onClick={() => void handleReissueExpiredPayment('boleto')}
                  className="inline-flex items-center gap-2 rounded-xl border border-purple-300 bg-white hover:bg-purple-50 px-5 py-2.5 text-xs font-bold text-purple-700 transition cursor-pointer disabled:opacity-50"
                >
                  <FileText className="w-4 h-4" />
                  Gerar Novo Boleto
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 flex items-start gap-3">
                <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5 animate-pulse" />
                <div className="text-xs text-amber-950 leading-relaxed">
                  <p className="font-bold">
                    Estamos aguardando a confirmação do pagamento. Assim que ele for confirmado, seu pedido será encaminhado para a empresa.
                  </p>
                  {paymentTx?.expiresAt && (
                    <p className="mt-1 text-[11px] text-amber-800">
                      Prazo de validade da cobrança:{' '}
                      <strong>{new Date(paymentTx.expiresAt).toLocaleString('pt-BR')}</strong>
                    </p>
                  )}
                </div>
              </div>

              {paymentMethod === 'pix' && paymentTx && (
                <div className="rounded-2xl border border-gray-200 bg-gray-50/60 p-6 text-center space-y-4">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                    <QrCode className="w-3.5 h-3.5" />
                    Pagamento Instantâneo via Pix
                  </div>

                  {paymentTx.qrCodeBase64 ? (
                    <div className="mx-auto w-56 h-56 rounded-2xl border-2 border-emerald-500 bg-white p-3 shadow-sm flex items-center justify-center">
                      <img
                        src={`data:image/png;base64,${paymentTx.qrCodeBase64}`}
                        alt="QR Code Pix"
                        className="w-full h-full object-contain"
                      />
                    </div>
                  ) : (
                    <div className="mx-auto w-48 h-48 rounded-2xl border border-dashed border-gray-300 bg-white flex flex-col items-center justify-center p-4 text-xs text-gray-400">
                      <QrCode className="w-10 h-10 mb-2 text-emerald-600" />
                      <span>Utilize o código Pix Copia e Cola abaixo</span>
                    </div>
                  )}

                  {paymentTx.qrCode && (
                    <div className="max-w-lg mx-auto space-y-2 text-left">
                      <label className="block text-xs font-bold text-gray-700">
                        Código Pix Copia e Cola:
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          readOnly
                          value={paymentTx.qrCode}
                          className="flex-1 rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-xs font-mono text-gray-700"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(paymentTx.qrCode || '')
                            setCopiedPix(true)
                            setTimeout(() => setCopiedPix(false), 2500)
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition cursor-pointer shrink-0"
                        >
                          {copiedPix ? (
                            <>
                              <Check className="w-4 h-4" /> Copiado!
                            </>
                          ) : (
                            <>
                              <Copy className="w-4 h-4" /> Copiar Código Pix
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {paymentMethod === 'boleto' && paymentTx && (
                <div className="rounded-2xl border border-gray-200 bg-gray-50/60 p-6 text-center space-y-4">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-purple-100 px-3 py-1 text-xs font-bold text-purple-800">
                    <FileText className="w-3.5 h-3.5" />
                    Boleto Bancário Gerado
                  </div>

                  <p className="text-xs text-gray-600 max-w-md mx-auto leading-relaxed">
                    Seu boleto foi emitido pelo Mercado Pago. O pedido permanecerá aguardando pagamento até a compensação bancária.
                  </p>

                  {paymentTx.boletoBarcode && (
                    <div className="max-w-lg mx-auto space-y-1.5 text-left">
                      <label className="block text-xs font-bold text-gray-700">
                        Linha Digitável / Código de Barras:
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          readOnly
                          value={paymentTx.boletoBarcode}
                          className="flex-1 rounded-xl border border-gray-300 bg-white px-3 py-2 text-xs font-mono text-gray-800"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(paymentTx.boletoBarcode || '')
                            setCopiedBarcode(true)
                            setTimeout(() => setCopiedBarcode(false), 2500)
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 px-4 py-2 text-xs font-bold text-white cursor-pointer shrink-0"
                        >
                          {copiedBarcode ? (
                            <>
                              <Check className="w-4 h-4" /> Copiado!
                            </>
                          ) : (
                            <>
                              <Copy className="w-4 h-4" /> Copiar Linha
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  {(paymentTx.boletoUrl || paymentTx.ticketUrl) && (
                    <div className="pt-2">
                      <a
                        href={paymentTx.boletoUrl || paymentTx.ticketUrl || '#'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 rounded-xl bg-purple-600 hover:bg-purple-700 px-6 py-3 text-sm font-bold text-white shadow-md transition"
                      >
                        <FileText className="w-4 h-4" />
                        <span>Visualizar / Baixar Boleto Bancário</span>
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  disabled={isCheckingStatus}
                  onClick={() => void handleManualCheckStatus()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 px-4 py-2.5 text-xs font-bold text-gray-700 transition cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isCheckingStatus ? 'animate-spin' : ''}`} />
                  {isCheckingStatus ? 'Verificando...' : 'Já paguei • Verificar Status Agora'}
                </button>

                <Link
                  to={`/marketplace/orders${storeQuery}`}
                  className="inline-flex items-center gap-2 rounded-xl bg-purple-600 hover:bg-purple-700 px-5 py-2.5 text-xs font-bold text-white shadow-xs transition"
                >
                  <PackageCheck className="w-4 h-4" />
                  Ver em Meus Pedidos
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    )
  }

  if (isLoadingStore) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-gray-500">
        <Loader2 className="w-8 h-8 animate-spin text-purple-600 mb-2" />
        <p className="text-sm font-semibold">Carregando checkout da loja...</p>
      </div>
    )
  }

  if (cart.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-4">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-purple-100 text-purple-700">
          <ShoppingBag className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold text-gray-900">Seu carrinho está vazio</h2>
        <p className="text-xs text-gray-500">
          Adicione produtos do catálogo da loja antes de acessar o checkout.
        </p>
        <Link
          to={`/marketplace${storeQuery}`}
          className="inline-flex items-center gap-2 rounded-xl bg-purple-600 hover:bg-purple-700 px-6 py-3 text-xs font-bold text-white shadow-sm transition"
        >
          <ArrowLeft className="w-4 h-4" />
          Voltar para a Loja
        </Link>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <Link
            to={`/marketplace${storeQuery}`}
            style={{ color: primaryColor }}
            className="inline-flex items-center gap-1.5 text-xs font-bold hover:underline mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Voltar ao catálogo
          </Link>
          <h1 className="text-2xl font-black text-gray-900">Finalização da Compra (Checkout)</h1>
        </div>
      </div>

      {storeInfo && !storeInfo.onlinePaymentEnabled && (
        <div className="mb-6 rounded-2xl border border-amber-300 bg-amber-50 p-5 text-xs text-amber-900 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <strong className="font-bold text-sm block">
              Pagamento online temporariamente indisponível
            </strong>
            <p className="mt-0.5 text-amber-800">
              Esta loja ainda não ativou as credenciais de pagamento online do Mercado Pago. Não é possível gerar cobranças no momento.
            </p>
          </div>
        </div>
      )}

      {checkoutError && (
        <div className="mb-6 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <strong className="font-bold block">Não foi possível finalizar o checkout:</strong>
            <span>{checkoutError}</span>
          </div>
        </div>
      )}

      <form onSubmit={(e) => void handleFinalizeCheckout(e)} className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-6">
          <div className="rounded-3xl border border-gray-200 bg-white p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div className="flex items-center gap-2">
                <User className="w-5 h-5 text-purple-600" />
                <h2 className="text-base font-bold text-gray-900">1. Identificação do Comprador</h2>
              </div>

              <button
                type="button"
                onClick={() => setIsAuthModalOpen(true)}
                className="text-xs font-bold text-purple-600 hover:underline cursor-pointer"
              >
                {authenticatedCustomer ? 'Trocar conta' : 'Já tenho conta / Fazer Login'}
              </button>
            </div>

            {!authenticatedCustomer ? (
              <div className="rounded-2xl border border-purple-200 bg-purple-50/60 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-bold text-purple-950">
                    Identifique-se para continuar sua compra
                  </h3>
                  <p className="text-xs text-purple-800 mt-0.5">
                    Faça login na sua conta ou realize seu cadastro rápido para emitir seu pedido com segurança.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAuthModalOpen(true)}
                  className="rounded-xl bg-purple-600 hover:bg-purple-700 px-5 py-2.5 text-xs font-bold text-white shadow-sm transition cursor-pointer shrink-0"
                >
                  Entrar ou Cadastrar
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Nome Completo / Razão Social *
                  </label>
                  <input
                    type="text"
                    required
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-xs text-gray-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    CPF / CNPJ *
                  </label>
                  <input
                    type="text"
                    required
                    value={buyerDocument}
                    onChange={(e) => {
                      const clean = e.target.value.replace(/[.\-/ ]/g, '')
                      const type = clean.length > 11 ? 'company' : 'individual'
                      setBuyerDocument(formatCustomerDocument(e.target.value, type))
                    }}
                    className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-xs font-mono text-gray-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    E-mail *
                  </label>
                  <input
                    type="email"
                    required
                    value={buyerEmail}
                    onChange={(e) => setBuyerEmail(e.target.value)}
                    placeholder="Para recebimento do comprovante"
                    className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-xs text-gray-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Telefone / WhatsApp *
                  </label>
                  <input
                    type="text"
                    required
                    value={buyerPhone}
                    onChange={(e) => setBuyerPhone(formatPhoneNumber(e.target.value))}
                    placeholder="(00) 00000-0000"
                    className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-xs text-gray-900"
                  />
                </div>
              </div>
            )}
          </div>

          {authenticatedCustomer && (
            <div className="rounded-3xl border border-gray-200 bg-white p-6 shadow-xs space-y-4">
              <div className="flex items-center gap-2 border-b border-gray-100 pb-3">
                <MapPin className="w-5 h-5 text-purple-600" />
                <h2 className="text-base font-bold text-gray-900">
                  2. Endereço de Entrega e Cobrança
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">CEP *</label>
                  <div className="relative">
                    <input
                      type="text"
                      required
                      value={buyerPostalCode}
                      onChange={(e) => void handleCepLookup(e.target.value)}
                      placeholder="00000-000"
                      maxLength={9}
                      className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-xs font-mono text-gray-900"
                    />
                    {isLookingUpCep && (
                      <Loader2 className="absolute right-3 top-2 h-4 w-4 animate-spin text-purple-600" />
                    )}
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Logradouro (Rua / Avenida) *
                  </label>
                  <input
                    type="text"
                    required
                    value={buyerStreet}
                    onChange={(e) => setBuyerStreet(e.target.value)}
                    placeholder="Rua, Avenida..."
                    className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-xs text-gray-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Número *
                  </label>
                  <input
                    type="text"
                    required
                    value={buyerNumber}
                    onChange={(e) => setBuyerNumber(e.target.value)}
                    placeholder="123"
                    className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-xs text-gray-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Complemento
                  </label>
                  <input
                    type="text"
                    value={buyerComplement}
                    onChange={(e) => setBuyerComplement(e.target.value)}
                    placeholder="Apto, Bloco"
                    className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-xs text-gray-900"
                  />
                </div>

                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Bairro *
                  </label>
                  <input
                    type="text"
                    required
                    value={buyerNeighborhood}
                    onChange={(e) => setBuyerNeighborhood(e.target.value)}
                    placeholder="Bairro"
                    className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-xs text-gray-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Cidade *
                  </label>
                  <input
                    type="text"
                    required
                    value={buyerCity}
                    onChange={(e) => setBuyerCity(e.target.value)}
                    placeholder="Cidade"
                    className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-xs text-gray-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Estado (UF) *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={2}
                    value={buyerState}
                    onChange={(e) => setBuyerState(e.target.value.toUpperCase())}
                    placeholder="SP"
                    className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-xs uppercase text-gray-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Observações do Pedido (opcional)
                </label>
                <input
                  type="text"
                  value={orderNotes}
                  onChange={(e) => setOrderNotes(e.target.value)}
                  placeholder="Referência para entrega ou retirada..."
                  className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-xs text-gray-900"
                />
              </div>
            </div>
          )}

          <div className="rounded-3xl border border-gray-200 bg-white p-6 shadow-xs space-y-4">
            <div className="flex items-center gap-2 border-b border-gray-100 pb-3">
              <ShieldCheck className="w-5 h-5 text-emerald-600" />
              <h2 className="text-base font-bold text-gray-900">
                3. Forma de Pagamento (Mercado Pago)
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label
                className={`flex items-start gap-3 p-4 rounded-2xl border-2 cursor-pointer transition ${
                  paymentMethod === 'pix'
                    ? 'border-emerald-600 bg-emerald-50/40 shadow-xs'
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === 'pix'}
                  onChange={() => setPaymentMethod('pix')}
                  className="mt-1 accent-emerald-600"
                />
                <div>
                  <div className="flex items-center gap-2 font-bold text-sm text-gray-900">
                    <QrCode className="w-4 h-4 text-emerald-600" />
                    Pix (Aprovação Imediata)
                  </div>
                  <p className="text-xs text-gray-500 mt-1 leading-relaxed">
                    Gera um QR Code e código Pix Copia e Cola. Confirmação automática em segundos.
                  </p>
                </div>
              </label>

              <label
                className={`flex items-start gap-3 p-4 rounded-2xl border-2 cursor-pointer transition ${
                  paymentMethod === 'boleto'
                    ? 'border-purple-600 bg-purple-50/40 shadow-xs'
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === 'boleto'}
                  onChange={() => setPaymentMethod('boleto')}
                  className="mt-1 accent-purple-600"
                />
                <div>
                  <div className="flex items-center gap-2 font-bold text-sm text-gray-900">
                    <FileText className="w-4 h-4 text-purple-600" />
                    Boleto Bancário
                  </div>
                  <p className="text-xs text-gray-500 mt-1 leading-relaxed">
                    Gera boleto registrado com código de barras e link para impressão/PDF.
                  </p>
                </div>
              </label>
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="rounded-3xl border border-gray-200 bg-white p-6 shadow-xs space-y-5 sticky top-24">
            <h2 className="text-base font-bold text-gray-900 border-b border-gray-100 pb-3">
              Resumo da Compra ({cart.length} {cart.length === 1 ? 'produto' : 'produtos'})
            </h2>

            <ul className="divide-y divide-gray-100 max-h-72 overflow-y-auto pr-1">
              {cart.map(({ product, quantity }) => {
                const unitPrice = Number(product.unitPrice || 0)
                return (
                  <li key={product.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-bold text-gray-900 truncate">{product.name}</p>
                      <p className="text-gray-500">
                        {quantity} {product.unit || 'UN'} × {formatCurrency(unitPrice)}
                      </p>
                    </div>
                    <span className="font-bold text-gray-900 shrink-0">
                      {formatCurrency(quantity * unitPrice)}
                    </span>
                  </li>
                )
              })}
            </ul>

            <div className="space-y-2 pt-3 border-t border-gray-100 text-xs">
              <div className="flex justify-between text-gray-600">
                <span>Subtotal dos produtos</span>
                <span className="font-semibold">{formatCurrency(subtotal)}</span>
              </div>
              <div className="flex justify-between text-emerald-600">
                <span>Descontos</span>
                <span className="font-semibold">- {formatCurrency(discountTotal)}</span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span>Frete</span>
                <span className="font-semibold">A combinar / Retirada</span>
              </div>
              <div className="flex justify-between text-base font-black text-gray-900 pt-2 border-t border-gray-200">
                <span>Valor Total</span>
                <span className="text-lg" style={{ color: primaryColor }}>
                  {formatCurrency(total)}
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting || (storeInfo !== null && !storeInfo.onlinePaymentEnabled)}
              style={{ backgroundColor: primaryColor }}
              className="w-full flex items-center justify-center gap-2 rounded-2xl py-3.5 px-4 text-sm font-bold text-white shadow-lg hover:opacity-95 transition cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Processando pedido e cobrança...</span>
                </>
              ) : !authenticatedCustomer ? (
                <span>Identificar-se para Pagar</span>
              ) : (
                <>
                  {paymentMethod === 'pix' ? (
                    <QrCode className="w-4 h-4" />
                  ) : (
                    <FileText className="w-4 h-4" />
                  )}
                  <span>
                    Confirmar e Pagar com {paymentMethod === 'pix' ? 'Pix' : 'Boleto'}
                  </span>
                </>
              )}
            </button>

            <p className="text-[11px] text-center text-gray-400 leading-relaxed">
              Ambiente integrado ao Mercado Pago. Seu pedido somente será faturado após a confirmação oficial do pagamento.
            </p>
          </div>
        </div>
      </form>

      {storeInfo && (
        <MarketplaceCustomerAuthModal
          isOpen={isAuthModalOpen}
          orgId={storeInfo.id}
          onClose={() => setIsAuthModalOpen(false)}
          onAuthenticated={(customer) => {
            setAuthenticatedCustomer(customer)
            setIsAuthModalOpen(false)
          }}
        />
      )}
    </div>
  )
}

export function MarketplaceCheckoutPage() {
  const [searchParams] = useSearchParams()
  const { currentOrganization } = useOrganization()
  const orgParam = searchParams.get('org')
  const slugParam = searchParams.get('slug')

  const [storeInfo, setStoreInfo] = useState<StoreInfo | null>(null)
  const [isLoadingStore, setIsLoadingStore] = useState(true)

  useEffect(() => {
    let active = true
    const targetOrgId = orgParam || currentOrganization?.id || null

    void marketplaceService.getStoreInfo(targetOrgId, slugParam).then((res) => {
      if (!active) return
      if (res.success) {
        setStoreInfo(res.data)
      }
      setIsLoadingStore(false)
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
          <CheckoutContent storeInfo={storeInfo} isLoadingStore={isLoadingStore} />
        </main>
      </div>
    </MarketplaceCartProvider>
  )
}
