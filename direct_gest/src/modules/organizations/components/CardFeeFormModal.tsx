import { useEffect, useState, type FormEvent } from 'react'
import { X } from 'lucide-react'
import { Button } from '@shared/components/ui/Button'
import { Input } from '@shared/components/ui/Input'
import { Select } from '@shared/components/ui/Select'
import { MoneyInput } from '@shared/components/ui/MoneyInput'
import { Switch } from '@shared/components/ui/Switch'
import {
  CARD_BRAND_OPTIONS,
  CARD_MODALITY_OPTIONS,
  SETTLEMENT_TERM_OPTIONS,
  validateCardFeeInput,
  type CardBrand,
  type CardModality,
  type CardOperator,
  type CardOperatorFee,
  type SettlementTermPreset,
} from '../domain/card-fees'

interface CardFeeFormModalProps {
  isOpen: boolean
  fee: CardOperatorFee | null
  operators: CardOperator[]
  existingFees: CardOperatorFee[]
  isSaving: boolean
  error: string | null
  onClose: () => void
  onSubmit: (data: {
    operatorId: string
    brand: CardBrand
    modality: CardModality
    installments: number
    percentageFee: string
    fixedFee: string
    settlementTerm: SettlementTermPreset
    settlementDays: number
    validFrom: string
    validUntil: string | null
    isActive: boolean
  }) => Promise<void>
}

