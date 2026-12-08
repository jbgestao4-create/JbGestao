import { History } from 'lucide-react'
import { Card, CardContent, CardHeader } from '@shared/components/ui/Card'
import { Badge } from '@shared/components/ui/Badge'
import { formatCurrency } from '@shared/utils/monetary'
import {
  CARD_BRAND_LABELS,
  CARD_MODALITY_LABELS,
  formatInstallmentsLabel,
  type CardFeeHistoryAction,
  type CardOperatorFeeHistoryEntry,
} from '../domain/card-fees'

interface CardFeeHistoryPanelProps {
  history: CardOperatorFeeHistoryEntry[]
  isLoading: boolean
}

const ACTION_BADGE: Record<
  CardFeeHistoryAction,
  { label: string; variant: 'success' | 'info' | 'warning' | 'danger' }
> = {
  created: { label: 'Cadastro', variant: 'success' },
  updated: { label: 'Alteração', variant: 'info' },
  activated: { label: 'Ativação', variant: 'success' },
  inactivated: { label: 'Inativação', variant: 'warning' },
}

function formatDateBr(dateStr: string | null): string {
  if (!dateStr) return 'Indeterminada'
  const parts = dateStr.split('-')
  if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`
  return dateStr
}

export function CardFeeHistoryPanel({ history, isLoading }: CardFeeHistoryPanelProps) {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-[var(--theme-primary,#F5820D)]" />
          <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
            Histórico de Alterações de Taxas
          </h3>
        </div>
        <p className="text-xs text-gray-500 dark:text-slate-400">
          Registro imutável das alterações comerciais. Vendas anteriores preservam as taxas vigentes no
          momento da transação.
        </p>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="py-8 text-center text-sm text-gray-500">Carregando histórico...</div>
        ) : history.length === 0 ? (
          <div className="py-8 text-center text-sm text-gray-500">
            Nenhuma alteração de taxa registrada até o momento.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-gray-200 text-gray-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2.5 pr-3 font-semibold">Data da Alteração</th>
                  <th className="py-2.5 px-3 font-semibold">Operadora / Condição</th>
                  <th className="py-2.5 px-3 font-semibold">Tipo</th>
                  <th className="py-2.5 px-3 font-semibold">Taxa Anterior</th>
                  <th className="py-2.5 px-3 font-semibold">Nova Taxa</th>
                  <th className="py-2.5 px-3 font-semibold">Início da Vigência</th>
                  <th className="py-2.5 pl-3 font-semibold">Responsável</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                {history.map((entry) => {
                  const badge = ACTION_BADGE[entry.action]
                  const conditionParts = [
                    entry.brand ? CARD_BRAND_LABELS[entry.brand] : null,
                    entry.modality ? CARD_MODALITY_LABELS[entry.modality] : null,
                    entry.modality && entry.installments
                      ? formatInstallmentsLabel(entry.modality, entry.installments)
                      : null,
                  ].filter(Boolean)

                  return (
                    <tr key={entry.id} className="hover:bg-gray-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 pr-3 whitespace-nowrap text-gray-700 dark:text-slate-300">
                        {new Date(entry.changedAt).toLocaleString('pt-BR')}
                      </td>
                      <td className="py-3 px-3">
                        <span className="block font-semibold text-gray-900 dark:text-white">
                          {entry.operatorName ?? 'Operadora'}
                        </span>
                        {conditionParts.length > 0 && (
                          <span className="text-[11px] text-gray-500 dark:text-slate-400">
                            {conditionParts.join(' • ')}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <Badge variant={badge.variant}>{badge.label}</Badge>
                      </td>
                      <td className="py-3 px-3 text-gray-600 dark:text-slate-400">
                        {entry.previousPercentageFee !== null ? (
                          <span>
                            {Number(entry.previousPercentageFee).toFixed(2).replace('.', ',')}%
                            {Number(entry.previousFixedFee ?? 0) > 0 &&
                              ` + ${formatCurrency(entry.previousFixedFee ?? '0')}`}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-3 px-3 font-semibold text-gray-900 dark:text-white">
                        {Number(entry.newPercentageFee).toFixed(2).replace('.', ',')}%
                        {Number(entry.newFixedFee) > 0 &&
                          ` + ${formatCurrency(entry.newFixedFee)}`}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-gray-700 dark:text-slate-300">
                        {formatDateBr(entry.newValidFrom)}
                      </td>
                      <td className="py-3 pl-3 text-gray-700 dark:text-slate-300">
                        {entry.changedByName}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
