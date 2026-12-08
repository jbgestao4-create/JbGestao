import { useState } from 'react'
import { CheckCircle2, CreditCard, X } from 'lucide-react'
import { Button } from '@shared/components/ui/Button'
import {
  CardFeeCheckoutPanel,
  type CardFeeCheckoutSelection,
} from './CardFeeCheckoutPanel'

export type { CardFeeCheckoutSelection }

interface CardFeeCheckoutModalProps {
  isOpen: boolean
  organizationId: string
  paymentMethod: 'credit_card' | 'debit_card'
  saleAmount: number
  isSubmitting?: boolean
  onClose: () => void
  onConfirm: (selection: CardFeeCheckoutSelection) => void | Promise<void>
}

export function CardFeeCheckoutModal({
  isOpen,
  organizationId,
  paymentMethod,
  saleAmount,
  isSubmitting = false,
  onClose,
  onConfirm,
}: CardFeeCheckoutModalProps) {
  const [selection, setSelection] = useState<CardFeeCheckoutSelection | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl border border-gray-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
              <CreditCard className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-gray-900 dark:text-white">
                Informações do Cartão ({paymentMethod === 'debit_card' ? 'Débito' : 'Crédito'})
              </h3>
              <p className="text-xs text-gray-500 dark:text-slate-400">
                Cálculo automático conforme taxas em Configurações da Organização.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5">
          <CardFeeCheckoutPanel
            organizationId={organizationId}
            paymentMethod={paymentMethod}
            saleAmount={saleAmount}
            onChange={setSelection}
            onLoadingChange={setIsLoading}
          />
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-gray-200 px-5 py-4 dark:border-slate-800">
          <Button type="button" variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Voltar
          </Button>
          <Button
            type="button"
            onClick={() => selection && void onConfirm(selection)}
            disabled={isLoading || isSubmitting || !selection}
            className="bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            <CheckCircle2 className="mr-1.5 h-4 w-4" />
            {isSubmitting ? 'Finalizando...' : 'Confirmar e Finalizar Venda'}
          </Button>
        </div>
      </div>
    </div>
  )
}
