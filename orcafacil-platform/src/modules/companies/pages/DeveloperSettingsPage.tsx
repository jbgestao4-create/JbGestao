import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Building2,
  Image as ImageIcon,
  Headset,
  ShieldCheck,
  ArrowRight,
  Layers,
  BellRing,
  GitBranch,
  Settings,
  Activity,
  ToggleLeft,
  ToggleRight,
  CheckCircle2,
  XCircle,
  X,
  Loader2,
} from 'lucide-react'
import { useAuth } from '@modules/auth/context/AuthContext'
import { useOrganization } from '@modules/organizations/context/OrganizationContext'
import { isSystemOwner } from '@shared/utils/system-owner'
import { suggestionService } from '@modules/suggestions/services/suggestion.service'
import { companyManagementService } from '../services/company-management.service'
import { announcementService, type SystemAnnouncement } from '@shared/services/announcement.service'
import { systemMaintenanceService } from '@shared/services/system-maintenance.service'
import { systemNotificationService } from '@shared/services/system-notification.service'
import { systemUpdateService } from '@shared/services/system-update.service'
import { useSystemVersion } from '@shared/hooks/useSystemVersion'
import { systemSettingsService } from '@shared/services/system-settings.service'
import { siteAccessTrackerService } from '@shared/services/site-access-tracker.service'
import { formatUnreadSuggestionCount } from '@modules/suggestions/utils/suggestion.utils'

