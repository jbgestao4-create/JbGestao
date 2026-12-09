import { useEffect, useRef, useState } from 'react'
import { Button } from '@shared/components/ui/Button'
import { formatCurrency } from '@shared/utils/monetary'
import { formatPhoneNumber } from '@shared/utils/phone'
import { useOrganization } from '@modules/organizations/context/OrganizationContext'
import { CheckCircle2, MessageCircle, Printer, QrCode, Send, X } from 'lucide-react'
import type { SaleDetail } from '../services/sales.service'
import { PAYMENT_METHOD_LABELS } from '../services/sales.service'

interface SaleReceiptModalProps {
  open: boolean
  sale: SaleDetail | null
  onClose: () => void
}

function buildSaleReceiptWhatsAppMessage(
  sale: SaleDetail,
  formattedDate: string,
  organizationName?: string,
): string {
  const lines: string[] = [
    `*${(organizationName || 'Direct Gest — Sistema de Gestão').toUpperCase()}*`,
    '_COMPROVANTE DE VENDA NÃO FISCAL_',
    '--------------------------------',
    `*Pedido:* ${sale.saleNumber}`,
    `*Data:* ${formattedDate}`,
  ]

  if (sale.sellerName || sale.operatorName) {
    lines.push(`*Vendedor:* ${sale.sellerName || sale.operatorName}`)
  }

  lines.push('--------------------------------')
  lines.push(`*Cliente:* ${sale.customerName}`)
  if (sale.customerDocument) {
    lines.push(`*CPF/CNPJ:* ${sale.customerDocument}`)
  }
  if (sale.customerAddress) {
    lines.push(`*End:* ${sale.customerAddress}`)
  }

  lines.push('--------------------------------')
  lines.push('*ITENS:*')
  sale.items.forEach((it, idx) => {
    const typeTag = it.itemType === 'service' ? ' (Serviço)' : ''
    lines.push(
      `${idx + 1}. ${it.description}${typeTag} — ${it.quantity} ${it.unit} x ${formatCurrency(it.unitPrice)} = *${formatCurrency(it.total)}*`,
    )
  })

  lines.push('--------------------------------')
  lines.push(`Subtotal: ${formatCurrency(sale.subtotal)}`)
  if (Number(sale.discount) > 0) {
    lines.push(`Desconto: - ${formatCurrency(sale.discount)}`)
  }
  const effectiveTotal =
    sale.cardFee?.feePassThroughMode === 'pass_to_customer' && sale.cardFee.chargedAmount
      ? Number(sale.cardFee.chargedAmount)
      : Number(sale.total)
  const installmentCount =
    sale.paymentMethod === 'credit_card'
      ? (sale.installments ?? sale.cardFee?.installments ?? 1)
      : 1
  const installmentValue =
    installmentCount >= 2
      ? (sale.installmentAmount ? Number(sale.installmentAmount) : effectiveTotal / installmentCount)
      : 0

  lines.push(`*TOTAL PAGO: ${formatCurrency(effectiveTotal)}*`)
  lines.push(`*Forma de Pagamento:* ${PAYMENT_METHOD_LABELS[sale.paymentMethod]}`)
  if (installmentCount >= 2 && installmentValue > 0) {
    lines.push(`*Parcelamento:* ${installmentCount}x de ${formatCurrency(installmentValue)}`)
  }

  if (sale.fiscalInvoice) {
    lines.push('--------------------------------')
    lines.push(`*NFC-e Autorizada* • Nº ${sale.fiscalInvoice.number} • Série ${sale.fiscalInvoice.series}`)
    lines.push(`Chave: ${sale.fiscalInvoice.accessKey}`)
  }

  lines.push('--------------------------------')
  lines.push('Obrigado pela preferência! Volte sempre!')

  return lines.join('\n')
}

