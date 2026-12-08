import { useCallback, useEffect, useState } from 'react'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { ChevronDown, LogOut, UserCog, Zap } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ConfirmActionDialog } from '@shared/components/ConfirmActionDialog'
import { useAuth } from '@modules/auth/context/AuthContext'
import { useOrganization } from '@modules/organizations/context/OrganizationContext'
import { isSystemOwner } from '@shared/utils/system-owner'
import { SYSTEM_ACCESS_PLAN_NAMES } from '@modules/organizations/services/organization.service'
import { buildScopedCacheKey, PLAN_INVALIDATION_EVENT, swrCache } from '@shared/lib/swr-cache'
import {
  isOrganizationInTrial,
  organizationBillingService,
  type OrganizationBillingInfo,
} from '@modules/organizations/services/organization-billing.service'
import { PixPaymentCheckoutModal } from '@modules/companies/components/PixPaymentCheckoutModal'
import { calculateCompanyLicenseStatus } from '@modules/companies/utils/license.utils'
import type { ServiceResult } from '@shared/types/common'

type ProfileMenuProps = {
  displayName: string
  email?: string
  avatarUrl?: string | null
  variant?: 'dashboard' | 'header' | 'sidebar'
  onSignOut?: () => Promise<ServiceResult<void>>
}

function formatDatePtBr(dateStr: string): string {
  const clean = dateStr.trim()
  const ymdMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(clean)
  if (ymdMatch) {
    return `${ymdMatch[3]}/${ymdMatch[2]}/${ymdMatch[1]}`
  }
  const d = new Date(clean)
  if (!isNaN(d.getTime())) {
    const day = String(d.getDate()).padStart(2, '0')
    const month = String(d.getMonth() + 1).padStart(2, '0')
    const year = d.getFullYear()
    return `${day}/${month}/${year}`
  }
  return clean
}

