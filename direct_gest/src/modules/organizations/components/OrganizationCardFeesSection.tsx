import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Building2,
  Calculator,
  CreditCard,
  History,
  Pencil,
  Plus,
  Power,
  Search,
  Settings2,
} from 'lucide-react'
import { useAuth } from '@modules/auth/context/AuthContext'
import { Card, CardContent, CardHeader } from '@shared/components/ui/Card'
import { Button } from '@shared/components/ui/Button'
import { Badge } from '@shared/components/ui/Badge'
import { formatCurrency } from '@shared/utils/monetary'
import type { Organization } from '@shared/types/common'
import {
  CARD_BRAND_LABELS,
  CARD_BRAND_OPTIONS,
  CARD_MODALITY_LABELS,
  CARD_MODALITY_OPTIONS,
  formatInstallmentsLabel,
  formatSettlementTerm,
  isFeeValidOnDate,
  type CardBrand,
  type CardModality,
  type CardOperator,
  type CardOperatorFee,
  type CardOperatorFeeHistoryEntry,
  type FeePassThroughMode,
  type SettlementTermPreset,
} from '../domain/card-fees'
import { cardFeesService } from '../services/card-fees.service'
import { CardOperatorModal } from './CardOperatorModal'
import { CardFeeFormModal } from './CardFeeFormModal'
import { CardFeeSimulatorPanel } from './CardFeeSimulatorPanel'
import { CardFeeHistoryPanel } from './CardFeeHistoryPanel'
import { CardFeeFormulaHelpButton } from './CardFeeFormulaHelpButton'

interface OrganizationCardFeesSectionProps {
  organization: Organization | null
  canEdit: boolean
}

type SubTab = 'fees' | 'operators' | 'simulator' | 'history'
type ValidityFilter = 'all' | 'current' | 'future' | 'expired'

