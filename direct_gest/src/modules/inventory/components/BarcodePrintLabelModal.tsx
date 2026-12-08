import { useState } from 'react'
import { Printer, X } from 'lucide-react'
import { Button } from '@shared/components/ui/Button'
import { BarcodeSvg } from './BarcodeSvg'

interface BarcodePrintLabelModalProps {
  open: boolean
  barcode: string
  productName: string
  onClose: () => void
}

/**
 * Modal for previewing and printing product barcode labels (Code 128).
 */
export function BarcodePrintLabelModal({
  open,
  barcode,
  productName,
  onClose,
}: BarcodePrintLabelModalProps) {
  const [quantity, setQuantity] = useState(1)
  const [showProductName, setShowProductName] = useState(true)

  if (!open || !barcode.trim()) return null

  const safeQuantity = Math.min(Math.max(1, quantity), 40)
  const displayName = productName.trim() || 'Produto sem nome'
  const labels = Array.from({ length: safeQuantity }, (_, index) => index)

  return (
    <div className="barcode-print-modal-root fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto print:static print:inset-auto print:block print:bg-white print:p-0">
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 8mm;
          }
          body #root main > div > *:not(.barcode-print-modal-root) {
            display: none !important;
          }
        }
      `}</style>

      <div className="w-full max-w-2xl rounded-2xl border border-gray-200 bg-white text-gray-900 shadow-2xl max-h-[90vh] flex flex-col print:max-w-none print:max-h-none print:shadow-none print:border-none">
        <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4 print:hidden">
          <div>
            <h3 className="text-base font-bold text-gray-900">
              Imprimir Etiqueta de Código de Barras
            </h3>
            <p className="text-xs text-gray-500">
              Padrão Code 128 — pronto para leitura por leitores ópticos e USB.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => {
                window.print()
              }}
              className="gap-1.5"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              Imprimir
            </Button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
              aria-label="Fechar impressão de etiqueta"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 border-b border-gray-100 bg-gray-50 px-6 py-3 text-sm print:hidden">
          <label className="flex items-center gap-2 text-gray-700">
            <span className="font-medium">Quantidade de etiquetas:</span>
            <input
              type="number"
              min={1}
              max={40}
              value={safeQuantity}
              onChange={(event) => {
                setQuantity(Number(event.target.value) || 1)
              }}
              className="w-20 rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-sm text-gray-900 focus:border-blue-500 focus:outline-none"
            />
          </label>
          <label className="flex items-center gap-2 text-gray-700 cursor-pointer">
            <input
              type="checkbox"
              checked={showProductName}
              onChange={(event) => {
                setShowProductName(event.target.checked)
              }}
              className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
            />
            Exibir nome do produto na etiqueta
          </label>
        </div>

        <div className="overflow-y-auto p-6 print:overflow-visible print:p-0">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 print:grid-cols-3 print:gap-3">
            {labels.map((labelIndex) => (
              <div
                key={labelIndex}
                className="flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-300 bg-white p-3 text-center break-inside-avoid print:border-gray-400 print:rounded-none"
              >
                {showProductName && (
                  <p className="mb-1.5 line-clamp-2 max-w-full text-xs font-semibold text-gray-900">
                    {displayName}
                  </p>
                )}
                <BarcodeSvg value={barcode.trim()} height={48} showText />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