export function ProfileMenu({
  displayName,
  email,
  avatarUrl,
  variant = 'header',
  onSignOut,
}: ProfileMenuProps) {
  const [isSignOutDialogOpen, setIsSignOutDialogOpen] = useState(false)
  const [isCheckoutModalOpen, setIsCheckoutModalOpen] = useState(false)
  const [billingInfo, setBillingInfo] = useState<OrganizationBillingInfo | null>(null)
  const {
    currentOrganization,
    userRole,
    isLoading: isOrgLoading,
    isRefreshing: isOrgRefreshing,
  } = useOrganization()
  const { user } = useAuth()
  const isAdmin = userRole === 'owner' || userRole === 'admin' || isSystemOwner(user)

  const loadBilling = useCallback(
    async (force = false) => {
      if (!currentOrganization?.id) {
        setBillingInfo(null)
        return
      }
      const cacheKey = buildScopedCacheKey(
        { userId: user?.id, organizationId: currentOrganization.id },
        'billing-info',
      )
      const info = await swrCache.fetch(
        cacheKey,
        () =>
          organizationBillingService.getBillingInfo({
            id: currentOrganization.id,
            name: currentOrganization.name,
            trialEndsAt: currentOrganization.trialEndsAt,
          }),
        { staleTimeMs: 30_000, force },
      )
      setBillingInfo(info)
    },
    [currentOrganization?.id, currentOrganization?.name, currentOrganization?.trialEndsAt, user?.id],
  )

  useEffect(() => {
    let isCurrent = true
    void loadBilling(false).catch(() => {
      if (isCurrent) setBillingInfo(null)
    })

    const handleSync = () => {
      void loadBilling(true).catch(() => {})
    }
    window.addEventListener(PLAN_INVALIDATION_EVENT, handleSync)
    window.addEventListener('organization-billing-updated', handleSync)

    return () => {
      isCurrent = false
      window.removeEventListener(PLAN_INVALIDATION_EVENT, handleSync)
      window.removeEventListener('organization-billing-updated', handleSync)
    }
  }, [loadBilling])

  const effectiveAccessPlanId = currentOrganization?.accessPlanId || null
  const effectiveAccessPlanName =
    currentOrganization?.accessPlanName ||
    (effectiveAccessPlanId ? SYSTEM_ACCESS_PLAN_NAMES[effectiveAccessPlanId] : null) ||
    null
  const effectiveTrialEndsAt =
    currentOrganization?.trialEndsAt ?? billingInfo?.trialEndsAt ?? null

  const licenseStatus = calculateCompanyLicenseStatus(
    effectiveTrialEndsAt,
    currentOrganization?.isActive,
  )
  const shouldShowRenewButton =
    isAdmin &&
    licenseStatus.status !== 'unlimited' &&
    licenseStatus.daysRemaining <= 3

  const hasActiveContractPlan = Boolean(
    billingInfo?.contract &&
      billingInfo.contract.status !== 'cancelled' &&
      !billingInfo.isTrial &&
      !isOrganizationInTrial(billingInfo.contract.trialEndsAt),
  )
  const hasPaidInvoices = Boolean(
    billingInfo?.paidInvoices && billingInfo.paidInvoices.some((inv) => inv.amount > 0),
  )
  const hasPlan = Boolean(
    effectiveAccessPlanId ||
      effectiveAccessPlanName ||
      hasActiveContractPlan ||
      hasPaidInvoices,
  )
  const isTrialPeriod = Boolean(
    isOrganizationInTrial(effectiveTrialEndsAt) || billingInfo?.isTrial,
  )
  const shouldShowSubscribeButton = isTrialPeriod && !hasPlan

  const isPlanLoading = (isOrgLoading || isOrgRefreshing) && !effectiveAccessPlanName
  const rawPlanName = isPlanLoading
    ? 'Carregando...'
    : effectiveAccessPlanName ||
      billingInfo?.contract?.planName ||
      (isTrialPeriod ? 'Avaliação' : 'Sem plano')
  const planName = rawPlanName.replace(/^Plano\s+/i, '').trim() || 'Sem plano'

  const { expirationLabel, expirationDate } = (() => {
    if (billingInfo?.isTrial && billingInfo.trialEndsAt) {
      return {
        expirationLabel: 'Teste até',
        expirationDate: formatDatePtBr(billingInfo.trialEndsAt),
      }
    }

    if (effectiveTrialEndsAt) {
      const endMs = new Date(effectiveTrialEndsAt).getTime()
      const isFuture = !isNaN(endMs) && endMs >= Date.now()
      return {
        expirationLabel: isFuture ? 'Teste até' : 'Encerra em',
        expirationDate: formatDatePtBr(effectiveTrialEndsAt),
      }
    }

    if (billingInfo?.unpaidInvoices && billingInfo.unpaidInvoices.length > 0) {
      const sorted = [...billingInfo.unpaidInvoices].sort((a, b) =>
        a.dueDate.localeCompare(b.dueDate),
      )
      return {
        expirationLabel: 'Encerra em',
        expirationDate: formatDatePtBr(sorted[0].dueDate),
      }
    }

    if (billingInfo?.contract) {
      if (billingInfo.contract.trialEndsAt) {
        return {
          expirationLabel: 'Teste até',
          expirationDate: formatDatePtBr(billingInfo.contract.trialEndsAt),
        }
      }
      if (billingInfo.contract.billingDay) {
        const now = new Date()
        const targetDay = Math.min(Math.max(billingInfo.contract.billingDay, 1), 28)
        let targetDate = new Date(now.getFullYear(), now.getMonth(), targetDay)
        if (targetDate.getTime() < now.getTime()) {
          targetDate = new Date(now.getFullYear(), now.getMonth() + 1, targetDay)
        }
        return {
          expirationLabel: 'Encerra em',
          expirationDate: formatDatePtBr(targetDate.toISOString()),
        }
      }
    }

    if (hasPlan) {
      return {
        expirationLabel: 'Situação',
        expirationDate: 'Ativo',
      }
    }

    const fallbackDate = new Date()
    fallbackDate.setDate(fallbackDate.getDate() + 14)
    return {
      expirationLabel: 'Teste até',
      expirationDate: formatDatePtBr(fallbackDate.toISOString()),
    }
  })()

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          aria-label="Meu Perfil"
          className="inline-flex min-h-11 items-center gap-2 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-slate-100/80 dark:hover:bg-slate-800/80 cursor-pointer"
        >
          <span className="relative flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full bg-white dark:bg-slate-900 ring-2 ring-slate-200 dark:ring-slate-700 shadow-2xs overflow-hidden">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={`Foto de ${displayName}`}
                className="h-full w-full rounded-full object-cover"
              />
            ) : (
              <img
                src="/directgest-mark.png"
                alt="Direct Gest"
                className="h-full w-full object-contain p-1"
              />
            )}
          </span>
          <span className="hidden sm:flex flex-col min-w-0 text-left">
            <span className="block truncate text-xs font-bold text-slate-800 dark:text-white max-w-[130px]">
              {displayName}
            </span>
            <span className="block truncate text-[10px] text-slate-500 dark:text-slate-400 max-w-[130px]">
              {email || 'Acesso Autorizado'}
            </span>
          </span>
          <ChevronDown aria-hidden="true" className="h-3.5 w-3.5 text-slate-400 shrink-0" />
        </button>
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          side={variant === 'sidebar' ? 'right' : 'bottom'}
          sideOffset={8}
          className="z-50 w-76 sm:w-80 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-0 shadow-xl shadow-slate-900/15 dark:shadow-black/60"
        >
          {/* TOPO CENTRALIZADO: FOTO DO USUÁRIO, NOME, EMAIL, PLANO E DATA */}
          <div className="flex flex-col items-center px-6 pt-6 pb-5 text-center">
            <div className="mb-3 flex h-16 w-16 items-center justify-center overflow-hidden rounded-full bg-white dark:bg-slate-900 ring-2 ring-slate-200 dark:ring-slate-700 shadow-2xs">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={`Foto de ${displayName}`}
                  className="h-full w-full rounded-full object-cover"
                />
              ) : (
                <img
                  src="/directgest-mark.png"
                  alt="Direct Gest"
                  className="h-full w-full object-contain p-2"
                />
              )}
            </div>

            <DropdownMenu.Item asChild>
              <Link
                to="/profile"
                className="block max-w-full text-base sm:text-lg font-bold leading-snug text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 outline-none cursor-pointer"
              >
                {displayName}
              </Link>
            </DropdownMenu.Item>

            {email && (
              <span className="mt-0.5 block max-w-full truncate text-xs font-medium text-slate-500 dark:text-slate-400">
                {email}
              </span>
            )}

            {/* PLANO E DATA DE ENCERRAMENTO (APENAS PARA ADMINISTRADOR / DONO) */}
            {isAdmin && (
              <>
                <div className="mt-5 grid w-full grid-cols-2 items-center">
                  <div className="pr-3 text-center">
                    <span className="block text-[11px] font-medium text-slate-400 dark:text-slate-500">
                      Plano
                    </span>
                    <span className="mt-0.5 block truncate text-sm font-bold text-slate-900 dark:text-white">
                      {planName}
                    </span>
                  </div>
                  <div className="border-l border-slate-200 dark:border-slate-700 pl-3 text-center">
                    <span className="block text-[11px] font-medium text-slate-400 dark:text-slate-500">
                      {expirationLabel}
                    </span>
                    <span className="mt-0.5 block text-sm font-bold text-slate-900 dark:text-white">
                      {expirationDate}
                    </span>
                  </div>
                </div>

                {/* BOTÃO ASSINE / RENOVE AGORA VIA PIX MERCADO PAGO (APENAS ADMIN E FALTANDO <= 3 DIAS) */}
                {shouldShowRenewButton && (
                  <div className="mt-4 w-full text-center">
                    <button
                      type="button"
                      onClick={() => setIsCheckoutModalOpen(true)}
                      className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 active:from-emerald-700 active:to-teal-700 px-5 py-2.5 text-xs font-bold uppercase tracking-wide text-white shadow-md shadow-emerald-600/20 transition-all outline-none"
                    >
                      <Zap className="h-3.5 w-3.5 fill-current text-amber-300" />
                      <span>{shouldShowSubscribeButton ? 'Assine Agora via PIX' : 'Renovar Licença via PIX'}</span>
                    </button>
                    <p className="mt-1.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                      {licenseStatus.daysRemaining > 0
                        ? licenseStatus.daysRemaining === 1
                          ? 'Falta 1 dia de acesso'
                          : `Faltam ${licenseStatus.daysRemaining} dias de acesso`
                        : licenseStatus.status === 'grace_period'
                          ? `Licença vencida • Carência (${licenseStatus.graceDaysRemaining}d para bloqueio)`
                          : 'Acesso vencido (0 dias restantes)'}
                    </p>
                  </div>
                )}
              </>
            )}
          </div>

          {/* LISTA DE OPÇÕES INFERIOR */}
          <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200">
            <DropdownMenu.Item asChild>
              <Link
                to="/profile"
                className="flex w-full cursor-pointer items-center gap-2.5 px-6 py-3 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/70 outline-none"
              >
                <UserCog aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" />
                <span>Configuração de Perfil</span>
              </Link>
            </DropdownMenu.Item>

            {onSignOut && (
              <DropdownMenu.Item
                onSelect={() => {
                  setIsSignOutDialogOpen(true)
                }}
                className="flex w-full cursor-pointer items-center gap-2 px-6 py-3 text-red-600 dark:text-red-400 transition-colors hover:bg-red-50 dark:hover:bg-red-950/40 outline-none"
              >
                <LogOut aria-hidden="true" className="h-3.5 w-3.5" />
                <span>Sair da Conta</span>
              </DropdownMenu.Item>
            )}
          </div>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
      {onSignOut && (
        <ConfirmActionDialog
          open={isSignOutDialogOpen}
          title="Sair do sistema?"
          description="Tem certeza de que deseja encerrar sua sessão?"
          confirmLabel="Sim, sair"
          onCancel={() => {
            setIsSignOutDialogOpen(false)
          }}
          onConfirm={onSignOut}
        />
      )}

      {/* MODAL DE CHECKOUT PIX MERCADO PAGO */}
      <PixPaymentCheckoutModal
        isOpen={isCheckoutModalOpen}
        onClose={() => setIsCheckoutModalOpen(false)}
        initialPlanId={effectiveAccessPlanId}
      />
    </DropdownMenu.Root>
  )
}