function formatDateBr(dateStr: string | null): string {
  if (!dateStr) return 'Indeterminada'
  const parts = dateStr.split('-')
  if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`
  return dateStr
}

export function OrganizationCardFeesSection({
  organization,
  canEdit,
}: OrganizationCardFeesSectionProps) {
  const { user, profile } = useAuth()
  const orgId = organization?.id ?? ''
  const userName = profile?.displayName || user?.email || 'Usuário'

  const [activeSubTab, setActiveSubTab] = useState<SubTab>('fees')
  const [operators, setOperators] = useState<CardOperator[]>([])
  const [fees, setFees] = useState<CardOperatorFee[]>([])
  const [history, setHistory] = useState<CardOperatorFeeHistoryEntry[]>([])
  const [passThroughMode, setPassThroughMode] = useState<FeePassThroughMode>('merchant_absorbs')

  const [isLoading, setIsLoading] = useState(true)
  const [isLoadingHistory, setIsLoadingHistory] = useState(false)
  const [isSavingPassThrough, setIsSavingPassThrough] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  )

  // Filtros da listagem de taxas
  const [searchOperator, setSearchOperator] = useState('')
  const [filterBrand, setFilterBrand] = useState<string>('all_filter')
  const [filterModality, setFilterModality] = useState<string>('all_filter')
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'inactive'>('all')
  const [filterValidity, setFilterValidity] = useState<ValidityFilter>('all')

  // Modal de Operadora
  const [isOperatorModalOpen, setIsOperatorModalOpen] = useState(false)
  const [editingOperator, setEditingOperator] = useState<CardOperator | null>(null)
  const [isSavingOperator, setIsSavingOperator] = useState(false)
  const [operatorModalError, setOperatorModalError] = useState<string | null>(null)

  // Modal de Taxa
  const [isFeeModalOpen, setIsFeeModalOpen] = useState(false)
  const [editingFee, setEditingFee] = useState<CardOperatorFee | null>(null)
  const [isSavingFee, setIsSavingFee] = useState(false)
  const [feeModalError, setFeeModalError] = useState<string | null>(null)

  const loadAll = useCallback(async () => {
    if (!orgId) return
    setIsLoading(true)
    const [opsRes, feesRes, settingsRes] = await Promise.all([
      cardFeesService.listOperators(orgId),
      cardFeesService.listFees(orgId),
      cardFeesService.getSettings(orgId),
    ])

    if (opsRes.success && opsRes.data) setOperators(opsRes.data)
    if (feesRes.success && feesRes.data) setFees(feesRes.data)
    if (settingsRes.success && settingsRes.data) {
      setPassThroughMode(settingsRes.data.feePassThroughMode)
    }
    setIsLoading(false)
  }, [orgId])

  const loadHistory = useCallback(async () => {
    if (!orgId) return
    setIsLoadingHistory(true)
    const res = await cardFeesService.listFeeHistory(orgId)
    if (res.success && res.data) {
      setHistory(res.data)
    }
    setIsLoadingHistory(false)
  }, [orgId])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  useEffect(() => {
    if (activeSubTab === 'history') {
      void loadHistory()
    }
  }, [activeSubTab, loadHistory])

  const filteredFees = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10)
    const search = searchOperator.trim().toLowerCase()

    return fees.filter((fee) => {
      if (search && !(fee.operatorName ?? '').toLowerCase().includes(search)) {
        return false
      }
      if (filterBrand !== 'all_filter' && fee.brand !== filterBrand) {
        return false
      }
      if (filterModality !== 'all_filter' && fee.modality !== filterModality) {
        return false
      }
      if (filterStatus === 'active' && !fee.isActive) return false
      if (filterStatus === 'inactive' && fee.isActive) return false

      if (filterValidity === 'current' && !isFeeValidOnDate({ ...fee, isActive: true }, today)) {
        return false
      }
      if (filterValidity === 'future' && fee.validFrom <= today) {
        return false
      }
      if (filterValidity === 'expired' && (!fee.validUntil || fee.validUntil >= today)) {
        return false
      }

      return true
    })
  }, [fees, searchOperator, filterBrand, filterModality, filterStatus, filterValidity])

  const handleSavePassThrough = async (mode: FeePassThroughMode) => {
    if (!orgId || !canEdit) return
    setIsSavingPassThrough(true)
    setFeedback(null)
    const res = await cardFeesService.saveSettings({
      organizationId: orgId,
      feePassThroughMode: mode,
      userId: user?.id,
    })
    setIsSavingPassThrough(false)
    if (res.success && res.data) {
      setPassThroughMode(res.data.feePassThroughMode)
      setFeedback({ type: 'success', message: 'Configuração de repasse atualizada com sucesso.' })
    } else if (!res.success) {
      setFeedback({ type: 'error', message: res.error ?? 'Erro ao salvar configuração.' })
    }
  }

  const handleOperatorSubmit = async (data: {
    name: string
    description: string
    isActive: boolean
  }) => {
    if (!orgId) return
    setIsSavingOperator(true)
    setOperatorModalError(null)

    const res = editingOperator
      ? await cardFeesService.updateOperator({
          id: editingOperator.id,
          organizationId: orgId,
          name: data.name,
          description: data.description,
          isActive: data.isActive,
          userId: user?.id,
        })
      : await cardFeesService.createOperator({
          organizationId: orgId,
          name: data.name,
          description: data.description,
          isActive: data.isActive,
          userId: user?.id,
        })

    setIsSavingOperator(false)
    if (!res.success) {
      setOperatorModalError(res.error ?? 'Erro ao salvar operadora.')
      return
    }

    setIsOperatorModalOpen(false)
    setEditingOperator(null)
    setFeedback({
      type: 'success',
      message: editingOperator
        ? 'Operadora atualizada com sucesso.'
        : 'Operadora cadastrada com sucesso.',
    })
    await loadAll()
  }

  const handleToggleOperatorStatus = async (op: CardOperator) => {
    if (!orgId || !canEdit) return
    const res = await cardFeesService.updateOperator({
      id: op.id,
      organizationId: orgId,
      name: op.name,
      description: op.description,
      isActive: !op.isActive,
      userId: user?.id,
    })
    if (res.success) {
      setFeedback({
        type: 'success',
        message: `Operadora ${!op.isActive ? 'ativada' : 'inativada'} com sucesso.`,
      })
      await loadAll()
    } else {
      setFeedback({ type: 'error', message: res.error ?? 'Erro ao atualizar operadora.' })
    }
  }

  const handleFeeSubmit = async (data: {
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
  }) => {
    if (!orgId) return
    setIsSavingFee(true)
    setFeeModalError(null)

    const res = editingFee
      ? await cardFeesService.updateFee({
          id: editingFee.id,
          organizationId: orgId,
          ...data,
          userId: user?.id,
          userName,
        })
      : await cardFeesService.createFee({
          organizationId: orgId,
          ...data,
          userId: user?.id,
          userName,
        })

    setIsSavingFee(false)
    if (!res.success) {
      setFeeModalError(res.error ?? 'Erro ao salvar taxa.')
      return
    }

    setIsFeeModalOpen(false)
    setEditingFee(null)
    setFeedback({
      type: 'success',
      message: editingFee ? 'Taxa atualizada com sucesso.' : 'Taxa cadastrada com sucesso.',
    })
    await loadAll()
  }

  const handleToggleFeeStatus = async (fee: CardOperatorFee) => {
    if (!canEdit) return
    setFeedback(null)
    const res = await cardFeesService.toggleFeeStatus({
      fee,
      isActive: !fee.isActive,
      userId: user?.id,
      userName,
    })

    if (res.success) {
      setFeedback({
        type: 'success',
        message: `Taxa ${!fee.isActive ? 'ativada' : 'inativada'} com sucesso.`,
      })
      await loadAll()
    } else {
      setFeedback({ type: 'error', message: res.error ?? 'Erro ao alterar status da taxa.' })
    }
  }

  if (!organization) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-sm text-gray-500">
          Selecione uma organização para gerenciar as taxas de cartão.
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-5">
      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300'
              : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300'
          }`}
        >
          {feedback.message}
        </div>
      )}

      {/* Configuração de Repasse */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Settings2 className="h-4 w-4 text-[var(--theme-primary,#F5820D)]" />
              <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
                Configuração de Repasse da Taxa da Operadora
              </h2>
            </div>
            <CardFeeFormulaHelpButton label="Como funciona o cálculo?" />
          </div>
          <p className="text-xs text-gray-500 dark:text-slate-400">
            Defina como os custos cobrados pela operadora de cartão serão tratados nas vendas da
            empresa.
          </p>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              disabled={!canEdit || isSavingPassThrough}
              onClick={() => handleSavePassThrough('merchant_absorbs')}
              className={`rounded-xl border p-3.5 text-left transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${
                passThroughMode === 'merchant_absorbs'
                  ? 'border-[var(--theme-primary,#F5820D)] bg-orange-50/60 ring-1 ring-[var(--theme-primary,#F5820D)] dark:bg-orange-950/20'
                  : 'border-gray-200 bg-white hover:bg-gray-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800'
              }`}
            >
              <span className="block text-sm font-semibold text-gray-900 dark:text-white">
                Empresa absorve a taxa
              </span>
              <span className="mt-1 block text-xs text-gray-500 dark:text-slate-400">
                O cliente paga o valor normal da venda e o custo da operadora é descontado do valor
                recebido pela empresa.
              </span>
            </button>

            <button
              type="button"
              disabled={!canEdit || isSavingPassThrough}
              onClick={() => handleSavePassThrough('pass_to_customer')}
              className={`rounded-xl border p-3.5 text-left transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${
                passThroughMode === 'pass_to_customer'
                  ? 'border-[var(--theme-primary,#F5820D)] bg-orange-50/60 ring-1 ring-[var(--theme-primary,#F5820D)] dark:bg-orange-950/20'
                  : 'border-gray-200 bg-white hover:bg-gray-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800'
              }`}
            >
              <span className="block text-sm font-semibold text-gray-900 dark:text-white">
                Repassar a taxa ao cliente
              </span>
              <span className="mt-1 block text-xs text-gray-500 dark:text-slate-400">
                O sistema calcula o acréscimo necessário na cobrança para que a empresa receba o
                valor líquido desejado.
              </span>
            </button>
          </div>
        </CardContent>
      </Card>

      {/* Sub-navegação interna */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveSubTab('fees')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              activeSubTab === 'fees'
                ? 'bg-gray-900 text-white dark:bg-white dark:text-gray-900'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            <CreditCard className="h-3.5 w-3.5" />
            Taxas Cadastradas ({fees.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('operators')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              activeSubTab === 'operators'
                ? 'bg-gray-900 text-white dark:bg-white dark:text-gray-900'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            Operadoras ({operators.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('simulator')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              activeSubTab === 'simulator'
                ? 'bg-gray-900 text-white dark:bg-white dark:text-gray-900'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            <Calculator className="h-3.5 w-3.5" />
            Simulador de Pagamento
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('history')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              activeSubTab === 'history'
                ? 'bg-gray-900 text-white dark:bg-white dark:text-gray-900'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            Histórico
          </button>
        </div>

        {canEdit && activeSubTab === 'fees' && (
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setEditingFee(null)
              setFeeModalError(null)
              setIsFeeModalOpen(true)
            }}
            disabled={operators.filter((o) => o.isActive).length === 0}
          >
            <Plus className="mr-1.5 h-3.5 w-3.5" />
            Adicionar Taxa
          </Button>
        )}

        {canEdit && activeSubTab === 'operators' && (
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setEditingOperator(null)
              setOperatorModalError(null)
              setIsOperatorModalOpen(true)
            }}
          >
            <Plus className="mr-1.5 h-3.5 w-3.5" />
            Nova Operadora
          </Button>
        )}
      </div>

      {/* Conteúdo das Sub-abas */}
      {activeSubTab === 'fees' && (
        <Card>
          <CardHeader>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="Pesquisar operadora..."
                  value={searchOperator}
                  onChange={(e) => setSearchOperator(e.target.value)}
                  className="h-9 w-full rounded-lg border border-gray-300 bg-white pl-8 pr-3 text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <select
                value={filterBrand}
                onChange={(e) => setFilterBrand(e.target.value)}
                className="h-9 rounded-lg border border-gray-300 bg-white px-2.5 text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="all_filter">Todas as bandeiras (Filtro)</option>
                {CARD_BRAND_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <select
                value={filterModality}
                onChange={(e) => setFilterModality(e.target.value)}
                className="h-9 rounded-lg border border-gray-300 bg-white px-2.5 text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="all_filter">Todas as modalidades</option>
                {CARD_MODALITY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value as 'all' | 'active' | 'inactive')}
                className="h-9 rounded-lg border border-gray-300 bg-white px-2.5 text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="all">Todos os status</option>
                <option value="active">Somente ativas</option>
                <option value="inactive">Somente inativas</option>
              </select>

              <select
                value={filterValidity}
                onChange={(e) => setFilterValidity(e.target.value as ValidityFilter)}
                className="h-9 rounded-lg border border-gray-300 bg-white px-2.5 text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="all">Todas as vigências</option>
                <option value="current">Vigentes hoje</option>
                <option value="future">Vigência futura</option>
                <option value="expired">Expiradas</option>
              </select>
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="py-10 text-center text-sm text-gray-500">
                Carregando taxas de cartão...
              </div>
            ) : operators.filter((o) => o.isActive).length === 0 ? (
              <div className="rounded-xl border border-dashed border-gray-300 p-8 text-center dark:border-slate-700">
                <p className="text-sm font-medium text-gray-700 dark:text-slate-300">
                  Nenhuma operadora de cartão ativa cadastrada.
                </p>
                <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
                  Cadastre primeiro uma operadora (ex.: Cielo, Stone, Rede, Getnet, PagSeguro,
                  Mercado Pago) na aba &quot;Operadoras&quot;.
                </p>
                {canEdit && (
                  <Button
                    type="button"
                    size="sm"
                    className="mt-4"
                    onClick={() => setActiveSubTab('operators')}
                  >
                    Ir para Operadoras
                  </Button>
                )}
              </div>
            ) : filteredFees.length === 0 ? (
              <div className="py-8 text-center text-sm text-gray-500">
                Nenhuma taxa encontrada com os filtros selecionados.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-gray-200 text-gray-500 dark:border-slate-800 dark:text-slate-400">
                      <th className="py-2.5 pr-3 font-semibold">Operadora</th>
                      <th className="py-2.5 px-3 font-semibold">Bandeira</th>
                      <th className="py-2.5 px-3 font-semibold">Modalidade</th>
                      <th className="py-2.5 px-3 font-semibold">Parcelamento</th>
                      <th className="py-2.5 px-3 font-semibold">Taxa (%)</th>
                      <th className="py-2.5 px-3 font-semibold">Taxa Fixa</th>
                      <th className="py-2.5 px-3 font-semibold">Compensação</th>
                      <th className="py-2.5 px-3 font-semibold">Vigência</th>
                      <th className="py-2.5 px-3 font-semibold">Status</th>
                      {canEdit && <th className="py-2.5 pl-3 text-right font-semibold">Ações</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                    {filteredFees.map((fee) => (
                      <tr key={fee.id} className="hover:bg-gray-50/70 dark:hover:bg-slate-800/40">
                        <td className="py-3 pr-3 font-semibold text-gray-900 dark:text-white">
                          {fee.operatorName ?? '—'}
                        </td>
                        <td className="py-3 px-3 text-gray-700 dark:text-slate-300">
                          {CARD_BRAND_LABELS[fee.brand]}
                        </td>
                        <td className="py-3 px-3 text-gray-700 dark:text-slate-300">
                          {CARD_MODALITY_LABELS[fee.modality]}
                        </td>
                        <td className="py-3 px-3 text-gray-700 dark:text-slate-300">
                          {formatInstallmentsLabel(fee.modality, fee.installments)}
                        </td>
                        <td className="py-3 px-3 font-semibold text-gray-900 dark:text-white">
                          {Number(fee.percentageFee).toFixed(2).replace('.', ',')}%
                        </td>
                        <td className="py-3 px-3 text-gray-700 dark:text-slate-300">
                          {Number(fee.fixedFee) > 0 ? formatCurrency(fee.fixedFee) : '—'}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap text-gray-700 dark:text-slate-300">
                          {formatSettlementTerm(fee.settlementTerm, fee.settlementDays)}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap text-gray-600 dark:text-slate-400">
                          {formatDateBr(fee.validFrom)} → {formatDateBr(fee.validUntil)}
                        </td>
                        <td className="py-3 px-3">
                          <Badge variant={fee.isActive ? 'success' : 'default'}>
                            {fee.isActive ? 'Ativa' : 'Inativa'}
                          </Badge>
                        </td>
                        {canEdit && (
                          <td className="py-3 pl-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                title="Editar taxa"
                                onClick={() => {
                                  setEditingFee(fee)
                                  setFeeModalError(null)
                                  setIsFeeModalOpen(true)
                                }}
                                className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-800 dark:hover:bg-slate-800 dark:hover:text-white"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                title={fee.isActive ? 'Inativar taxa' : 'Ativar taxa'}
                                onClick={() => handleToggleFeeStatus(fee)}
                                className={`rounded-lg p-1.5 ${
                                  fee.isActive
                                    ? 'text-amber-600 hover:bg-amber-50'
                                    : 'text-emerald-600 hover:bg-emerald-50'
                                }`}
                              >
                                <Power className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {activeSubTab === 'operators' && (
        <Card>
          <CardHeader>
            <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
              Operadoras de Cartão Cadastradas
            </h3>
            <p className="text-xs text-gray-500 dark:text-slate-400">
              Cadastre livremente as operadoras utilizadas pela empresa (ex.: Cielo, Stone, Rede,
              Getnet, PagSeguro, Mercado Pago).
            </p>
          </CardHeader>
          <CardContent>
            {operators.length === 0 ? (
              <div className="py-8 text-center text-sm text-gray-500">
                Nenhuma operadora cadastrada ainda.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {operators.map((op) => (
                  <div
                    key={op.id}
                    className="flex flex-col justify-between rounded-xl border border-gray-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-sm font-bold text-gray-900 dark:text-white">
                          {op.name}
                        </h4>
                        <Badge variant={op.isActive ? 'success' : 'default'}>
                          {op.isActive ? 'Ativa' : 'Inativa'}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
                        {op.description || 'Sem descrição cadastrada.'}
                      </p>
                    </div>

                    {canEdit && (
                      <div className="mt-4 flex items-center justify-end gap-2 border-t border-gray-100 pt-3 dark:border-slate-800">
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setEditingOperator(op)
                            setOperatorModalError(null)
                            setIsOperatorModalOpen(true)
                          }}
                        >
                          Editar
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => handleToggleOperatorStatus(op)}
                        >
                          {op.isActive ? 'Inativar' : 'Ativar'}
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {activeSubTab === 'simulator' && (
        <CardFeeSimulatorPanel
          operators={operators}
          fees={fees}
          defaultPassThroughMode={passThroughMode}
        />
      )}

      {activeSubTab === 'history' && (
        <CardFeeHistoryPanel history={history} isLoading={isLoadingHistory} />
      )}

      <CardOperatorModal
        isOpen={isOperatorModalOpen}
        operator={editingOperator}
        isSaving={isSavingOperator}
        error={operatorModalError}
        onClose={() => {
          setIsOperatorModalOpen(false)
          setEditingOperator(null)
        }}
        onSubmit={handleOperatorSubmit}
      />

      <CardFeeFormModal
        isOpen={isFeeModalOpen}
        fee={editingFee}
        operators={operators}
        existingFees={fees}
        isSaving={isSavingFee}
        error={feeModalError}
        onClose={() => {
          setIsFeeModalOpen(false)
          setEditingFee(null)
        }}
        onSubmit={handleFeeSubmit}
      />
    </div>
  )
}
