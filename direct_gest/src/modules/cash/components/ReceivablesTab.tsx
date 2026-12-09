import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  DollarSign,
  Plus,
  Search,
  User,
  Building2,
  X,
  Ban,
  Wallet,
} from 'lucide-react'
import { Card, CardContent } from '@shared/components/ui/Card'
import { Button } from '@shared/components/ui/Button'
import { formatCurrency } from '@shared/utils/monetary'
import { customerService, type Customer } from '@modules/customers/services/customer.service'
import {
  getCashEntryStatus,
  getPaidAmount,
  getPendingAmount,
  type CashAccount,
  type CashEntry,
} from '../domain/cash-management'
import { cashService } from '../services/cash.service'
import type { CashSession } from '../domain/cash-session'
import { cashSessionService } from '../services/cash-session.service'

interface ReceivablesTabProps {
  organizationId: string
  activeSession: CashSession | null
  onRefreshCash?: () => void
}

const RECEIVABLE_CATEGORIES = [
  'Vendas',
  'Serviços',
  'Contratos / Mensalidades',
  'Crediário / A Prazo',
  'Outros Recebimentos',
]

const PAYMENT_METHOD_OPTIONS = [
  { value: 'pix', label: 'PIX' },
  { value: 'cash', label: 'Dinheiro' },
  { value: 'credit_card', label: 'Cartão de Crédito' },
  { value: 'debit_card', label: 'Cartão de Débito' },
  { value: 'bank_transfer', label: 'Transferência / TED' },
  { value: 'boleto', label: 'Boleto' },
]

function toCents(value: number): number {
  return Math.round(value * 100)
}

function fromCents(cents: number): string {
  return (cents / 100).toFixed(2)
}

function getLocalTodayIso(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function addMonthsToIsoDate(isoDate: string, monthsToAdd: number): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  if (!y || !m || !d) return isoDate
  const dt = new Date(y, m - 1 + monthsToAdd, d)
  const ry = dt.getFullYear()
  const rm = String(dt.getMonth() + 1).padStart(2, '0')
  const rd = String(dt.getDate()).padStart(2, '0')
  return `${ry}-${rm}-${rd}`
}

function formatBrDate(isoDate: string | null): string {
  if (!isoDate) return '—'
  const parts = isoDate.slice(0, 10).split('-')
  if (parts.length !== 3) return isoDate
  return `${parts[2]}/${parts[1]}/${parts[0]}`
}

function daysUntilDate(isoDate: string | null): number | null {
  if (!isoDate) return null
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number)
  if (!y || !m || !d) return null
  const target = new Date(y, m - 1, d)
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))
}

function extractCounterpartyName(entry: CashEntry): string {
  if (entry.customerName) return entry.customerName
  if (entry.notes) {
    const match = entry.notes.match(/^Cliente\/Empresa:\s*(.+)$/m)
    if (match?.[1]) return match[1].trim()
  }
  return 'Não informado'
}