export function DeveloperSettingsPage() {
  const { user } = useAuth()
  const { currentOrganization } = useOrganization()
  const { version: systemVersion } = useSystemVersion()
  const navigate = useNavigate()

  const [companiesCount, setCompaniesCount] = useState<number | null>(null)
  const [activeAnnouncementsCount, setActiveAnnouncementsCount] = useState<number | null>(null)
  const [unreadSuggestionsCount, setUnreadSuggestionsCount] = useState(0)
  const [totalSuggestionsCount, setTotalSuggestionsCount] = useState<number | null>(null)
  const [isMaintenanceActive, setIsMaintenanceActive] = useState(false)
  const [activeNotificationsCount, setActiveNotificationsCount] = useState<number | null>(null)
  const [updatesCount, setUpdatesCount] = useState<number | null>(null)
  const [siteVisitsToday, setSiteVisitsToday] = useState<number | null>(null)
  const [inactivityMinutes, setInactivityMinutes] = useState<number>(() =>
    systemSettingsService.getLocalInactivityTimeoutMinutes(),
  )
  const [sitePlanSignupEnabled, setSitePlanSignupEnabled] = useState<boolean>(() =>
    systemSettingsService.getLocalSitePlanSignupEnabled(),
  )
  const [isPlanSignupModalOpen, setIsPlanSignupModalOpen] = useState(false)
  const [isSavingPlanSignup, setIsSavingPlanSignup] = useState(false)
  const [planSignupFeedback, setPlanSignupFeedback] = useState<{
    type: 'success' | 'error'
    text: string
  } | null>(null)

  useEffect(() => {
    let isMounted = true

    const loadStats = async () => {
      try {
        const [compRes, annRes, maintRes, notifRes, updRes, inactRes, planSignupRes, siteStats] =
          await Promise.all([
            companyManagementService.listAll(),
            announcementService.listAll(),
            systemMaintenanceService.getStatus(),
            systemNotificationService.listAll(),
            systemUpdateService.listAll(),
            systemSettingsService.getInactivitySettings(),
            systemSettingsService.getSitePlanSignupSettings(),
            siteAccessTrackerService.getAccessStats().catch(() => null),
          ])

        if (isMounted) {
          if (siteStats) {
            setSiteVisitsToday(siteStats.todayVisits)
          }
          if (inactRes.success && inactRes.data) {
            setInactivityMinutes(inactRes.data.timeoutMinutes)
          }
          if (planSignupRes.success && planSignupRes.data) {
            setSitePlanSignupEnabled(planSignupRes.data.enabled)
          }
          if (compRes.success && compRes.data) {
            setCompaniesCount(compRes.data.length)
          }
          if (annRes.success && annRes.data) {
            setActiveAnnouncementsCount(annRes.data.filter((a: SystemAnnouncement) => a.isActive).length)
          }
          if (maintRes.success && maintRes.data) {
            setIsMaintenanceActive(maintRes.data.enabled)
          }
          if (notifRes.success && notifRes.data) {
            setActiveNotificationsCount(notifRes.data.filter((n) => n.isActive).length)
          }
          if (updRes.success && updRes.data) {
            setUpdatesCount(updRes.data.length)
          }
        }

        if (currentOrganization?.id) {
          const [unreadRes, allSugRes] = await Promise.all([
            suggestionService.getUnreadCount(currentOrganization.id),
            suggestionService.list(currentOrganization.id),
          ])
          if (isMounted) {
            if (unreadRes.success) {
              setUnreadSuggestionsCount(unreadRes.data)
            }
            if (allSugRes.success && allSugRes.data) {
              setTotalSuggestionsCount(allSugRes.data.length)
            }
          }
        }
      } catch {
        // Silently handle stats loading
      }
    }

    void loadStats()

    return () => {
      isMounted = false
    }
  }, [currentOrganization?.id])

  if (!isSystemOwner(user)) {
    return (
      <div className="py-20 max-w-lg mx-auto text-center space-y-4">
        <div className="w-16 h-16 mx-auto rounded-full bg-red-100 text-red-600 dark:bg-red-950/50 dark:text-red-400 flex items-center justify-center">
          <ShieldCheck className="w-8 h-8" />
        </div>
        <h1 className="text-xl font-bold text-gray-900 dark:text-white">Acesso Restrito ao Desenvolvedor</h1>
        <p className="text-sm text-gray-500 dark:text-slate-400">
          Este módulo é restrito exclusivamente ao desenvolvedor e proprietário da plataforma.
        </p>
        <button
          type="button"
          onClick={() => void navigate('/dashboard')}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition cursor-pointer"
        >
          Voltar ao Início
        </button>
      </div>
    )
  }

  const developerOptions = [
    {
      id: 'companies',
      title: 'Empresas Cadastradas',
      badge: companiesCount !== null ? `${companiesCount} cadastradas • Termos & Aceites` : 'Termos & Aceites',
      badgeColor: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
      description:
        'Gerencie as empresas cadastradas, contratos de locação, faturas mensais, controle financeiro de pagamentos, termos de adesão dos planos e auditoria de aceites digitais (SHA-256).',
      actionText: 'Acessar Empresas',
      path: '/admin/companies',
      icon: Building2,
      iconBg: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-400',
      cardHoverBorder: 'hover:border-indigo-400 dark:hover:border-indigo-600',
      accentColor: 'indigo',
    },
    {
      id: 'announcements',
      title: 'Anúncios',
      badge: activeAnnouncementsCount !== null ? `${activeAnnouncementsCount} ativos` : undefined,
      badgeColor: 'bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300',
      description:
        'Crie, edite e organize os comunicados, novidades e anúncios promocionais exibidos no carrossel da tela inicial (3s) e da tela de login (8s).',
      actionText: 'Gerenciar Anúncios',
      path: '/admin/announcements',
      icon: ImageIcon,
      iconBg: 'bg-purple-50 text-purple-600 dark:bg-purple-950/70 dark:text-purple-400',
      cardHoverBorder: 'hover:border-purple-400 dark:hover:border-purple-600',
      accentColor: 'purple',
    },
    {
      id: 'support',
      title: 'Suporte',
      badge:
        unreadSuggestionsCount > 0
          ? `${formatUnreadSuggestionCount(unreadSuggestionsCount)} novas`
          : totalSuggestionsCount !== null
            ? `${totalSuggestionsCount} chamados`
            : undefined,
      badgeColor:
        unreadSuggestionsCount > 0
          ? 'bg-amber-500 text-white animate-pulse'
          : 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
      description:
        'Acompanhe, responda e gerencie chamados, dúvidas e solicitações de suporte enviadas pelos usuários e empresas da plataforma.',
      actionText: 'Acessar Suporte',
      path: '/suggestions',
      icon: Headset,
      iconBg: 'bg-amber-50 text-amber-600 dark:bg-amber-950/70 dark:text-amber-400',
      cardHoverBorder: 'hover:border-amber-400 dark:hover:border-amber-600',
      accentColor: 'amber',
    },
    {
      id: 'system-notifications',
      title: 'Notificação do Sistema',
      badge: isMaintenanceActive
        ? '⚠️ Manutenção Ativa'
        : activeNotificationsCount !== null && activeNotificationsCount > 0
          ? `${activeNotificationsCount} notificações ativas`
          : '🟢 Sistema Operacional',
      badgeColor: isMaintenanceActive
        ? 'bg-rose-500 text-white animate-pulse'
        : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
      description:
        'Ative ou desative o Modo de Manutenção de emergência temporária em tela cheia e envie mensagens ou comunicados direcionados a organizações ou funcionários específicos.',
      actionText: 'Gerenciar Notificações',
      path: '/admin/system-notifications',
      icon: BellRing,
      iconBg: isMaintenanceActive
        ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/70 dark:text-rose-400'
        : 'bg-rose-50 text-rose-600 dark:bg-rose-950/70 dark:text-rose-400',
      cardHoverBorder: 'hover:border-rose-400 dark:hover:border-rose-600',
      accentColor: 'rose',
    },
    {
      id: 'system-updates',
      title: 'Atualização do Sistema',
      badge: updatesCount !== null ? `${systemVersion} • ${updatesCount} entregas` : systemVersion,
      badgeColor: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-300 font-mono font-bold',
      description:
        'Acompanhe e registre o histórico completo de releases, novidades e correções do software, definindo a versão atual exibida em tempo real no topo do sistema.',
      actionText: 'Ver Atualizações',
      path: '/admin/system-updates',
      icon: GitBranch,
      iconBg: 'bg-cyan-50 text-cyan-600 dark:bg-cyan-950/70 dark:text-cyan-400',
      cardHoverBorder: 'hover:border-cyan-400 dark:hover:border-cyan-600',
      accentColor: 'cyan',
    },
    {
      id: 'site-access',
      title: 'Acessos ao Site (Diário / Mensal)',
      badge: siteVisitsToday !== null ? `${siteVisitsToday} acessos hoje` : 'Estatísticas',
      badgeColor: 'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 font-semibold',
      description:
        'Acompanhe e calcule todos os acessos de endereços IP no site controlesoft.vercel.app, tanto diários quanto mensais, páginas mais visitadas e fluxo em tempo real.',
      actionText: 'Ver Métricas de Acessos',
      path: '/admin/site-access',
      icon: Activity,
      iconBg: 'bg-blue-50 text-blue-600 dark:bg-blue-950/70 dark:text-blue-400',
      cardHoverBorder: 'hover:border-blue-400 dark:hover:border-blue-600',
      accentColor: 'blue',
    },
    {
      id: 'audit-logs',
      title: 'Logs de Auditoria (Audit Logs)',
      badge: 'Imutável • LGPD',
      badgeColor: 'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 font-semibold',
      description:
        'Consulte ações, cliques críticos e alterações de dados filtradas por empresa, funcionário, módulo e período, com comparação visual Antes/Depois e exportação CSV.',
      actionText: 'Consultar Logs de Auditoria',
      path: '/admin/audit-logs',
      icon: ShieldCheck,
      iconBg: 'bg-blue-50 text-blue-600 dark:bg-blue-950/70 dark:text-blue-400',
      cardHoverBorder: 'hover:border-blue-400 dark:hover:border-blue-600',
      accentColor: 'blue',
    },
    {
      id: 'system-settings',
      title: 'Configuração do Sistema',
      badge: `${inactivityMinutes} min de inatividade`,
      badgeColor: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 font-semibold',
      description:
        'Ajuste o tempo limite de bloqueio por inatividade de sessão e gerencie as configurações de diagnóstico técnico e inteligência artificial da plataforma.',
      actionText: 'Acessar Configurações',
      path: '/admin/system-settings',
      icon: Settings,
      iconBg: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-400',
      cardHoverBorder: 'hover:border-emerald-400 dark:hover:border-emerald-600',
      accentColor: 'emerald',
    },
  ]

  return (
    <div className="space-y-6 pb-12">
      {/* HEADER PRINCIPAL */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-500 to-blue-600 text-white flex items-center justify-center shrink-0 shadow-md">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold text-gray-900 dark:text-white tracking-tight">
                  Configurações de Desenvolvedor
                </h1>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                  <ShieldCheck className="w-3 h-3" /> Superadmin
                </span>
              </div>
              <p className="mt-1 text-sm text-gray-500 dark:text-slate-400 max-w-2xl">
                Central administrativa e de controle da plataforma. Escolha uma das opções abaixo para gerenciar empresas, anúncios, sugestões, notificações ou atualizações do sistema.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void navigate('/admin/site-access')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/60 dark:hover:bg-blue-900/60 border border-blue-200/80 dark:border-blue-800 rounded-lg transition shadow-xs cursor-pointer"
              title="Calcular e visualizar acessos diários e mensais por IP no site controlesoft.vercel.app"
            >
              <Activity className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>Acessos ao Site (Diário / Mensal)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setPlanSignupFeedback(null)
                setIsPlanSignupModalOpen(true)
              }}
              className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg border transition shadow-xs cursor-pointer ${
                sitePlanSignupEnabled
                  ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 border-emerald-200/80 dark:border-emerald-800'
                  : 'text-amber-800 dark:text-amber-300 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 border-amber-200/80 dark:border-amber-800'
              }`}
              title="Habilitar ou desabilitar o cadastro e compra online de planos no site"
            >
              {sitePlanSignupEnabled ? (
                <ToggleRight className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <ToggleLeft className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              )}
              <span>Habilitar cadastro no site de plano</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                  sitePlanSignupEnabled
                    ? 'bg-emerald-600 text-white'
                    : 'bg-amber-600 text-white'
                }`}
              >
                {sitePlanSignupEnabled ? 'Ativo' : 'Desativado'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void navigate('/dashboard')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
            >
              Ir para Tela Inicial
            </button>
          </div>
        </div>
      </div>

      {/* CARDS DE ACESSO AOS MÓDULOS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
        {developerOptions.map((opt) => {
          const Icon = opt.icon
          return (
            <div key={opt.id} className="flex w-full">
              <article
                onClick={() => void navigate(opt.path)}
                className={`group relative flex w-full min-h-[240px] sm:min-h-[260px] flex-col justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 sm:p-5 shadow-[0_1px_3px_rgba(0,0,0,0.05)] transition-all cursor-pointer ${opt.cardHoverBorder} hover:shadow-sm select-none`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <span className={`flex h-11 w-11 items-center justify-center rounded-lg ${opt.iconBg} transition-transform group-hover:scale-105 duration-200`}>
                      <Icon className="h-5 w-5" />
                    </span>
                    {opt.badge && (
                      <span className={`px-2 py-1 rounded-md text-[10px] font-semibold ${opt.badgeColor}`}>
                        {opt.badge}
                      </span>
                    )}
                  </div>

                  <div className="mt-5">
                    <h2 className="text-base font-bold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                      {opt.title}
                    </h2>
                    <p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400 line-clamp-3">
                      {opt.description}
                    </p>
                  </div>
                </div>

                <div className="mt-auto pt-5">
                  <div className="flex min-h-10 items-center justify-between gap-2 rounded-lg bg-slate-50 text-slate-700 group-hover:bg-blue-100 group-hover:text-blue-800 dark:bg-slate-800/60 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-blue-300 px-3 py-2 text-xs font-semibold transition-colors">
                    <span>{opt.actionText}</span>
                    <ArrowRight className="h-4 w-4 shrink-0" />
                  </div>
                </div>
              </article>
            </div>
          )
        })}
      </div>

      {/* PAINEL DE INFORMAÇÕES DE DESENVOLVEDOR */}
      <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 rounded-2xl p-6">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Layers className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          Acesso e Permissões do Desenvolvedor
        </h3>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          Sua conta atua como Proprietário do Sistema com privilégios de Superadmin irrestrito. Você pode navegar em qualquer empresa cadastrada para realizar testes operacionais ou alterar planos e módulos em tempo real. Os registros cadastrados em uma empresa não vazam para outras organizações.
        </p>
      </div>

      {/* MODAL: HABILITAR / DESABILITAR CADASTRO DE PLANO NO SITE */}
      {isPlanSignupModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl">
            <div className="flex items-center justify-between bg-[#0F294A] px-6 py-4 text-white">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F5820D] text-white shadow-sm">
                  {sitePlanSignupEnabled ? (
                    <ToggleRight className="h-5 w-5" />
                  ) : (
                    <ToggleLeft className="h-5 w-5" />
                  )}
                </div>
                <div>
                  <h2 className="text-base font-extrabold tracking-tight">
                    Cadastro de Planos no Site
                  </h2>
                  <p className="text-xs text-slate-300">
                    Controle a disponibilidade da compra e cadastro online em Escolher Plano
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsPlanSignupModalOpen(false)}
                aria-label="Fechar"
                className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white transition cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div
                className={`rounded-xl border p-4 flex items-start gap-3 ${
                  sitePlanSignupEnabled
                    ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-900/60 dark:bg-emerald-950/30'
                    : 'border-amber-200 bg-amber-50/70 dark:border-amber-900/60 dark:bg-amber-950/30'
                }`}
              >
                {sitePlanSignupEnabled ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                )}
                <div className="text-xs leading-relaxed">
                  <p className="font-extrabold text-slate-900 dark:text-white">
                    Status atual:{' '}
                    <span className={sitePlanSignupEnabled ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
                      {sitePlanSignupEnabled ? 'HABILITADO' : 'DESABILITADO'}
                    </span>
                  </p>
                  <p className="mt-1 text-slate-600 dark:text-slate-300">
                    {sitePlanSignupEnabled
                      ? 'Ao clicar em "Escolher Plano" no site, o cliente será redirecionado para a tela de cadastro online da empresa.'
                      : 'Ao clicar em "Escolher Plano" no site, o cliente verá o aviso de que a compra online ainda não está disponível e será orientado a entrar em contato pelo WhatsApp de Vendas.'}
                  </p>
                </div>
              </div>

              {planSignupFeedback && (
                <div
                  className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                    planSignupFeedback.type === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300'
                      : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300'
                  }`}
                >
                  {planSignupFeedback.text}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={isSavingPlanSignup || sitePlanSignupEnabled}
                  onClick={async () => {
                    setIsSavingPlanSignup(true)
                    setPlanSignupFeedback(null)
                    const res = await systemSettingsService.setSitePlanSignupEnabled(true, user?.id)
                    setIsSavingPlanSignup(false)
                    if (res.success) {
                      setSitePlanSignupEnabled(true)
                      setPlanSignupFeedback({
                        type: 'success',
                        text: 'Cadastro de planos no site HABILITADO com sucesso!',
                      })
                    } else {
                      setPlanSignupFeedback({ type: 'error', text: res.error })
                    }
                  }}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-3 text-xs font-extrabold text-white shadow-sm transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {isSavingPlanSignup ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  <span>Habilitar</span>
                </button>

                <button
                  type="button"
                  disabled={isSavingPlanSignup || !sitePlanSignupEnabled}
                  onClick={async () => {
                    setIsSavingPlanSignup(true)
                    setPlanSignupFeedback(null)
                    const res = await systemSettingsService.setSitePlanSignupEnabled(false, user?.id)
                    setIsSavingPlanSignup(false)
                    if (res.success) {
                      setSitePlanSignupEnabled(false)
                      setPlanSignupFeedback({
                        type: 'success',
                        text: 'Cadastro de planos no site DESABILITADO. Clientes serão direcionados ao WhatsApp de Vendas.',
                      })
                    } else {
                      setPlanSignupFeedback({ type: 'error', text: res.error })
                    }
                  }}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-700 px-4 py-3 text-xs font-extrabold text-white shadow-sm transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {isSavingPlanSignup ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <XCircle className="h-4 w-4" />
                  )}
                  <span>Desabilitar</span>
                </button>
              </div>
            </div>

            <div className="flex items-center justify-end border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 px-6 py-3.5">
              <button
                type="button"
                onClick={() => setIsPlanSignupModalOpen(false)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 transition cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
