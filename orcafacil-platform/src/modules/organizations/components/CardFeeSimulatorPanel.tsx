import { useEffect, useMemo, useState } from 'react'
import { Calculator, Info, AlertCircle } from 'lucide-react'
import { Card, CardContent, CardHeader } from '@shared/components/ui/Card'
import { Select } from '@shared/components/ui/Select'
import { MoneyInput } from '@shared/components/ui/MoneyInput'
import { Badge } from '@shared/components/ui/Badge'
import { formatCurrency } from '@shared/utils/monetary'
import { CardFeeFormulaHelpButton } from './CardFeeFormulaHelpButton'
import {
  CARD_BRAND_LABELS,
  CARD_BRAND_OPTIONS,
  CARD_MODALITY_OPTIONS,
  PASS_THROUGH_MODE_LABELS,
  calculateCardFeeSimulation,
  formatSettlementTerm,
  resolveApplicableCardFee,
  type CardBrand,
  type CardModality,
  type CardOperator,
  type CardOperatorFee,
  type FeePassThroughMode,
} from '../domain/card-fees'

interface CardFeeSimulatorPanelProps {
  operators: CardOperator[]
  fees: CardOperatorFee[]
  defaultPassThroughMode: FeePassThroughMode
}

export function CardFeeSimulatorPanel({
  operators,
  fees,
  defaultPassThroughMode,
}: CardFeeSimulatorPanelProps) {
  const activeOperators = useMemo(() => operators.filter((o) => o.isActive), [operators])

  const [operatorId, setOperatorId] = useState('')
  const [brand, setBrand] = useState<CardBrand>('visa')
  const [modality, setModality] = useState<CardModality>('credit_cash')
  const [installments, setInstallments] = useState(1)
  const [saleAmountInput, setSaleAmountInput] = useState('1000.00')
  const [passThroughMode, setPassThroughMode] = useState<FeePassThroughMode>(defaultPassThroughMode)

  useEffect(() => {
    setPassThroughMode(defaultPassThroughMode)
  }, [defaultPassThroughMode])

  useEffect(() => {
    if (!operatorId && activeOperators.length > 0) {
      setOperatorId(activeOperators[0].id)
    }
  }, [operatorId, activeOperators])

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
    if (!resolved) return null
    const amount = Number(saleAmountInput)
    if (!Number.isFinite(amount) || amount <= 0) return null
    try {
      return calculateCardFeeSimulation({
        fee: resolved.fee,
        usedFallbackAllBrands: resolved.usedFallbackAllBrands,
        saleAmount: amount,
        passThroughMode,
      })
    } catch {
      return null
    }
  }, [resolved, saleAmountInput, passThroughMode])

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <Card className="lg:col-span-6">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Calculator className="h-4 w-4 text-[var(--theme-primary,#F5820D)]" />
            <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
              Dados da Simulação
            </h3>
          </div>
          <p className="text-xs text-gray-500 dark:text-slate-400">
            Informe os dados da venda para localizar automaticamente a taxa vigente.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <Select
            label="Operadora"
            value={operatorId}
            onChange={(e) => setOperatorId(e.target.value)}
            options={[
              { value: '', label: 'Selecione uma operadora...' },
              ...activeOperators.map((op) => ({ value: op.id, label: op.name })),
            ]}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              label="Bandeira"
              value={brand}
              onChange={(e) => setBrand(e.target.value as CardBrand)}
              options={CARD_BRAND_OPTIONS}
            />

            <Select
              label="Modalidade"
              value={modality}
              onChange={(e) => {
                const next = e.target.value as CardModality
                setModality(next)
                if (next !== 'credit_installment') {
                  setInstallments(1)
                } else if (installments < 2) {
                  setInstallments(2)
                }
              }}
              options={CARD_MODALITY_OPTIONS}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {modality === 'credit_installment' ? (
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-gray-700 dark:text-slate-300">
                  Quantidade de parcelas
                </label>
                <div className="flex items-center gap-2">
                  <select
                    value={installments <= 12 ? String(installments) : 'custom'}
                    onChange={(e) => {
                      const val = e.target.value
                      setInstallments(val === 'custom' ? 13 : Number(val))
                    }}
                    className="h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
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
                      className="h-10 w-20 rounded-lg border border-gray-300 bg-white px-2.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-gray-700 dark:text-slate-300">
                  Parcelamento
                </label>
                <div className="flex h-10 items-center rounded-lg border border-gray-200 bg-gray-50 px-3 text-sm text-gray-500 dark:border-slate-700 dark:bg-slate-800/50">
                  {modality === 'debit' ? 'À vista (Débito)' : '1x (À vista)'}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-gray-700 dark:text-slate-300">
                {passThroughMode === 'pass_to_customer'
                  ? 'Valor líquido desejado (R$)'
                  : 'Valor da venda (R$)'}
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-gray-500">
                  R$
                </span>
                <MoneyInput
                  value={saleAmountInput}
                  onChange={(e) => setSaleAmountInput(e.target.value)}
                  className="flex h-10 w-full rounded-lg border border-gray-300 bg-white pl-9 pr-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>
          </div>

          <Select
            label="Modo de cálculo na simulação"
            value={passThroughMode}
            onChange={(e) => setPassThroughMode(e.target.value as FeePassThroughMode)}
            options={[
              {
                value: 'merchant_absorbs',
                label: PASS_THROUGH_MODE_LABELS.merchant_absorbs,
              },
              {
                value: 'pass_to_customer',
                label: PASS_THROUGH_MODE_LABELS.pass_to_customer,
              },
            ]}
          />
        </CardContent>
      </Card>

      <Card className="lg:col-span-6">
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
                Resultado Estimado
              </h3>
              <CardFeeFormulaHelpButton mode={passThroughMode} label="Como calculamos?" />
            </div>
            {resolved && (
              <Badge variant="info">
                {resolved.usedFallbackAllBrands
                  ? 'Padrão: Todas as bandeiras'
                  : `Específica: ${CARD_BRAND_LABELS[resolved.fee.brand]}`}
              </Badge>
            )}
          </div>
          <p className="text-xs text-gray-500 dark:text-slate-400">
            Valores calculados com base na taxa vigente cadastrada para a condição selecionada.
          </p>
        </CardHeader>
        <CardContent>
          {!operatorId ? (
            <div className="flex items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 p-4 text-xs text-gray-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
              <Info className="h-4 w-4 shrink-0 text-blue-500" />
              Cadastre ou selecione uma operadora ativa para simular os custos.
            </div>
          ) : !resolved ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold">Nenhuma taxa vigente encontrada</p>
                <p className="mt-0.5">
                  Não há taxa ativa vigente hoje para esta operadora, bandeira (ou padrão &quot;Todas as
                  bandeiras&quot;), modalidade e parcelamento.
                </p>
              </div>
            </div>
          ) : !simulation ? (
            <div className="flex items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 p-4 text-xs text-gray-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
              <Info className="h-4 w-4 shrink-0 text-blue-500" />
              Informe um valor de venda maior que zero para visualizar a simulação.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 space-y-2.5 dark:border-slate-800 dark:bg-slate-800/40">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-600 dark:text-slate-400">
                    {passThroughMode === 'pass_to_customer'
                      ? 'Valor bruto cobrado do cliente'
                      : 'Valor bruto da venda'}
                  </span>
                  <span className="font-semibold text-gray-900 dark:text-white">
                    {formatCurrency(simulation.chargedAmount)}
                  </span>
                </div>

                {passThroughMode === 'pass_to_customer' && (
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-blue-600 dark:text-blue-400">
                      Acréscimo repassado ao cliente
                    </span>
                    <span className="font-semibold text-blue-600 dark:text-blue-400">
                      + {formatCurrency(simulation.customerSurcharge)}
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-600 dark:text-slate-400">
                    Taxa percentual aplicada ({simulation.percentageFee.replace('.', ',')}%)
                  </span>
                  <span className="font-medium text-red-600">
                    - {formatCurrency(simulation.percentageFeeAmount)}
                  </span>
                </div>

                {Number(simulation.fixedFeeAmount) > 0 && (
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-600 dark:text-slate-400">Taxa fixa da operadora</span>
                    <span className="font-medium text-red-600">
                      - {formatCurrency(simulation.fixedFeeAmount)}
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between border-t border-gray-200 pt-2.5 text-sm dark:border-slate-700">
                  <span className="font-medium text-gray-700 dark:text-slate-300">
                    Valor total descontado (taxa)
                  </span>
                  <span className="font-semibold text-red-600">
                    {formatCurrency(simulation.totalFeeAmount)}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3.5 dark:border-emerald-900/50 dark:bg-emerald-950/30">
                <div>
                  <span className="block text-xs font-medium text-emerald-700 dark:text-emerald-300">
                    Valor líquido estimado a receber
                  </span>
                  <span className="block text-[11px] text-emerald-600/90 dark:text-emerald-400">
                    Prazo de recebimento:{' '}
                    {formatSettlementTerm(
                      simulation.fee.settlementTerm,
                      simulation.fee.settlementDays,
                    )}
                  </span>
                </div>
                <span className="text-xl font-bold text-emerald-700 dark:text-emerald-300">
                  {formatCurrency(simulation.netAmount)}
                </span>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
