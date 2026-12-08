import { useEffect, useMemo, useState } from 'react'
import { AlertCircle, Info } from 'lucide-react'
import { Select } from '@shared/components/ui/Select'
import { Badge } from '@shared/components/ui/Badge'
import { formatCurrency } from '@shared/utils/monetary'
import {
  CARD_BRAND_LABELS,
  CARD_BRAND_OPTIONS,
  PASS_THROUGH_MODE_LABELS,
  calculateCardFeeSimulation,
  formatSettlementTerm,
  resolveApplicableCardFee,
  type CardBrand,
  type CardModality,
  type CardOperator,
  type CardOperatorFee,
  type CardFeeSimulationResult,
  type FeePassThroughMode,
} from '@modules/organizations/domain/card-fees'
import { cardFeesService } from '@modules/organizations/services/card-fees.service'
import { CardFeeFormulaHelpButton } from '@modules/organizations/components/CardFeeFormulaHelpButton'

export interface CardFeeCheckoutSelection {
  operatorId: string | null
  operatorName: string
  brand: CardBrand
  modality: CardModality
  installments: number
  passThroughMode: FeePassThroughMode
  simulation: CardFeeSimulationResult | null
  fee: CardOperatorFee | null
}

interface CardFeeCheckoutPanelProps {
  organizationId: string
  paymentMethod: 'credit_card' | 'debit_card'
  saleAmount: number
  onChange: (selection: CardFeeCheckoutSelection) => void
  onLoadingChange?: (isLoading: boolean) => void
}

