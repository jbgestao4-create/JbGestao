import { useCallback, useEffect, useState, type SubmitEvent } from 'react'
import { AlertCircle, ArrowLeft, CheckCircle2, Clock, Pencil, Plus, Star, Trash2, X } from 'lucide-react'
import { Button } from '@shared/components/ui/Button'
import { CompanyModulesSelector } from './CompanyModulesSelector'
import {
  accessPlanService,
  formatPlanTrialBadge,
  getPlanTrialDays,
  MIN_SYSTEM_ACCESS_PLANS,
  type AccessPlan,
} from '../services/access-plan.service'
import type { DashboardModuleCode } from '@shared/types/common'

interface ManageAccessPlansModalProps {
  open: boolean
  companyName?: string
  assignedPlanId?: string | null
  assignedModuleCodes?: DashboardModuleCode[]
  onClose: () => void
  onChanged?: () => Promise<void>
  onAssign?: (plan: AccessPlan) => Promise<boolean>
}

export function ManageAccessPlansModal({
  open,
  companyName,
  assignedPlanId,
  assignedModuleCodes = [],
  onClose,
  onChanged,
  onAssign,
}: ManageAccessPlansModalProps) {
  const [plans, setPlans] = useState<AccessPlan[]>([])
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null)
  const [editingPlan, setEditingPlan] = useState<AccessPlan | null>(null)
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [modules, setModules] = useState<DashboardModuleCode[]>([])
  const [isActive, setIsActive] = useState(true)
  const [monthlyPrice, setMonthlyPrice] = useState('')
  const [hasFreeTrial, setHasFreeTrial] = useState(true)
  const [freeTrialDays, setFreeTrialDays] = useState('30')
  const [isMostPopular, setIsMostPopular] = useState(false)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const selectedPlan = plans.find((plan) => plan.id === selectedPlanId)
  const otherMostPopularPlan = plans.find(
    (plan) => plan.isMostPopular && plan.id !== editingPlan?.id,
  )
  const canRemovePlan = plans.length > MIN_SYSTEM_ACCESS_PLANS
  const isSameAssignment =
    Boolean(
      selectedPlan &&
        selectedPlan.id === assignedPlanId &&
        selectedPlan.modules.length === assignedModuleCodes.length &&
        selectedPlan.modules.every((code) => assignedModuleCodes.includes(code)),
    )

  const loadPlans = useCallback(async () => {
    const result = await accessPlanService.list()
    if (result.success) setPlans(result.data)
    else setError(result.error)
  }, [])

  useEffect(() => {
    if (open) void Promise.resolve().then(loadPlans)
  }, [loadPlans, open])

  useEffect(() => {
    if (!open) return
    return accessPlanService.subscribeToPlansUpdates((freshPlans) => {
      setPlans(freshPlans)
    })
  }, [open])

  if (!open) return null

  const resetForm = () => {
    setIsFormOpen(false)
    setEditingPlan(null)
    setName('')
    setDescription('')
    setModules([])
    setIsActive(true)
    setMonthlyPrice('')
    setHasFreeTrial(true)
    setFreeTrialDays('30')
    setIsMostPopular(false)
    setError('')
  }

  const startEditing = (plan?: AccessPlan) => {
    setEditingPlan(plan ?? null)
    setIsFormOpen(true)
    setName(plan?.name ?? '')
    setDescription(plan?.description ?? '')
    setModules(plan?.modules ?? [])
    setIsActive(plan?.isActive ?? true)
    setMonthlyPrice(plan?.monthlyPrice !== undefined ? plan.monthlyPrice.toFixed(2) : '189.90')
    const planHasTrial = plan ? plan.hasFreeTrial && plan.freeTrialDays > 0 : true
    setHasFreeTrial(planHasTrial)
    setFreeTrialDays(planHasTrial ? String(plan?.freeTrialDays || 30) : '30')
    setIsMostPopular(Boolean(plan?.isMostPopular))
    setError('')
  }

  const handleSave = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!name.trim()) {
      setError('Informe o nome do plano.')
      return
    }
    const parsedPrice = Number(monthlyPrice.replace(/\./g, '').replace(',', '.'))
    const normalizedPrice = monthlyPrice.includes(',') ? parsedPrice : Number(monthlyPrice)
    if (!Number.isFinite(normalizedPrice) || normalizedPrice <= 0) {
      setError('Informe um valor mensal válido para o plano.')
      return
    }
    const parsedTrialDays = hasFreeTrial ? Number.parseInt(freeTrialDays.trim(), 10) : 0
    if (
      hasFreeTrial &&
      (!Number.isFinite(parsedTrialDays) || parsedTrialDays < 1 || parsedTrialDays > 365)
    ) {
      setError('Informe uma quantidade válida de dias para o período teste grátis (entre 1 e 365 dias).')
      return
    }
    if (isMostPopular && otherMostPopularPlan) {
      setError(
        `O plano "${otherMostPopularPlan.name}" já está marcado como "Mais escolhido". Desmarque-o primeiro para selecionar outro plano.`,
      )
      return
    }
    setIsLoading(true)
    setError('')
    const result = await accessPlanService.save({
      id: editingPlan?.id,
      name,
      description,
      modules,
      isActive,
      monthlyPrice: normalizedPrice,
      hasFreeTrial,
      freeTrialDays: hasFreeTrial ? parsedTrialDays : 0,
      isMostPopular,
    })
    if (result.success) {
      await loadPlans()
      if (onChanged) await onChanged()
      resetForm()
    } else {
      setError(result.error)
    }
    setIsLoading(false)
  }

  const handleDelete = async (plan: AccessPlan) => {
    setError('')
    setFeedback('')
    if (plans.length <= MIN_SYSTEM_ACCESS_PLANS) {
      setError('O sistema deve manter pelo menos 1 plano cadastrado.')
      return
    }
    if (
      !window.confirm(
        `Deseja remover o plano "${plan.name}"? A tela /#planos passará a exibir exatamente os ${plans.length - 1} plano(s) restante(s).`,
      )
    ) {
      return
    }
    setIsLoading(true)
    const result = await accessPlanService.remove(plan.id)
    if (result.success) {
      await loadPlans()
      if (onChanged) await onChanged()
      if (editingPlan?.id === plan.id) resetForm()
      if (selectedPlanId === plan.id) setSelectedPlanId(null)
      setFeedback(`Plano "${plan.name}" removido com sucesso. A tela /#planos foi atualizada.`)
      setTimeout(() => setFeedback(''), 4500)
    } else {
      setError(result.error)
    }
    setIsLoading(false)
  }

  const handleAssign = async () => {
    if (!selectedPlan || !selectedPlan.isActive || selectedPlan.isLocked || !onAssign) return
    setIsLoading(true)
    setError('')
    const assigned = await onAssign(selectedPlan)
    if (!assigned) setError('Não foi possível definir o plano para esta empresa.')
    setIsLoading(false)
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="access-plans-title"
        className="flex max-h-[92vh] w-full max-w-3xl flex-col rounded-2xl bg-white shadow-2xl"
      >
        <header className="flex items-center justify-between border-b p-5">
          <div>
            <h2 id="access-plans-title" className="text-lg font-bold text-gray-900">
              {isFormOpen
                ? editingPlan
                  ? 'Editar plano de acesso'
                  : 'Novo plano de acesso'
                : 'Gerenciar planos de acesso'}
            </h2>
            <p className="text-xs text-gray-500">
              {isFormOpen
                ? 'Defina o nome, a descrição e os recursos liberados.'
                : 'Selecione um plano para a empresa ou edite os planos existentes.'}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar">
            <X className="h-5 w-5" />
          </button>
        </header>

        {isFormOpen ? (
          <div className="min-h-0 flex-1 overflow-y-auto p-5">
            <form
              onSubmit={(event) => {
                void handleSave(event)
              }}
              className="space-y-4"
            >
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={resetForm}
                disabled={isLoading}
              >
                <ArrowLeft className="h-4 w-4" /> Voltar aos planos
              </Button>
              <h3 className="text-sm font-bold">
                {editingPlan ? `Editando: ${editingPlan.name}` : 'Cadastrar novo plano'}
              </h3>
              {error && <p role="alert" className="rounded bg-rose-50 p-2 text-sm text-rose-700">{error}</p>}
              <label className="block text-xs font-semibold">
                Nome do plano
                <input
                  value={name}
                  onChange={(event) => {
                    setName(event.currentTarget.value)
                  }}
                  maxLength={100}
                  className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
                />
              </label>
              <label className="block text-xs font-semibold">
                Descrição
                <textarea
                  value={description}
                  onChange={(event) => {
                    setDescription(event.currentTarget.value)
                  }}
                  maxLength={500}
                  rows={2}
                  className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
                />
              </label>
              <label className="block text-xs font-semibold">
                Valor mensal do plano (R$)
                <input
                  value={monthlyPrice}
                  onChange={(event) => {
                    setMonthlyPrice(event.currentTarget.value)
                  }}
                  inputMode="decimal"
                  placeholder="Ex: 189,90"
                  className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
                />
                <span className="mt-1 block text-[11px] font-normal text-gray-500">
                  Este valor é exibido automaticamente nos planos da tela inicial do software.
                </span>
              </label>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(event) => {
                    setIsActive(event.currentTarget.checked)
                  }}
                />
                Disponível para seleção
              </label>

              {/* Configuração: Período teste grátis */}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 space-y-3">
                <label className="flex items-start gap-2.5 text-xs font-semibold text-gray-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hasFreeTrial}
                    onChange={(event) => {
                      const checked = event.currentTarget.checked
                      setHasFreeTrial(checked)
                      if (checked && (!freeTrialDays || Number(freeTrialDays) <= 0)) {
                        setFreeTrialDays('30')
                      }
                    }}
                    disabled={isLoading}
                    className="mt-0.5 h-4 w-4 rounded border-emerald-400 accent-emerald-600 cursor-pointer"
                  />
                  <span className="flex-1">
                    <span className="inline-flex items-center gap-1.5 text-emerald-900">
                      <Clock className="h-3.5 w-3.5 text-emerald-600" />
                      Período teste grátis
                    </span>
                    <span className="mt-0.5 block text-[11px] font-normal text-gray-600">
                      {hasFreeTrial
                        ? 'Informe abaixo a quantidade de dias gratuitos para este plano.'
                        : 'Desmarcado: este plano não terá período de teste grátis.'}
                    </span>
                  </span>
                </label>

                {hasFreeTrial && (
                  <label className="block pl-6 text-xs font-semibold text-gray-800">
                    Quantidade de dias de teste grátis
                    <div className="mt-1 flex items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        max={365}
                        step={1}
                        required
                        value={freeTrialDays}
                        onChange={(event) => {
                          setFreeTrialDays(event.currentTarget.value)
                        }}
                        disabled={isLoading}
                        placeholder="Ex: 30"
                        className="w-32 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-sm font-semibold text-gray-900"
                      />
                      <span className="text-xs font-medium text-gray-600">
                        {Number(freeTrialDays) === 1 ? 'dia grátis' : 'dias grátis'}
                      </span>
                    </div>
                    <span className="mt-1 block text-[11px] font-normal text-gray-500">
                      Reflete automaticamente nos cards de /apresentacao#planos, cadastro público e contratos.
                    </span>
                  </label>
                )}
              </div>

              {/* Configuração: Plano mais escolhido (exclusivo — somente 1 plano) */}
              <div
                className={`rounded-xl border p-3.5 space-y-2 ${
                  otherMostPopularPlan
                    ? 'border-amber-200 bg-amber-50/60'
                    : isMostPopular
                      ? 'border-[#F5820D] bg-orange-50/60'
                      : 'border-gray-200 bg-gray-50/60'
                }`}
              >
                <label
                  className={`flex items-start gap-2.5 text-xs font-semibold ${
                    otherMostPopularPlan
                      ? 'cursor-not-allowed text-gray-500'
                      : 'cursor-pointer text-gray-900'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isMostPopular}
                    onChange={(event) => {
                      if (otherMostPopularPlan) return
                      setIsMostPopular(event.currentTarget.checked)
                    }}
                    disabled={isLoading || Boolean(otherMostPopularPlan)}
                    className="mt-0.5 h-4 w-4 rounded border-orange-400 accent-[#F5820D] disabled:cursor-not-allowed disabled:opacity-50"
                  />
                  <span className="flex-1">
                    <span className="inline-flex items-center gap-1.5">
                      <Star className="h-3.5 w-3.5 text-[#F5820D]" />
                      Destacar como &ldquo;Mais escolhido pelas empresas&rdquo;
                    </span>
                    <span className="mt-0.5 block text-[11px] font-normal text-gray-600">
                      Exibe o selo e a borda de destaque laranja em /apresentacao#planos. Somente um plano pode estar selecionado.
                    </span>
                  </span>
                </label>

                {otherMostPopularPlan && (
                  <p className="ml-6 rounded-lg border border-amber-300 bg-amber-100/70 px-2.5 py-1.5 text-[11px] font-medium text-amber-900">
                    O plano <strong>&ldquo;{otherMostPopularPlan.name}&rdquo;</strong> já está marcado como{' '}
                    <strong>Mais escolhido</strong>. Para selecionar este plano, primeiro desmarque a opção em{' '}
                    <strong>&ldquo;{otherMostPopularPlan.name}&rdquo;</strong>.
                  </p>
                )}
              </div>
              <CompanyModulesSelector
                title="Recursos do plano"
                description="Marque os módulos e funções que este plano libera."
                selectedCodes={modules}
                onChange={setModules}
                disabled={isLoading}
              />
              <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                <div>
                  {editingPlan && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        void handleDelete(editingPlan)
                      }}
                      disabled={!canRemovePlan || isLoading}
                      title={
                        canRemovePlan
                          ? `Remover plano ${editingPlan.name}`
                          : `O sistema deve ter no mínimo ${MIN_SYSTEM_ACCESS_PLANS} planos cadastrados`
                      }
                      className="gap-1.5 border-rose-200 text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-4 w-4" />
                      Remover plano
                    </Button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Button type="button" variant="outline" onClick={resetForm} disabled={isLoading}>
                    Cancelar
                  </Button>
                  <Button type="submit" isLoading={isLoading}>
                    Salvar plano
                  </Button>
                </div>
              </div>
            </form>
          </div>
        ) : (
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                {companyName ? (
                  <p className="text-xs text-gray-600">
                    Empresa: <span className="font-semibold text-gray-900">{companyName}</span>
                  </p>
                ) : (
                  <p className="text-xs text-gray-600">
                    Cadastre novos planos, edite valores/módulos ou remova planos. A tela{' '}
                    <span className="font-mono text-purple-700">/#planos</span> exibirá exatamente a mesma quantidade de planos cadastrados aqui.
                  </p>
                )}
                <p className="mt-0.5 text-[11px] text-gray-500">
                  Quantidade atual de planos cadastrados: <strong>{plans.length}</strong> • Exibindo{' '}
                  <strong>{plans.length}</strong> plano(s) em{' '}
                  <span className="font-mono text-purple-700">/#planos</span>
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  startEditing()
                }}
                disabled={isLoading}
              >
                <Plus className="h-4 w-4" /> Novo plano
              </Button>
            </div>
            {feedback && (
              <p
                role="status"
                className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs font-semibold text-emerald-800"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>{feedback}</span>
              </p>
            )}
            {error && (
              <p
                role="alert"
                className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs font-semibold text-rose-700"
              >
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                <span>{error}</span>
              </p>
            )}
            {plans.map((plan) => (
              <div
                key={plan.id}
                className={`rounded-lg border p-3 ${
                  selectedPlanId === plan.id
                    ? 'border-blue-500 bg-blue-50/60'
                    : 'border-gray-200'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPlanId(plan.id)
                    }}
                    disabled={!plan.isActive || plan.isLocked || isLoading}
                    className="flex-1 text-left disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-sm font-semibold text-gray-900">{plan.name}</p>
                      {plan.isMostPopular && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#F5820D] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                          <Star className="h-2.5 w-2.5 fill-current" />
                          Mais escolhido
                        </span>
                      )}
                      {getPlanTrialDays(plan) > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                          <Clock className="h-2.5 w-2.5" />
                          {formatPlanTrialBadge(plan)}
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full border border-gray-200 bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-gray-600">
                          Sem teste grátis
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500">
                      {plan.isActive ? 'Ativo' : 'Desativado'}{plan.isSystem ? ' • Padrão' : ''}
                      {plan.monthlyPrice !== undefined ? ` • R$ ${plan.monthlyPrice.toFixed(2).replace('.', ',')}/mês` : ''}
                    </p>
                    {plan.id === assignedPlanId && (
                      <p className="mt-1 text-[11px] font-semibold text-emerald-700">
                        Plano atual da empresa
                      </p>
                    )}
                  </button>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {companyName && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPlanId(plan.id)
                        }}
                        disabled={!plan.isActive || plan.isLocked || isLoading}
                        className="rounded px-2 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        Selecionar
                      </button>
                    )}
                    {!plan.isLocked && (
                      <button
                        type="button"
                        onClick={() => {
                          startEditing(plan)
                        }}
                        disabled={isLoading}
                        title={`Editar ${plan.name}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50/60 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-40 cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Editar</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        void handleDelete(plan)
                      }}
                      disabled={!canRemovePlan || isLoading}
                      title={
                        canRemovePlan
                          ? `Remover plano ${plan.name}`
                          : `O sistema deve ter no mínimo ${MIN_SYSTEM_ACCESS_PLANS} planos cadastrados`
                      }
                      aria-label={`Remover plano ${plan.name}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50/70 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Remover plano</span>
                    </button>
                  </div>
                </div>
                {isFormOpen && editingPlan?.id === plan.id && null}
              </div>
            ))}
            {companyName && (
              <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-3">
                {selectedPlan && (
                  <p className="text-xs text-gray-600">
                    Plano selecionado: <span className="font-semibold text-gray-900">{selectedPlan.name}</span>
                  </p>
                )}
                <Button
                  type="button"
                  size="sm"
                  className="mt-3 w-full"
                  onClick={() => {
                    void handleAssign()
                  }}
                  disabled={!selectedPlan || isSameAssignment || isLoading}
                >
                  {selectedPlan?.id === assignedPlanId
                    ? 'Atualizar acessos da empresa'
                    : 'Definir plano para a empresa'}
                </Button>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  )
}