export function SaleReceiptModal({ open, sale, onClose }: SaleReceiptModalProps) {
  const receiptRef = useRef<HTMLDivElement>(null)
  const { currentOrganization } = useOrganization()
  const [showWhatsAppInput, setShowWhatsAppInput] = useState(false)
  const [whatsAppPhone, setWhatsAppPhone] = useState('')

  useEffect(() => {
    if (open && sale) {
      setShowWhatsAppInput(false)
      setWhatsAppPhone(sale.customerPhone ? formatPhoneNumber(sale.customerPhone) : '')
    }
  }, [open, sale])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target
      const isTypingInInput =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement

      if (e.key === 'Escape') {
        if (showWhatsAppInput) {
          setShowWhatsAppInput(false)
        } else {
          onClose()
        }
        return
      }
      if (!isTypingInInput && (e.key === 'Enter' || e.key.toLowerCase() === 'p')) {
        e.preventDefault()
        window.print()
      }
    }
    if (open) {
      window.addEventListener('keydown', handleKeyDown)
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [open, onClose, showWhatsAppInput])

  if (!open || !sale) return null

  const handlePrint = () => {
    window.print()
  }

  const fullYearDate = new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(sale.createdAt))

  const openWhatsAppReceipt = (rawPhone?: string) => {
    const text = buildSaleReceiptWhatsAppMessage(sale, fullYearDate, currentOrganization?.name)
    const digits = (rawPhone || '').replace(/\D/g, '')
    const normalizedPhone =
      digits.length >= 10
        ? digits.startsWith('55')
          ? digits
          : `55${digits}`
        : ''
    const url = normalizedPhone
      ? `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`
    window.open(url, '_blank', 'noopener,noreferrer')
    setShowWhatsAppInput(false)
  }

  const handleWhatsAppButtonClick = () => {
    const existingDigits = (sale.customerPhone || '').replace(/\D/g, '')
    if (existingDigits.length >= 10 && !showWhatsAppInput) {
      openWhatsAppReceipt(existingDigits)
      return
    }
    setShowWhatsAppInput((prev) => !prev)
  }

  return (
    <div className="sale-receipt-overlay fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-xs print:bg-white print:p-0">
      <style>{`
        @media print {
          @page { margin: 4mm; }
          body * { visibility: hidden !important; }
          .sale-receipt-print, .sale-receipt-print * { visibility: visible !important; }
          .sale-receipt-print {
            position: absolute !important;
            inset: 0 auto auto 0 !important;
            width: 80mm !important;
            max-width: 80mm !important;
            margin: 0 !important;
            padding: 0 !important;
            border: 0 !important;
            box-shadow: none !important;
          }
        }
      `}</style>
      <div className="relative flex max-h-[90vh] w-full max-w-md flex-col rounded-2xl bg-white shadow-2xl print:max-h-none print:max-w-none print:rounded-none print:shadow-none">
        {/* Header do Modal */}
        <div className="flex items-center justify-between border-b border-gray-100 p-4 print:hidden">
          <div className="flex items-center gap-2">
            <div className="rounded-lg bg-emerald-50 p-1.5 text-emerald-600">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-gray-900">Comprovante de Venda</h3>
              <p className="text-xs text-gray-500">{sale.saleNumber}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Conteúdo do Comprovante (Formato Térmico / Cupom) */}
        <div className="flex-1 overflow-y-auto p-6 print:overflow-visible print:p-0">
          <div
            ref={receiptRef}
            className="sale-receipt-print mx-auto space-y-4 rounded-xl border border-dashed border-gray-300 bg-white p-5 font-mono text-xs text-gray-800 print:space-y-3 print:border-none print:bg-white print:p-0 print:text-black"
          >
            {/* Cabeçalho do Cupom */}
            <div className="text-center border-b border-gray-200 pb-3">
              <img src="/directgest-logo-full.jpg" alt="Direct Gest — Sistema de Gestão" className="mx-auto mb-2 h-14 object-contain" />
              <p className="font-bold text-sm tracking-wider uppercase">Direct Gest — Sistema de Gestão</p>
              <p className="text-[11px] text-gray-500 mt-0.5">COMPROVANTE DE VENDA NÃO FISCAL</p>
              <p className="text-[10px] text-gray-400 mt-1">{fullYearDate}</p>
              <p className="text-xs font-semibold text-gray-900 mt-1">Pedido: {sale.saleNumber}</p>
              {(sale.sellerName || sale.operatorName) && (
                <p className="text-[10px] text-gray-600 mt-0.5">
                  Vendedor: {sale.sellerName || sale.operatorName}
                </p>
              )}
              {sale.originQuoteNumber && (
                <p className="text-[10px] text-amber-700 font-medium mt-0.5">
                  Origem: Orçamento {sale.originQuoteNumber}
                  {sale.originQuoteCreatorName && ` (Orçado por ${sale.originQuoteCreatorName})`}
                </p>
              )}
            </div>

            {/* Dados do Cliente */}
            <div className="border-b border-gray-200 pb-3 text-[11px] space-y-0.5">
              <p>
                <span className="font-semibold">Cliente:</span> {sale.customerName}
              </p>
              {sale.customerDocument && (
                <p>
                  <span className="font-semibold">CPF/CNPJ:</span> {sale.customerDocument}
                </p>
              )}
              {sale.customerAddress && (
                <p className="truncate">
                  <span className="font-semibold">End:</span> {sale.customerAddress}
                </p>
              )}
            </div>

            {/* Tabela de Itens */}
            <div className="border-b border-gray-200 pb-3">
              <div className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] gap-2 font-bold text-[10px] border-b border-gray-200 pb-1 mb-1">
                <span>ITEM</span>
                <span className="text-right whitespace-nowrap">VALOR UNIT</span>
                <span className="min-w-[2rem] text-center whitespace-nowrap">QTD</span>
                <span className="min-w-[4.5rem] text-right whitespace-nowrap">TOTAL</span>
              </div>
              <div className="space-y-1.5 text-[11px]">
                {sale.items.map((it, idx) => (
                  <div key={it.id} className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] items-start gap-2">
                    <div className="min-w-0 truncate">
                      <span className="text-gray-400 mr-1">{idx + 1}.</span>
                      <span className="font-medium text-gray-900">{it.description}</span>
                      {it.itemType === 'service' && (
                        <span className="ml-1 text-[9px] font-bold text-emerald-700 bg-emerald-50 px-1 py-0.2 rounded">
                          (Serviço)
                        </span>
                      )}
                    </div>
                    <div className="whitespace-nowrap text-right text-gray-600">
                      {formatCurrency(it.unitPrice)}
                    </div>
                    <div className="min-w-[2rem] whitespace-nowrap text-center text-gray-700">
                      {it.quantity}
                    </div>
                    <div className="min-w-[4.5rem] whitespace-nowrap text-right font-semibold text-gray-900">
                      {formatCurrency(it.total)}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Totais & Pagamento */}
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-gray-600">
                <span>Subtotal:</span>
                <span>{formatCurrency(sale.subtotal)}</span>
              </div>
              {Number(sale.productsSubtotal) > 0 && Number(sale.servicesSubtotal) > 0 && (
                <>
                  <div className="flex justify-between text-gray-500 text-[10px] pl-2">
                    <span>• Materiais:</span>
                    <span>{formatCurrency(sale.productsSubtotal || '0.00')}</span>
                  </div>
                  <div className="flex justify-between text-gray-500 text-[10px] pl-2">
                    <span>• Serviços:</span>
                    <span>{formatCurrency(sale.servicesSubtotal || '0.00')}</span>
                  </div>
                </>
              )}
              {Number(sale.discount) > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Desconto:</span>
                  <span>- {formatCurrency(sale.discount)}</span>
                </div>
              )}
              {(() => {
                const effectiveTotal =
                  sale.cardFee?.feePassThroughMode === 'pass_to_customer' && sale.cardFee.chargedAmount
                    ? Number(sale.cardFee.chargedAmount)
                    : Number(sale.total)
                const installmentCount =
                  sale.paymentMethod === 'credit_card'
                    ? (sale.installments ?? sale.cardFee?.installments ?? 1)
                    : 1
                const installmentValue =
                  installmentCount >= 2
                    ? (sale.installmentAmount ? Number(sale.installmentAmount) : effectiveTotal / installmentCount)
                    : 0

                return (
                  <>
                    <div className="flex justify-between border-t border-gray-200 pt-1.5 text-sm font-bold text-gray-900">
                      <span>TOTAL PAGO:</span>
                      <span className="text-base text-blue-700">{formatCurrency(effectiveTotal)}</span>
                    </div>
                    <div className="flex justify-between text-[11px] text-gray-500 pt-1">
                      <span>Forma de Pagamento:</span>
                      <span className="font-semibold text-gray-800">
                        {PAYMENT_METHOD_LABELS[sale.paymentMethod]}
                      </span>
                    </div>
                    {installmentCount >= 2 && installmentValue > 0 && (
                      <div className="flex justify-between text-[11px] text-gray-600">
                        <span>Parcelamento:</span>
                        <span className="font-bold text-gray-900">
                          {installmentCount}x de {formatCurrency(installmentValue)}
                        </span>
                      </div>
                    )}
                  </>
                )
              })()}
            </div>

            {/* Seção Fiscal NFC-e (Se emitida) */}
            {sale.fiscalInvoice && (
              <div className="border-t-2 border-dashed border-gray-300 pt-3 text-center space-y-2">
                <div className="flex items-center justify-center gap-1.5 text-emerald-700 font-bold text-[11px]">
                  <QrCode className="h-4 w-4" />
                  <span>NFC-e EMITIDA E AUTORIZADA</span>
                </div>
                <p className="text-[10px] text-gray-500">
                  Protocolo: {sale.fiscalInvoice.protocol} · Série: {sale.fiscalInvoice.series} · Nº: {sale.fiscalInvoice.number}
                </p>
                <div className="rounded bg-gray-100 p-2 break-all text-[9px] text-gray-600">
                  <p className="font-semibold text-gray-700 mb-0.5">Chave de Acesso:</p>
                  {sale.fiscalInvoice.accessKey}
                </div>
                <p className="text-[10px] text-gray-400">Consulte pela Chave de Acesso no portal da SEFAZ</p>
              </div>
            )}

            {/* Rodapé */}
            <div className="text-center pt-2 text-[10px] text-gray-400">
              <p>Obrigado pela preferência!</p>
              <p className="mt-0.5">Volte sempre!</p>
            </div>
          </div>
        </div>

        {/* Barra rápida para informar número do WhatsApp quando o cliente não possui telefone cadastrado */}
        {showWhatsAppInput && (
          <div className="border-t border-emerald-100 bg-emerald-50/70 px-4 py-3 print:hidden">
            <label className="block text-[11px] font-semibold text-emerald-900 mb-1.5">
              WhatsApp do cliente (opcional — deixe em branco para escolher o contato no WhatsApp)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="tel"
                autoFocus
                value={whatsAppPhone}
                onChange={(e) => setWhatsAppPhone(formatPhoneNumber(e.target.value))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    openWhatsAppReceipt(whatsAppPhone)
                  }
                }}
                placeholder="(00) 00000-0000"
                className="flex-1 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs text-gray-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
              <Button
                type="button"
                size="sm"
                onClick={() => openWhatsAppReceipt(whatsAppPhone)}
                className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
              >
                <Send className="h-3.5 w-3.5" />
                Enviar
              </Button>
            </div>
          </div>
        )}

        {/* Rodapé com Ações */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 bg-gray-50 p-4 print:hidden">
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              [Esc] Fechar
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleWhatsAppButtonClick}
              className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
              title="Enviar comprovante de venda via WhatsApp"
            >
              <MessageCircle className="h-4 w-4" />
              Enviar via WhatsApp
            </Button>
          </div>
          <Button type="button" size="sm" onClick={handlePrint} className="gap-2">
            <Printer className="h-4 w-4" />
            [Enter] Imprimir Comprovante
          </Button>
        </div>
      </div>
    </div>
  )
}