export function CardFeeCheckoutPanel({
  organizationId,
  paymentMethod,
  saleAmount,
  onChange,
  onLoadingChange,
}: CardFeeCheckoutPanelProps) {
  const [operators, setOperators] = useState<CardOperator[]>([])
  const [fees, setFees] = useState<CardOperatorFee[]>([])
  const [passThroughMode, setPassThroughMode] = useState<FeePassThroughMode>('merchant_absorbs')
  const [isLoading, setIsLoading] = useState(true)

  const [operatorId, setOperatorId] = useState('')
  const [brand, setBrand] = useState<CardBrand>('visa')
  const [modality, setModality] = useState<CardModality>(
    paymentMethod === 'debit_card' ? 'debit' : 'credit_cash',
  )
  const [installments, setInstallments] = useState(1)

  useEffect(() => {
    setModality(paymentMethod === 'debit_card' ? 'debit' : 'credit_cash')
    setInstallments(1)
  }, [paymentMethod])

  useEffect(() => {
    if (!organizationId) return
    let active = true

    const load = async () => {
      setIsLoading(true)
      onLoadingChange?.(true)
      const [opsRes, feesRes, settingsRes] = await Promise.all([
        cardFeesService.listOperators(organizationId),
        cardFeesService.listFees(organizationId),
        cardFeesService.getSettings(organizationId),
      ])

      if (!active) return

      const loadedOps = opsRes.success && opsRes.data ? opsRes.data.filter((o) => o.isActive) : []
      setOperators(loadedOps)
      setOperatorId((prev) =>
        prev && loadedOps.some((o) => o.id === prev) ? prev : (loadedOps[0]?.id ?? ''),
      )

      if (feesRes.success && feesRes.data) setFees(feesRes.data)
      if (settingsRes.success && settingsRes.data) {
        setPassThroughMode(settingsRes.data.feePassThroughMode)
      }
      setIsLoading(false)
      onLoadingChange?.(false)
    }

    void load()
    return () => {
      active = false
    }
  }, [organizationId, onLoadingChange])

  const resolved = useMemo(() => {
    if (!operatorId) return null
    return resolveApplicableCardFee(fees, {
      operatorId,
      brand,
      modality,
      installments: modality === 'credit_installment' ? installments : 1,
    })
  }, [fees, operatorId, brand, modality, installments])

  const simulation = useMemo(() => {
    if (!resolved || saleAmount <= 0) return null
    try {
      return calculateCardFeeSimulation({
        fee: resolved.fee,
        usedFallbackAllBrands: resolved.usedFallbackAllBrands,
        saleAmount,
        passThroughMode,
      })
    } catch {
      return null
    }
  }, [resolved, saleAmount, passThroughMode])

  const selectedOperator = operators.find((o) => o.id === operatorId) ?? null

  useEffect(() => {
    onChange({
      operatorId: selectedOperator?.id ?? null,
      operatorName: selectedOperator?.name ?? 'Não informada',
      brand,
      modality,
      installments: modality === 'credit_installment' ? installments : 1,
      passThroughMode,
      simulation,
      fee: resolved?.fee ?? null,
    })
  }, [selectedOperator, brand, modality, installments, passThroughMode, simulation, resolved, onChange])

  if (isLoading) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-6 text-center text-xs text-slate-500">
        Carregando operadoras e taxas cadastradas...
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
          Informações do Cartão e Taxa
        </span>
        <CardFeeFormulaHelpButton mode={passThroughMode} label="Como calculamos?" />
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <Select
          label="Operadora do Cartão"
          value={operatorId}
          onChange={(e) => setOperatorId(e.target.value)}
          options={[
            { value: '', label: operators.length ? 'Selecione...' : 'Nenhuma operadora ativa' },
            ...operators.map((op) => ({ value: op.id, label: op.name })),
          ]}
        />

        <Select
          label="Bandeira"
          value={brand}
          onChange={(e) => setBrand(e.target.value as CardBrand)}
          options={CARD_BRAND_OPTIONS}
        />
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {paymentMethod === 'debit_card' ? (
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-gray-700 dark:text-slate-300">
              Modalidade
            </label>
            <div className="flex h-10 items-center rounded-lg border border-gray-200 bg-white px-3 text-sm font-medium text-gray-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
              Débito (À vista)
            </div>
          </div>
        ) : (
          <Select
            label="Modalidade do Crédito"
            value={modality}
            onChange={(e) => {
              const next = e.target.value as CardModality
              setModality(next)
              if (next === 'credit_cash') {
                setInstallments(1)
              } else if (installments < 2) {
                setInstallments(2)
              }
            }}
            options={[
              { value: 'credit_cash', label: 'Crédito à vista (1x)' },
              { value: 'credit_installment', label: 'Crédito parcelado' },
            ]}
          />
        )}

        {modality === 'credit_installment' ? (
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-gray-700 dark:text-slate-300">
              Parcelas
            </label>
            <div className="flex items-center gap-2">
              <select
                value={installments <= 12 ? String(installments) : 'custom'}
                onChange={(e) => {
                  const val = e.target.value
                  setInstallments(val === 'custom' ? 13 : Number(val))
                }}
                className="h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                {Array.from({ length: 11 }, (_, idx) => idx + 2).map((n) => (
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
                  onChange={(e) => setInstallments(Math.max(2, Number(e.target.value) || 2))}
                  className="h-10 w-20 rounded-lg border border-gray-300 bg-white px-2.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-gray-700 dark:text-slate-300">
              Parcelamento
            </label>
            <div className="flex h-10 items-center rounded-lg border border-gray-200 bg-white px-3 text-sm text-gray-500 dark:border-slate-700 dark:bg-slate-900">
              1x (À vista)
            </div>
          </div>
        )}
      </div>

      {!operatorId ? (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Nenhuma operadora ativa cadastrada. Você pode finalizar normalmente ou configurar em{' '}
            <strong>Configurações da Organização → Taxas de Cartão</strong>.
          </span>
        </div>
      ) : !simulation || !resolved ? (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Não há taxa ativa vigente para {selectedOperator?.name} • {CARD_BRAND_LABELS[brand]} •{' '}
            {modality === 'credit_installment' ? `${installments}x` : '1x'}. Você ainda pode
            confirmar a venda sem cálculo automático.
          </span>
        </div>
      ) : (
        <div className="space-y-2 rounded-xl border border-gray-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-gray-700 dark:text-slate-300">
              {PASS_THROUGH_MODE_LABELS[passThroughMode]}
            </span>
            <Badge variant="info">
              {resolved.usedFallbackAllBrands
                ? 'Padrão: Todas as bandeiras'
                : `Específica: ${CARD_BRAND_LABELS[resolved.fee.brand]}`}
            </Badge>
          </div>

          <div className="space-y-1 text-xs">
            <div className="flex justify-between">
              <span className="text-gray-600 dark:text-slate-400">
                {passThroughMode === 'pass_to_customer'
                  ? 'Valor a cobrar do cliente (com repasse)'
                  : 'Valor bruto da venda'}
              </span>
              <span className="font-bold text-gray-900 dark:text-white">
                {formatCurrency(simulation.chargedAmount)}
              </span>
            </div>

            {passThroughMode === 'pass_to_customer' && (
              <div className="flex justify-between text-blue-600 dark:text-blue-400">
                <span>Acréscimo repassado ao cliente</span>
                <span className="font-semibold">
                  + {formatCurrency(simulation.customerSurcharge)}
                </span>
              </div>
            )}

            <div className="flex justify-between">
              <span className="text-gray-600 dark:text-slate-400">
                Taxa ({simulation.percentageFee.replace('.', ',')}%)
                {Number(simulation.fixedFeeAmount) > 0 &&
                  ` + fixa ${formatCurrency(simulation.fixedFeeAmount)}`}
              </span>
              <span className="font-semibold text-red-600">
                - {formatCurrency(simulation.totalFeeAmount)}
              </span>
            </div>

            <div className="flex justify-between border-t border-gray-100 pt-1.5 dark:border-slate-800">
              <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                Valor líquido estimado (
                {formatSettlementTerm(resolved.fee.settlementTerm, resolved.fee.settlementDays)})
              </span>
              <span className="text-sm font-bold text-emerald-700 dark:text-emerald-300">
                {formatCurrency(simulation.netAmount)}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