export function CardFeeFormModal({
  isOpen,
  fee,
  operators,
  existingFees,
  isSaving,
  error,
  onClose,
  onSubmit,
}: CardFeeFormModalProps) {
  const today = new Date().toISOString().slice(0, 10)
  const activeOperators = operators.filter((op) => op.isActive || op.id === fee?.operatorId)

  const [operatorId, setOperatorId] = useState('')
  const [brand, setBrand] = useState<CardBrand>('all')
  const [modality, setModality] = useState<CardModality>('credit_cash')
  const [installments, setInstallments] = useState(1)
  const [percentageFee, setPercentageFee] = useState('')
  const [fixedFee, setFixedFee] = useState('0.00')
  const [settlementTerm, setSettlementTerm] = useState<SettlementTermPreset>('30_days')
  const [settlementDays, setSettlementDays] = useState(30)
  const [validFrom, setValidFrom] = useState(today)
  const [validUntil, setValidUntil] = useState('')
  const [isActive, setIsActive] = useState(true)
  const [localError, setLocalError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen) return
    setLocalError(null)
    if (fee) {
      setOperatorId(fee.operatorId)
      setBrand(fee.brand)
      setModality(fee.modality)
      setInstallments(fee.installments)
      setPercentageFee(Number(fee.percentageFee).toFixed(2))
      setFixedFee(Number(fee.fixedFee).toFixed(2))
      const preset = SETTLEMENT_TERM_OPTIONS.some((o) => o.value === fee.settlementTerm)
        ? (fee.settlementTerm as SettlementTermPreset)
        : 'custom'
      setSettlementTerm(preset)
      setSettlementDays(fee.settlementDays)
      setValidFrom(fee.validFrom)
      setValidUntil(fee.validUntil ?? '')
      setIsActive(fee.isActive)
    } else {
      const firstActiveOp = operators.find((o) => o.isActive)
      setOperatorId(firstActiveOp?.id ?? '')
      setBrand('all')
      setModality('credit_cash')
      setInstallments(1)
      setPercentageFee('')
      setFixedFee('0.00')
      setSettlementTerm('30_days')
      setSettlementDays(30)
      setValidFrom(today)
      setValidUntil('')
      setIsActive(true)
    }
  }, [isOpen, fee, operators, today])

  if (!isOpen) return null

  const handleModalityChange = (nextModality: CardModality) => {
    setModality(nextModality)
    if (nextModality === 'debit' || nextModality === 'credit_cash') {
      setInstallments(1)
    } else if (installments === 1) {
      setInstallments(0)
    }
  }

  const handleSettlementDaysChange = (rawValue: string) => {
    const parsed = rawValue === '' ? 0 : Math.max(0, Math.min(365, Math.floor(Number(rawValue) || 0)))
    setSettlementDays(parsed)
    const matchingPreset = SETTLEMENT_TERM_OPTIONS.find(
      (o) => o.value !== 'custom' && o.days === parsed,
    )
    setSettlementTerm(matchingPreset ? matchingPreset.value : 'custom')
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const selectedOp = operators.find((o) => o.id === operatorId)
    const validationError = validateCardFeeInput(
      {
        operatorId,
        brand,
        modality,
        installments: modality === 'credit_installment' ? installments : 1,
        percentageFee,
        fixedFee,
        settlementTerm,
        settlementDays,
        validFrom,
        validUntil: validUntil || null,
        isActive,
      },
      existingFees,
      fee?.id,
      selectedOp?.isActive ?? false,
    )

    if (validationError) {
      setLocalError(validationError)
      return
    }

    setLocalError(null)
    await onSubmit({
      operatorId,
      brand,
      modality,
      installments: modality === 'credit_installment' ? installments : 1,
      percentageFee,
      fixedFee: fixedFee || '0.00',
      settlementTerm,
      settlementDays,
      validFrom,
      validUntil: validUntil || null,
      isActive,
    })
  }

  const displayedError = localError || error

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-gray-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h3 className="text-base font-bold text-gray-900 dark:text-white">
              {fee ? 'Editar Taxa de Cartão' : 'Cadastrar Taxa de Cartão'}
            </h3>
            <p className="text-xs text-gray-500 dark:text-slate-400">
              Alterações não modificam retroativamente vendas já finalizadas.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-5">
          {displayedError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-medium text-red-700">
              {displayedError}
            </div>
          )}

          {/* Identificação */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400">
              Identificação
            </h4>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Select
                label="Operadora *"
                value={operatorId}
                onChange={(e) => setOperatorId(e.target.value)}
                required
                options={[
                  { value: '', label: 'Selecione a operadora...' },
                  ...activeOperators.map((op) => ({
                    value: op.id,
                    label: op.isActive ? op.name : `${op.name} (Inativa)`,
                  })),
                ]}
              />

              <Select
                label="Bandeira *"
                value={brand}
                onChange={(e) => setBrand(e.target.value as CardBrand)}
                options={CARD_BRAND_OPTIONS}
                helperText='Use "Todas as bandeiras" como condição padrão.'
              />

              <Select
                label="Modalidade *"
                value={modality}
                onChange={(e) => handleModalityChange(e.target.value as CardModality)}
                options={CARD_MODALITY_OPTIONS}
              />

              {modality === 'credit_installment' ? (
                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-gray-700 dark:text-slate-300">
                    Quantidade de parcelas *
                  </label>
                  <div className="flex items-center gap-2">
                    <select
                      value={installments === 0 ? '0' : installments <= 12 ? String(installments) : 'custom'}
                      onChange={(e) => {
                        const val = e.target.value
                        if (val === 'custom') {
                          setInstallments(13)
                        } else {
                          setInstallments(Number(val))
                        }
                      }}
                      className="h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                      <option value="0">Todas as parcelas</option>
                      {Array.from({ length: 12 }, (_, idx) => idx + 1).map((n) => (
                        <option key={n} value={n}>
                          {n}x
                        </option>
                      ))}
                      <option value="custom">Acima de 12x</option>
                    </select>
                    {installments > 12 && (
                      <input
                        type="number"
                        min={13}
                        max={48}
                        value={installments}
                        onChange={(e) => setInstallments(Math.max(1, Number(e.target.value) || 1))}
                        className="h-10 w-24 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                    )}
                  </div>
                </div>
              ) : (
                <Input
                  label="Parcelamento"
                  value={modality === 'debit' ? 'À vista (Débito)' : '1x (À vista)'}
                  disabled
                />
              )}
            </div>
          </div>

          {/* Informações financeiras */}
          <div className="space-y-3 border-t border-gray-100 pt-4 dark:border-slate-800">
            <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400">
              Informações Financeiras e Tempo de Compensação
            </h4>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label="Taxa percentual (%) *"
                type="number"
                step="0.01"
                min="0"
                max="99.99"
                placeholder="Ex.: 3.50"
                value={percentageFee}
                onChange={(e) => setPercentageFee(e.target.value)}
                required
              />

              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-gray-700 dark:text-slate-300">
                  Taxa fixa (R$) (opcional)
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-gray-500">
                    R$
                  </span>
                  <MoneyInput
                    value={fixedFee}
                    onChange={(e) => setFixedFee(e.target.value || '0.00')}
                    className="flex h-10 w-full rounded-lg border border-gray-300 bg-white pl-9 pr-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-3.5 space-y-2.5 dark:border-indigo-900/40 dark:bg-indigo-950/20">
              <Input
                label="Tempo de compensação (dias) *"
                type="number"
                min={0}
                max={365}
                placeholder="Ex.: 0 (na hora), 1, 14, 30"
                value={settlementDays}
                onChange={(e) => handleSettlementDaysChange(e.target.value)}
                required
              />
              <p className="text-xs text-indigo-700/85 dark:text-indigo-300/85">
                {settlementDays === 0
                  ? 'Compensação imediata: o valor entra na hora no Saldo em Conta do Gerenciamento de Caixa.'
                  : `Vendas com esta taxa aguardarão ${settlementDays} ${settlementDays === 1 ? 'dia' : 'dias'} em "Saldo Futuro" e entrarão automaticamente no "Saldo em Conta" após a compensação.`}
              </p>
            </div>
          </div>

          {/* Vigência */}
          <div className="space-y-3 border-t border-gray-100 pt-4 dark:border-slate-800">
            <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400">
              Vigência
            </h4>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label="Data inicial *"
                type="date"
                value={validFrom}
                onChange={(e) => setValidFrom(e.target.value)}
                required
              />

              <Input
                label="Data final (opcional)"
                type="date"
                value={validUntil}
                min={validFrom}
                onChange={(e) => setValidUntil(e.target.value)}
                helperText="Deixe em branco para vigência por tempo indeterminado."
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border border-gray-200 bg-gray-50 px-3.5 py-2.5 dark:border-slate-700 dark:bg-slate-800/60">
              <div>
                <span className="block text-sm font-medium text-gray-900 dark:text-white">
                  Taxa ativa
                </span>
                <span className="block text-xs text-gray-500 dark:text-slate-400">
                  Somente taxas ativas são consideradas nos cálculos e simulações.
                </span>
              </div>
              <Switch checked={isActive} onCheckedChange={setIsActive} />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-gray-100 pt-4 dark:border-slate-800">
            <Button type="button" variant="secondary" onClick={onClose} disabled={isSaving}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? 'Salvando...' : fee ? 'Salvar alterações' : 'Cadastrar taxa'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