export function ReceivablesTab({
  organizationId,
  activeSession,
  onRefreshCash,
}: ReceivablesTabProps) {
  const [entries, setEntries] = useState<CashEntry[]>([])
  const [accounts, setAccounts] = useState<CashAccount[]>([])
  const [customers, setCustomers] = useState<Customer[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  )

  // Filters
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [categoryFilter, setCategoryFilter] = useState<string>('all')

  // New receivable modal
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [selectedCustomerId, setSelectedCustomerId] = useState('')
  const [customerSearch, setCustomerSearch] = useState('')
  const [showQuickCustomerForm, setShowQuickCustomerForm] = useState(false)
  const [newCustomerName, setNewCustomerName] = useState('')
  const [newCustomerDocument, setNewCustomerDocument] = useState('')
  const [newCustomerPhone, setNewCustomerPhone] = useState('')
  const [isCreatingCustomer, setIsCreatingCustomer] = useState(false)
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState(RECEIVABLE_CATEGORIES[0])
  const [amountInput, setAmountInput] = useState('')
  const [dueDate, setDueDate] = useState(getLocalTodayIso())
  const [installments, setInstallments] = useState(1)
  const [notes, setNotes] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [isSubmittingCreate, setIsSubmittingCreate] = useState(false)
  const createLockRef = useRef(false)

  // Receive (baixa) modal
  const [receivingEntry, setReceivingEntry] = useState<CashEntry | null>(null)
  const [receiveAmount, setReceiveAmount] = useState('')
  const [receiveAccountId, setReceiveAccountId] = useState('')
  const [receiveMethod, setReceiveMethod] = useState('pix')
  const [receiveDate, setReceiveDate] = useState(getLocalTodayIso())
  const [receiveNotes, setReceiveNotes] = useState('')
  const [launchInOpenSession, setLaunchInOpenSession] = useState(true)
  const [receiveError, setReceiveError] = useState<string | null>(null)
  const [isSubmittingReceive, setIsSubmittingReceive] = useState(false)
  const receiveLockRef = useRef(false)

  // Cancel confirmation
  const [cancelingId, setCancelingId] = useState<string | null>(null)
  const [isCanceling, setIsCanceling] = useState(false)

  const loadData = useCallback(async () => {
    setIsLoading(true)
    const [entriesRes, accountsRes, customersRes] = await Promise.all([
      cashService.listEntries(organizationId),
      cashService.listAccounts(organizationId),
      customerService.list(organizationId),
    ])

    if (entriesRes.success && entriesRes.data) {
      // Exibe apenas cadastros manuais de devedores (nao puxa vendas/orcamentos automaticos)
      setEntries(
        entriesRes.data.filter(
          (e) => e.direction === 'income' && !e.quoteId && !e.inventoryMovementId,
        ),
      )
    }
    if (accountsRes.success && accountsRes.data) {
      const activeAccs = accountsRes.data.filter((a) => a.isActive)
      setAccounts(activeAccs)
      if (activeAccs.length > 0 && !receiveAccountId) {
        setReceiveAccountId(activeAccs[0].id)
      }
    }
    if (customersRes.success && customersRes.data) {
      setCustomers(customersRes.data)
    }
    setIsLoading(false)
  }, [organizationId, receiveAccountId])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const nowDate = useMemo(() => new Date(), [])

  const summary = useMemo(() => {
    let pendingCents = 0
    let overdueCents = 0
    let overdueCount = 0
    let dueSoonCents = 0
    let dueSoonCount = 0
    let receivedCents = 0

    for (const entry of entries) {
      const status = getCashEntryStatus(entry, nowDate)
      if (status === 'cancelled') continue

      const paid = getPaidAmount(entry)
      const pending = getPendingAmount(entry)
      receivedCents += toCents(paid)

      if (pending > 0) {
        const pCents = toCents(pending)
        pendingCents += pCents
        const days = daysUntilDate(entry.dueDate)
        if (days !== null && days < 0) {
          overdueCents += pCents
          overdueCount += 1
        } else if (days !== null && days >= 0 && days <= 7) {
          dueSoonCents += pCents
          dueSoonCount += 1
        }
      }
    }

    return {
      pendingTotal: Number(fromCents(pendingCents)),
      overdueTotal: Number(fromCents(overdueCents)),
      overdueCount,
      dueSoonTotal: Number(fromCents(dueSoonCents)),
      dueSoonCount,
      receivedTotal: Number(fromCents(receivedCents)),
    }
  }, [entries, nowDate])

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase()
    return entries.filter((entry) => {
      const status = getCashEntryStatus(entry, nowDate)
      const days = daysUntilDate(entry.dueDate)
      const isOverdue =
        status !== 'paid' && status !== 'cancelled' && days !== null && days < 0

      if (statusFilter === 'overdue' && !isOverdue) return false
      if (statusFilter === 'pending' && status !== 'pending') return false
      if (statusFilter === 'partial' && status !== 'partial') return false
      if (statusFilter === 'paid' && status !== 'paid') return false
      if (statusFilter === 'canceled' && status !== 'cancelled') return false

      if (categoryFilter !== 'all' && entry.category !== categoryFilter) return false

      if (q) {
        const counterparty = extractCounterpartyName(entry).toLowerCase()
        const desc = entry.description.toLowerCase()
        const cat = entry.category.toLowerCase()
        if (!counterparty.includes(q) && !desc.includes(q) && !cat.includes(q)) {
          return false
        }
      }

      return true
    })
  }, [entries, nowDate, statusFilter, categoryFilter, search])

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase()
    if (!q) return customers
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.document ?? '').toLowerCase().includes(q) ||
        (c.phone ?? '').toLowerCase().includes(q),
    )
  }, [customers, customerSearch])

  const resetCreateForm = () => {
    setSelectedCustomerId('')
    setCustomerSearch('')
    setShowQuickCustomerForm(false)
    setNewCustomerName('')
    setNewCustomerDocument('')
    setNewCustomerPhone('')
    setDescription('')
    setCategory(RECEIVABLE_CATEGORIES[0])
    setAmountInput('')
    setDueDate(getLocalTodayIso())
    setInstallments(1)
    setNotes('')
    setFormError(null)
  }

  const handleQuickCreateCustomer = async () => {
    if (isCreatingCustomer) return
    setFormError(null)

    if (newCustomerName.trim().length < 2) {
      setFormError('Informe o nome do cliente/empresa (mínimo 2 caracteres).')
      return
    }

    setIsCreatingCustomer(true)
    try {
      const cleanDoc = newCustomerDocument.replace(/\D/g, '')
      const res = await customerService.create(organizationId, {
        personType: cleanDoc.length > 11 ? 'company' : 'individual',
        name: newCustomerName.trim(),
        document: newCustomerDocument.trim() || undefined,
        phone: newCustomerPhone.trim() || undefined,
      })
      if (!res.success) {
        setFormError(res.error)
        return
      }
      setCustomers((prev) => [res.data, ...prev])
      setSelectedCustomerId(res.data.id)
      setCustomerSearch('')
      setNewCustomerName('')
      setNewCustomerDocument('')
      setNewCustomerPhone('')
      setShowQuickCustomerForm(false)
    } finally {
      setIsCreatingCustomer(false)
    }
  }

  const handleOpenCreateModal = () => {
    resetCreateForm()
    setShowCreateModal(true)
  }

  const handleCreateReceivable = async (e: React.FormEvent) => {
    e.preventDefault()
    if (createLockRef.current) return

    setFormError(null)

    const selectedCustomer = customers.find((c) => c.id === selectedCustomerId)
    if (!selectedCustomer) {
      setFormError('Consulte e selecione um cliente ou cadastre um novo devedor.')
      return
    }

    const parsedAmount = Number(amountInput.replace(/\./g, '').replace(',', '.'))
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError('Informe um valor válido maior que zero.')
      return
    }
    if (!dueDate) {
      setFormError('Informe a data prevista para recebimento.')
      return
    }

    const cleanDesc = description.trim() || `Recebimento - ${selectedCustomer.name}`

    const totalInstallments = Math.max(1, Math.min(12, Math.floor(installments)))
    const totalCents = toCents(parsedAmount)
    const baseInstallmentCents = Math.floor(totalCents / totalInstallments)
    const remainderCents = totalCents - baseInstallmentCents * totalInstallments

    createLockRef.current = true
    setIsSubmittingCreate(true)

    try {
      for (let i = 0; i < totalInstallments; i++) {
        const currentCents = baseInstallmentCents + (i === totalInstallments - 1 ? remainderCents : 0)
        const installmentDesc =
          totalInstallments > 1 ? `${cleanDesc} (${i + 1}/${totalInstallments})` : cleanDesc
        const installmentDueDate = i === 0 ? dueDate : addMonthsToIsoDate(dueDate, i)

        const res = await cashService.createEntry(organizationId, {
          direction: 'income',
          description: installmentDesc,
          amount: fromCents(currentCents),
          category,
          dueDate: installmentDueDate,
          customerId: selectedCustomer.id,
          notes: notes.trim() || undefined,
        })

        if (!res.success) {
          setFormError(res.error)
          return
        }
      }

      setShowCreateModal(false)
      setFeedback({
        type: 'success',
        message:
          totalInstallments > 1
            ? `${totalInstallments} parcelas de Contas a Receber cadastradas com sucesso!`
            : 'Conta a receber cadastrada com sucesso!',
      })
      await loadData()
      onRefreshCash?.()
    } finally {
      createLockRef.current = false
      setIsSubmittingCreate(false)
    }
  }

  const handleOpenReceiveModal = (entry: CashEntry) => {
    const pending = getPendingAmount(entry)
    setReceivingEntry(entry)
    setReceiveAmount(pending.toFixed(2).replace('.', ','))
    setReceiveMethod('pix')
    setReceiveDate(getLocalTodayIso())
    setReceiveNotes('')
    setLaunchInOpenSession(Boolean(activeSession))
    setReceiveError(null)
    if (accounts.length > 0 && !receiveAccountId) {
      setReceiveAccountId(accounts[0].id)
    }
  }

  const handleConfirmReceive = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!receivingEntry || receiveLockRef.current) return

    setReceiveError(null)
    const parsedVal = Number(receiveAmount.replace(/\./g, '').replace(',', '.'))
    const pending = getPendingAmount(receivingEntry)

    if (!Number.isFinite(parsedVal) || parsedVal <= 0) {
      setReceiveError('Informe um valor de recebimento maior que zero.')
      return
    }
    if (toCents(parsedVal) > toCents(pending)) {
      setReceiveError(
        `O valor informado excede o saldo pendente (${formatCurrency(pending)}).`,
      )
      return
    }
    if (!receiveAccountId) {
      setReceiveError('Selecione a conta financeira de destino.')
      return
    }

    receiveLockRef.current = true
    setIsSubmittingReceive(true)

    try {
      const res = await cashService.registerPayment(organizationId, {
        entryId: receivingEntry.id,
        accountId: receiveAccountId,
        amount: fromCents(toCents(parsedVal)),
        paymentMethod: receiveMethod,
        paidAt: receiveDate,
        availableAt: receiveDate,
        notes: receiveNotes.trim() || undefined,
      })

      if (!res.success) {
        setReceiveError(res.error)
        return
      }

      if (launchInOpenSession && activeSession && receiveMethod === 'cash') {
        const counterparty = extractCounterpartyName(receivingEntry)
        await cashSessionService.recordMovement(organizationId, activeSession.id, {
          type: 'supply',
          amount: parsedVal,
          reason: `Recebimento: ${receivingEntry.description} (${counterparty})`,
        })
      }

      setReceivingEntry(null)
      setFeedback({
        type: 'success',
        message: `Recebimento de ${formatCurrency(parsedVal)} registrado com sucesso!`,
      })
      await loadData()
      onRefreshCash?.()
    } finally {
      receiveLockRef.current = false
      setIsSubmittingReceive(false)
    }
  }

  const handleCancelEntry = async (entryId: string) => {
    if (isCanceling) return
    setIsCanceling(true)
    const res = await cashService.cancelEntry(organizationId, entryId)
    setIsCanceling(false)
    setCancelingId(null)

    if (!res.success) {
      setFeedback({ type: 'error', message: res.error })
      return
    }

    setFeedback({ type: 'success', message: 'Conta a receber cancelada com sucesso.' })
    await loadData()
    onRefreshCash?.()
  }

  return (
    <div className="space-y-6">
      {/* Feedback banner */}
      {feedback && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300'
              : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300'
          }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="ml-4 opacity-70 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                Total a Receber
              </span>
              <Wallet className="h-4 w-4 text-blue-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-zinc-900 dark:text-zinc-100">
              {formatCurrency(summary.pendingTotal)}
            </p>
            <p className="mt-1 text-xs text-zinc-500">Saldo pendente em aberto</p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border border-red-200 bg-red-50/40 dark:border-red-900/40 dark:bg-red-950/20">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-red-600 dark:text-red-400">
                Em Atraso
              </span>
              <AlertCircle className="h-4 w-4 text-red-600 dark:text-red-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-red-700 dark:text-red-300">
              {formatCurrency(summary.overdueTotal)}
            </p>
            <p className="mt-1 text-xs text-red-600/80 dark:text-red-400/80">
              {summary.overdueCount} conta(s) vencida(s)
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border border-amber-200 bg-amber-50/40 dark:border-amber-900/40 dark:bg-amber-950/20">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400">
                Próx. 7 Dias
              </span>
              <Clock className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-amber-800 dark:text-amber-300">
              {formatCurrency(summary.dueSoonTotal)}
            </p>
            <p className="mt-1 text-xs text-amber-700/80 dark:text-amber-400/80">
              {summary.dueSoonCount} conta(s) a vencer
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border border-emerald-200 bg-emerald-50/40 dark:border-emerald-900/40 dark:bg-emerald-950/20">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                Total Recebido
              </span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-emerald-700 dark:text-emerald-300">
              {formatCurrency(summary.receivedTotal)}
            </p>
            <p className="mt-1 text-xs text-emerald-700/80 dark:text-emerald-400/80">
              Valores já liquidados
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Header & Filters */}
      <Card className="rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <CardContent className="p-5 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
                Contas a Receber
              </h2>
              <p className="text-xs text-zinc-500">
                Cadastre valores a receber de clientes ou empresas, acompanhe vencimentos e dê baixa total ou parcial.
              </p>
            </div>
            <Button onClick={handleOpenCreateModal} className="gap-2">
              <Plus className="h-4 w-4" />
              Nova Conta a Receber
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por cliente, empresa ou descrição..."
                className="w-full rounded-lg border border-zinc-300 bg-white py-2 pl-9 pr-3 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            >
              <option value="all">Todos os status</option>
              <option value="overdue">Em atraso</option>
              <option value="pending">Pendentes</option>
              <option value="partial">Parcialmente recebidas</option>
              <option value="paid">Recebidas</option>
              <option value="canceled">Canceladas</option>
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            >
              <option value="all">Todas as categorias</option>
              {RECEIVABLE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          {/* Table */}
          {isLoading ? (
            <div className="py-10 text-center text-sm text-zinc-500">
              Carregando contas a receber...
            </div>
          ) : filteredEntries.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-300 py-10 text-center dark:border-zinc-700">
              <DollarSign className="mx-auto h-8 w-8 text-zinc-400" />
              <p className="mt-2 text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                Nenhuma conta a receber encontrada
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                Clique em &quot;Nova Conta a Receber&quot; para lançar um recebimento de cliente ou empresa.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-zinc-200 text-xs font-semibold uppercase text-zinc-500 dark:border-zinc-800">
                    <th className="py-3 pr-3">Cliente / Empresa</th>
                    <th className="py-3 pr-3">Descrição</th>
                    <th className="py-3 pr-3">Vencimento</th>
                    <th className="py-3 pr-3 text-right">Valor</th>
                    <th className="py-3 pr-3 text-right">Pendente</th>
                    <th className="py-3 pr-3">Status</th>
                    <th className="py-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {filteredEntries.map((entry) => {
                    const status = getCashEntryStatus(entry, nowDate)
                    const paid = getPaidAmount(entry)
                    const pending = getPendingAmount(entry)
                    const days = daysUntilDate(entry.dueDate)
                    const isOverdue =
                      status !== 'paid' && status !== 'cancelled' && days !== null && days < 0
                    const counterparty = extractCounterpartyName(entry)

                    return (
                      <tr
                        key={entry.id}
                        className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40"
                      >
                        <td className="py-3 pr-3 font-medium text-zinc-900 dark:text-zinc-100">
                          <div className="flex items-center gap-2">
                            {entry.customerId ? (
                              <User className="h-3.5 w-3.5 text-blue-500 shrink-0" />
                            ) : (
                              <Building2 className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                            )}
                            <span>{counterparty}</span>
                          </div>
                        </td>
                        <td className="py-3 pr-3">
                          <div className="font-medium text-zinc-800 dark:text-zinc-200">
                            {entry.description}
                          </div>
                          <div className="text-xs text-zinc-500">{entry.category}</div>
                        </td>
                        <td className="py-3 pr-3 whitespace-nowrap">
                          <div className="flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300">
                            <Calendar className="h-3.5 w-3.5 text-zinc-400" />
                            <span>{formatBrDate(entry.dueDate)}</span>
                          </div>
                          {isOverdue && days !== null && (
                            <span className="text-[11px] font-semibold text-red-600 dark:text-red-400">
                              {Math.abs(days)} dia(s) em atraso
                            </span>
                          )}
                          {!isOverdue && status !== 'paid' && status !== 'cancelled' && days === 0 && (
                            <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                              Vence hoje
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-3 text-right font-semibold text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                          {formatCurrency(Number(entry.amount))}
                        </td>
                        <td className="py-3 pr-3 text-right whitespace-nowrap">
                          <span
                            className={`font-semibold ${
                              pending > 0
                                ? 'text-blue-700 dark:text-blue-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {formatCurrency(pending)}
                          </span>
                          {paid > 0 && pending > 0 && (
                            <div className="text-[11px] text-zinc-500">
                              Recebido: {formatCurrency(paid)}
                            </div>
                          )}
                        </td>
                        <td className="py-3 pr-3 whitespace-nowrap">
                          {status === 'paid' && (
                            <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                              Recebido
                            </span>
                          )}
                          {status === 'cancelled' && (
                            <span className="inline-flex rounded-full bg-zinc-200 px-2.5 py-0.5 text-xs font-semibold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                              Cancelado
                            </span>
                          )}
                          {status !== 'paid' && status !== 'cancelled' && isOverdue && (
                            <span className="inline-flex rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-700 dark:bg-red-950/60 dark:text-red-300">
                              Atrasado
                            </span>
                          )}
                          {status === 'partial' && !isOverdue && (
                            <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                              Parcial
                            </span>
                          )}
                          {status === 'pending' && !isOverdue && (
                            <span className="inline-flex rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                              Pendente
                            </span>
                          )}
                        </td>
                        <td className="py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            {status !== 'paid' && status !== 'cancelled' && (
                              <button
                                type="button"
                                onClick={() => handleOpenReceiveModal(entry)}
                                className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 transition"
                              >
                                Receber
                              </button>
                            )}
                            {status !== 'cancelled' && paid === 0 && (
                              cancelingId === entry.id ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={isCanceling}
                                    onClick={() => void handleCancelEntry(entry.id)}
                                    className="rounded-lg bg-red-600 px-2 py-1 text-xs font-semibold text-white hover:bg-red-700"
                                  >
                                    Confirmar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setCancelingId(null)}
                                    className="rounded-lg border border-zinc-300 px-2 py-1 text-xs text-zinc-600 hover:bg-zinc-100"
                                  >
                                    Não
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setCancelingId(entry.id)}
                                  title="Cancelar lançamento"
                                  className="rounded-lg border border-zinc-200 p-1.5 text-zinc-500 hover:border-red-300 hover:text-red-600 transition dark:border-zinc-700"
                                >
                                  <Ban className="h-3.5 w-3.5" />
                                </button>
                              )
                            )}
                          </div>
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

      {/* Modal: Nova Conta a Receber */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl dark:bg-zinc-900">
            <div className="flex items-center justify-between border-b border-zinc-200 pb-3 dark:border-zinc-800">
              <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                Nova Conta a Receber
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="text-zinc-400 hover:text-zinc-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateReceivable} className="mt-4 space-y-4">
              {formError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {formError}
                </div>
              )}

              {/* Devedor: Consultar ou Cadastrar Cliente */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Devedor (Cliente ou Empresa) *
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowQuickCustomerForm((prev) => !prev)}
                    className="text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400"
                  >
                    {showQuickCustomerForm ? 'Voltar para consulta' : '+ Cadastrar novo cliente'}
                  </button>
                </div>

                {showQuickCustomerForm ? (
                  <div className="space-y-2 rounded-xl border border-blue-200 bg-blue-50/40 p-3 dark:border-blue-900/50 dark:bg-blue-950/20">
                    <input
                      type="text"
                      value={newCustomerName}
                      onChange={(e) => setNewCustomerName(e.target.value)}
                      placeholder="Nome do cliente ou empresa *"
                      className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={newCustomerDocument}
                        onChange={(e) => setNewCustomerDocument(e.target.value)}
                        placeholder="CPF/CNPJ (opcional)"
                        className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                      />
                      <input
                        type="text"
                        value={newCustomerPhone}
                        onChange={(e) => setNewCustomerPhone(e.target.value)}
                        placeholder="Telefone / WhatsApp (opcional)"
                        className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                      />
                    </div>
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        disabled={isCreatingCustomer}
                        onClick={() => void handleQuickCreateCustomer()}
                      >
                        {isCreatingCustomer ? 'Cadastrando...' : 'Salvar e Selecionar Cliente'}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                      <input
                        type="text"
                        value={customerSearch}
                        onChange={(e) => setCustomerSearch(e.target.value)}
                        placeholder="Consultar cliente por nome, CPF/CNPJ ou telefone..."
                        className="w-full rounded-lg border border-zinc-300 bg-white py-1.5 pl-8 pr-3 text-xs text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                      />
                    </div>
                    <select
                      value={selectedCustomerId}
                      onChange={(e) => setSelectedCustomerId(e.target.value)}
                      className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                    >
                      <option value="">
                        {filteredCustomers.length === 0
                          ? 'Nenhum cliente encontrado — clique em "+ Cadastrar novo cliente"'
                          : 'Selecione o cliente devedor...'}
                      </option>
                      {filteredCustomers.map((c) => {
                        const hasPending = entries.some(
                          (e) =>
                            e.customerId === c.id &&
                            !e.canceledAt &&
                            getPendingAmount(e) > 0,
                        )
                        return (
                          <option key={c.id} value={c.id}>
                            {c.name}
                            {c.document ? ` (${c.document})` : ''}
                            {hasPending ? ' — Inadimplente em Contas a Receber' : ''}
                          </option>
                        )
                      })}
                    </select>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Valor Total (R$) *
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    placeholder="0,00"
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Data para Recebimento *
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Categoria
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                  >
                    {RECEIVABLE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Parcelas
                  </label>
                  <select
                    value={installments}
                    onChange={(e) => setInstallments(Number(e.target.value))}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                  >
                    {Array.from({ length: 12 }, (_, idx) => idx + 1).map((n) => (
                      <option key={n} value={n}>
                        {n === 1 ? '1x (Parcela única)' : `${n}x mensais`}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  Descrição
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ex.: Mensalidade, Nota Fiscal 123, Serviço prestado..."
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  Observações (opcional)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Detalhes adicionais sobre o recebimento..."
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setShowCreateModal(false)}
                >
                  Cancelar
                </Button>
                <Button type="submit" disabled={isSubmittingCreate}>
                  {isSubmittingCreate ? 'Salvando...' : 'Salvar Conta a Receber'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Registrar Recebimento (Baixa) */}
      {receivingEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-zinc-900">
            <div className="flex items-center justify-between border-b border-zinc-200 pb-3 dark:border-zinc-800">
              <div>
                <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                  Registrar Recebimento
                </h3>
                <p className="text-xs text-zinc-500">
                  {extractCounterpartyName(receivingEntry)} — {receivingEntry.description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReceivingEntry(null)}
                className="text-zinc-400 hover:text-zinc-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmReceive} className="mt-4 space-y-4">
              {receiveError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {receiveError}
                </div>
              )}

              <div className="rounded-xl bg-zinc-50 p-3 text-xs dark:bg-zinc-800/60">
                <div className="flex justify-between">
                  <span className="text-zinc-500">Saldo pendente:</span>
                  <span className="font-bold text-zinc-900 dark:text-zinc-100">
                    {formatCurrency(getPendingAmount(receivingEntry))}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Valor Recebido (R$) *
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={receiveAmount}
                    onChange={(e) => setReceiveAmount(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Data do Recebimento *
                  </label>
                  <input
                    type="date"
                    value={receiveDate}
                    onChange={(e) => setReceiveDate(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Forma de Pagamento
                  </label>
                  <select
                    value={receiveMethod}
                    onChange={(e) => setReceiveMethod(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                  >
                    {PAYMENT_METHOD_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Conta de Destino
                  </label>
                  <select
                    value={receiveAccountId}
                    onChange={(e) => setReceiveAccountId(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                  >
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {activeSession && receiveMethod === 'cash' && (
                <label className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/60 p-2.5 text-xs font-medium text-emerald-800 cursor-pointer dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
                  <input
                    type="checkbox"
                    checked={launchInOpenSession}
                    onChange={(e) => setLaunchInOpenSession(e.target.checked)}
                    className="h-4 w-4 rounded border-emerald-400 text-emerald-600"
                  />
                  <span>Registrar entrada em dinheiro no Caixa Aberto</span>
                </label>
              )}

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  Observações (opcional)
                </label>
                <input
                  type="text"
                  value={receiveNotes}
                  onChange={(e) => setReceiveNotes(e.target.value)}
                  placeholder="Comprovante, referência..."
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setReceivingEntry(null)}
                >
                  Cancelar
                </Button>
                <Button type="submit" disabled={isSubmittingReceive}>
                  {isSubmittingReceive ? 'Registrando...' : 'Confirmar Recebimento'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
