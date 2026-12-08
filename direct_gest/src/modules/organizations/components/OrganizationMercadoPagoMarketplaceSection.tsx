import { useState, useEffect } from 'react'
import {
  CreditCard,
  Key,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  RefreshCw,
  Eye,
  EyeOff,
  Save,
  Zap,
  Pencil,
  Lock,
  Unlock,
  X,
  Store,
  Webhook,
  ExternalLink,
  BookOpen,
} from 'lucide-react'
import { marketplaceOrdersService } from '@modules/marketplace/services/marketplace-orders.service'
import type { OrganizationMercadoPagoConfig } from '@modules/marketplace/types/marketplace'
import type { Organization } from '@shared/types/common'
import { MercadoPagoTutorialModal } from './MercadoPagoTutorialModal'

interface OrganizationMercadoPagoMarketplaceSectionProps {
  organization: Organization | null
  canEdit: boolean
}

export function OrganizationMercadoPagoMarketplaceSection({
  organization,
  canEdit,
}: OrganizationMercadoPagoMarketplaceSectionProps) {
  const defaultWebhookUrl = 'https://directgest.vercel.app/api/mercadopago/marketplace-webhook'

  const [config, setConfig] = useState<OrganizationMercadoPagoConfig>({
    organizationId: organization?.id || '',
    hasAccessToken: false,
    maskedAccessToken: '',
    publicKey: '',
    hasWebhookSecret: false,
    accountId: '',
    accountName: '',
    accountEmail: '',
    isSandbox: false,
    notificationUrl: defaultWebhookUrl,
    isActive: false,
    connectionVerified: false,
    lastTestedAt: null,
  })

  const [accessTokenInput, setAccessTokenInput] = useState('')
  const [webhookSecretInput, setWebhookSecretInput] = useState('')
  const [showToken, setShowToken] = useState(false)
  const [copiedWebhook, setCopiedWebhook] = useState(false)
  const [copiedStoreLink, setCopiedStoreLink] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [isEditing, setIsEditing] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [saveSuccess, setSaveSuccess] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [isTutorialOpen, setIsTutorialOpen] = useState(false)

  const [isTesting, setIsTesting] = useState(false)
  const [testDiagnostic, setTestDiagnostic] = useState<{
    connected: boolean
    credentialsConfigured: boolean
    apiCommunicating: boolean
    accountReadyForCharges: boolean
    webhookConfigured: boolean
    webhookReceivingEvents: boolean
    accountName?: string
    email?: string
    userId?: number
    isSandbox?: boolean
    error?: string
  } | null>(null)

  useEffect(() => {
    if (!organization?.id) return
    let active = true

    const loadConfig = async () => {
      setIsLoading(true)
      const res = await marketplaceOrdersService.getOrganizationMercadoPagoConfig(organization.id)
      if (!active) return

      if (res.success && res.data) {
        setConfig(res.data)
        setAccessTokenInput('')
        setWebhookSecretInput('')
      }
      setIsLoading(false)
    }

    void loadConfig()

    return () => {
      active = false
    }
  }, [organization?.id])

  if (!organization) {
    return null
  }

  const webhookUrlWithOrg = config.notificationUrl.includes('?')
    ? `${config.notificationUrl}&orgId=${organization.id}`
    : `${config.notificationUrl || defaultWebhookUrl}?orgId=${organization.id}`

  const publicStoreUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/marketplace?org=${organization.id}`
      : `/marketplace?org=${organization.id}`

  const handleTestConnection = async () => {
    setErrorMessage(null)
    setIsTesting(true)
    setTestDiagnostic(null)

    const tokenToTest = accessTokenInput.trim() || undefined

    if (!tokenToTest && !config.hasAccessToken) {
      setIsTesting(false)
      setTestDiagnostic({
        connected: false,
        credentialsConfigured: false,
        apiCommunicating: false,
        accountReadyForCharges: false,
        webhookConfigured: false,
        webhookReceivingEvents: false,
        error: 'Nenhum Access Token configurado. Clique em "Editar Configurações" e informe o Access Token da conta do Mercado Pago.',
      })
      return
    }

    const result = await marketplaceOrdersService.testOrganizationMercadoPagoConnection({
      organizationId: organization.id,
      accessToken: tokenToTest,
    })

    setIsTesting(false)
    setTestDiagnostic(result)

    if (result.connected) {
      setConfig((prev) => ({
        ...prev,
        accountId: result.userId ? String(result.userId) : prev.accountId,
        accountName: result.accountName || prev.accountName,
        accountEmail: result.email || prev.accountEmail,
        isSandbox: Boolean(result.isSandbox),
        connectionVerified: true,
      }))
    }
  }

  const handleSaveSettings = async () => {
    setErrorMessage(null)
    const cleanNewToken = accessTokenInput.trim()

    if (!cleanNewToken && !config.hasAccessToken) {
      setErrorMessage('Informe o Access Token do Mercado Pago da empresa antes de salvar.')
      return
    }

    if (cleanNewToken.toUpperCase().startsWith('TESTUSER')) {
      setErrorMessage(
        'O valor informado é o identificador de um Usuário de Teste (TESTUSER...), e não o Access Token. O Access Token oficial começa com "APP_USR-" (Produção) ou "TEST-" (Sandbox).',
      )
      return
    }

    setIsSaving(true)
    setSaveSuccess(false)

    const verification = await marketplaceOrdersService.testOrganizationMercadoPagoConnection({
      organizationId: organization.id,
      accessToken: cleanNewToken || undefined,
    })

    setTestDiagnostic(verification)

    const saveRes = await marketplaceOrdersService.saveOrganizationMercadoPagoConfig({
      organizationId: organization.id,
      accessToken: cleanNewToken || undefined,
      publicKey: config.publicKey.trim(),
      webhookSecret: webhookSecretInput.trim() || undefined,
      accountId: verification.userId ? String(verification.userId) : config.accountId,
      accountName: verification.accountName || config.accountName,
      accountEmail: verification.email || config.accountEmail,
      isSandbox: verification.connected ? Boolean(verification.isSandbox) : config.isSandbox,
      notificationUrl: config.notificationUrl || defaultWebhookUrl,
      isActive: config.isActive,
      connectionVerified: verification.connected,
    })

    setIsSaving(false)

    if (saveRes.success) {
      setConfig(saveRes.data)
      setAccessTokenInput('')
      setWebhookSecretInput('')
      setShowToken(false)
      setIsEditing(false)
      setSaveSuccess(true)
      setTimeout(() => setSaveSuccess(false), 4000)
    } else {
      setErrorMessage(saveRes.error || 'Erro ao salvar configurações do Mercado Pago.')
    }
  }

  const handleCopyWebhookUrl = () => {
    void navigator.clipboard.writeText(webhookUrlWithOrg)
    setCopiedWebhook(true)
    setTimeout(() => setCopiedWebhook(false), 2500)
  }

  const handleCopyStoreUrl = () => {
    void navigator.clipboard.writeText(publicStoreUrl)
    setCopiedStoreLink(true)
    setTimeout(() => setCopiedStoreLink(false), 2500)
  }

  const isIntegrationFunctional =
    config.isActive && config.hasAccessToken && config.connectionVerified

  return (
    <div className="space-y-6 animate-in fade-in-50">
      <div className="bg-white dark:bg-slate-900 border border-emerald-200/80 dark:border-emerald-950 rounded-3xl p-6 sm:p-8 shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-emerald-100 dark:border-emerald-950 pb-5">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shrink-0 shadow-md">
              <CreditCard className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                  Integração Mercado Pago • Marketplace
                </h2>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                    isIntegrationFunctional
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300'
                      : config.hasAccessToken
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300'
                        : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  <Zap className="w-3 h-3" />
                  {isIntegrationFunctional
                    ? 'Integração Ativa e Verificada'
                    : config.hasAccessToken
                      ? 'Credenciais Salvas (Pendente Verificação/Ativação)'
                      : 'Integração Inativa'}
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                    isEditing
                      ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/80 dark:text-blue-300 border border-blue-300 animate-pulse'
                      : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {isEditing ? (
                    <Unlock className="w-3 h-3 text-blue-600" />
                  ) : (
                    <Lock className="w-3 h-3 text-slate-500" />
                  )}
                  {isEditing ? 'Modo de Edição Ativo' : 'Campos Protegidos'}
                </span>
              </div>
              <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">
                Recebimento direto na conta Mercado Pago de <strong>{organization.name}</strong> para compras no Marketplace via Pix e Boleto bancário.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsTutorialOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/60 border border-sky-300 dark:border-sky-800 rounded-xl hover:bg-sky-100 dark:hover:bg-sky-900/40 transition cursor-pointer shadow-xs"
            >
              <BookOpen className="w-3.5 h-3.5" />
              PASSO A PASSO
            </button>

            {canEdit && !isEditing && (
              <button
                type="button"
                onClick={() => {
                  setIsEditing(true)
                  setErrorMessage(null)
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100 rounded-xl transition cursor-pointer shadow-xs"
              >
                <Pencil className="w-3.5 h-3.5" />
                Editar Configurações
              </button>
            )}

            {isEditing && (
              <button
                type="button"
                onClick={() => {
                  setIsEditing(false)
                  setAccessTokenInput('')
                  setWebhookSecretInput('')
                  setErrorMessage(null)
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 dark:bg-rose-950/60 dark:border-rose-900 dark:text-rose-300 rounded-xl transition cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Cancelar Edição
              </button>
            )}

            <button
              type="button"
              disabled={isTesting || isLoading}
              onClick={() => void handleTestConnection()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 rounded-xl hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isTesting ? 'animate-spin' : ''}`} />
              {isTesting ? 'Validando Conexão...' : 'Validar Conexão com Mercado Pago'}
            </button>
          </div>
        </div>

        {errorMessage && (
          <div className="p-4 rounded-2xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 dark:border-rose-800 text-xs text-rose-900 dark:text-rose-200 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <strong className="font-bold block">Não foi possível salvar:</strong>
              <span>{errorMessage}</span>
            </div>
          </div>
        )}

        {testDiagnostic && (
          <div
            className={`p-5 rounded-2xl border text-xs leading-relaxed space-y-3 ${
              testDiagnostic.connected
                ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                : 'bg-rose-50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200'
            }`}
          >
            <div className="flex items-start gap-3">
              {testDiagnostic.connected ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              )}
              <div className="flex-1">
                <span className="font-bold block text-sm">
                  {testDiagnostic.connected
                    ? 'Diagnóstico de Integração: Conexão Oficial Verificada!'
                    : 'Falha na Validação da Integração com o Mercado Pago'}
                </span>
                {testDiagnostic.error && (
                  <p className="mt-1 text-rose-700 dark:text-rose-300">{testDiagnostic.error}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2 border-t border-emerald-200/70 dark:border-slate-800">
              <div className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">
                  1. Credenciais Configuradas
                </span>
                <span className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1 mt-0.5">
                  {testDiagnostic.credentialsConfigured ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Sim
                    </>
                  ) : (
                    <>
                      <AlertCircle className="w-3.5 h-3.5 text-rose-600" /> Ausentes
                    </>
                  )}
                </span>
              </div>

              <div className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">
                  2. Comunicação com API
                </span>
                <span className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1 mt-0.5">
                  {testDiagnostic.apiCommunicating && testDiagnostic.connected ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Operacional
                    </>
                  ) : (
                    <>
                      <AlertCircle className="w-3.5 h-3.5 text-rose-600" /> Falhou
                    </>
                  )}
                </span>
              </div>

              <div className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">
                  3. Conta Apta para Cobranças
                </span>
                <span className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1 mt-0.5">
                  {testDiagnostic.accountReadyForCharges ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Apta (Pix e Boleto)
                    </>
                  ) : (
                    <>
                      <AlertCircle className="w-3.5 h-3.5 text-rose-600" /> Não Apta
                    </>
                  )}
                </span>
              </div>

              <div className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">
                  4. Status do Webhook
                </span>
                <span className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1 mt-0.5">
                  {testDiagnostic.webhookReceivingEvents ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Recebendo eventos
                    </>
                  ) : testDiagnostic.webhookConfigured ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" /> URL HTTPS pronta
                    </>
                  ) : (
                    <>
                      <AlertCircle className="w-3.5 h-3.5 text-amber-600" /> Pendente cadastro
                    </>
                  )}
                </span>
              </div>
            </div>

            {testDiagnostic.connected && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 text-xs">
                <div>
                  <span className="text-[10px] uppercase font-bold text-emerald-700 dark:text-emerald-400 block">
                    Conta Titular Vinculada:
                  </span>
                  <span className="font-semibold">
                    {testDiagnostic.accountName} {testDiagnostic.userId ? `(#${testDiagnostic.userId})` : ''}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-emerald-700 dark:text-emerald-400 block">
                    E-mail da Conta:
                  </span>
                  <span className="font-semibold">{testDiagnostic.email}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-emerald-700 dark:text-emerald-400 block">
                    Ambiente Detectado:
                  </span>
                  <span className="font-semibold">
                    {testDiagnostic.isSandbox ? 'Sandbox / Testes (TEST-)' : 'Produção Oficial (APP_USR-)'}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="p-4 rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 flex items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 font-bold text-sm text-gray-900 dark:text-white">
                <Store className="w-4 h-4 text-emerald-600" />
                Habilitar Pagamento Online no Marketplace
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                Quando ativo, o checkout da loja gera cobranças reais via Pix e Boleto bancário diretamente na conta desta empresa.
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                disabled={!isEditing}
                checked={config.isActive}
                onChange={(e) => setConfig((prev) => ({ ...prev, isActive: e.target.checked }))}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600 peer-disabled:opacity-50" />
            </label>
          </div>

          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col justify-center">
            <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
              Identificação da Conta Mercado Pago da Empresa
            </span>
            {config.accountName || config.accountEmail ? (
              <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <strong className="text-slate-900 dark:text-white font-bold">
                    {config.accountName || 'Conta Mercado Pago'}
                  </strong>
                  {config.accountEmail && (
                    <span className="text-slate-500 block text-[11px]">{config.accountEmail}</span>
                  )}
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                    config.isSandbox
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {config.isSandbox ? 'Ambiente Sandbox' : 'Produção Oficial'}
                </span>
              </div>
            ) : (
              <p className="text-xs text-slate-500 mt-1">
                Informe o Access Token e clique em <strong>Validar Conexão</strong> para identificar automaticamente o titular da conta.
              </p>
            )}
          </div>

          <div className="space-y-1.5 lg:col-span-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="org-mp-access-token"
                className="block text-xs font-bold text-slate-700 dark:text-slate-300"
              >
                Access Token do Mercado Pago da Empresa *
              </label>
              <span className="text-[11px] text-slate-400">
                {config.hasAccessToken
                  ? 'Token cadastrado e protegido (preencha apenas se desejar substituir)'
                  : 'Obtido no painel Mercado Pago Developers da empresa'}
              </span>
            </div>
            <div className="relative">
              <Key className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                id="org-mp-access-token"
                type={showToken ? 'text' : 'password'}
                disabled={!isEditing}
                value={
                  isEditing
                    ? accessTokenInput
                    : config.hasAccessToken
                      ? config.maskedAccessToken
                      : ''
                }
                onChange={(e) => setAccessTokenInput(e.target.value)}
                placeholder={
                  config.hasAccessToken
                    ? `${config.maskedAccessToken} (Digite um novo token apenas para substituir)`
                    : 'APP_USR-... ou TEST-...'
                }
                autoComplete="off"
                className="w-full h-11 pl-10 pr-24 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-emerald-500 disabled:bg-slate-100 dark:disabled:bg-slate-800/50 disabled:text-slate-500 disabled:cursor-not-allowed"
              />
              {isEditing && (
                <button
                  type="button"
                  onClick={() => setShowToken(!showToken)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 flex items-center gap-1 cursor-pointer"
                >
                  {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  {showToken ? 'Ocultar' : 'Exibir'}
                </button>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="org-mp-public-key"
              className="block text-xs font-bold text-slate-700 dark:text-slate-300"
            >
              Public Key (Chave Pública)
            </label>
            <input
              id="org-mp-public-key"
              type="text"
              disabled={!isEditing}
              value={config.publicKey}
              onChange={(e) => setConfig((s) => ({ ...s, publicKey: e.target.value }))}
              placeholder="APP_USR-... ou TEST-..."
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-emerald-500 disabled:bg-slate-100 dark:disabled:bg-slate-800/50 disabled:text-slate-500 disabled:cursor-not-allowed"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="org-mp-webhook-secret"
                className="block text-xs font-bold text-slate-700 dark:text-slate-300"
              >
                Assinatura Secreta do Webhook (Webhook Secret - Opcional)
              </label>
              {config.hasWebhookSecret && (
                <span className="text-[10px] font-semibold text-emerald-600">
                  Assinatura configurada
                </span>
              )}
            </div>
            <input
              id="org-mp-webhook-secret"
              type="password"
              disabled={!isEditing}
              value={isEditing ? webhookSecretInput : config.hasWebhookSecret ? '••••••••••••••••' : ''}
              onChange={(e) => setWebhookSecretInput(e.target.value)}
              placeholder={
                config.hasWebhookSecret
                  ? 'Assinatura salva (digite para substituir)'
                  : 'Chave secreta para validar assinatura x-signature'
              }
              autoComplete="off"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-emerald-500 disabled:bg-slate-100 dark:disabled:bg-slate-800/50 disabled:text-slate-500 disabled:cursor-not-allowed"
            />
          </div>

          <div className="space-y-1.5 lg:col-span-2">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                URL do Webhook do Marketplace (HTTPS Pública para cadastrar no Mercado Pago)
              </label>
              <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                Tópico obrigatório: Pagamentos (payment)
              </span>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                readOnly
                value={webhookUrlWithOrg}
                className="flex-1 h-11 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs font-mono text-slate-700 dark:text-slate-300"
              />
              <button
                type="button"
                onClick={handleCopyWebhookUrl}
                className="h-11 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer shrink-0"
              >
                {copiedWebhook ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-600" /> Copiado!
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" /> Copiar Webhook
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="space-y-1.5 lg:col-span-2">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                Endereço Público da Loja Virtual (Para compartilhar com seus clientes)
              </label>
              <a
                href={publicStoreUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-bold text-purple-600 hover:underline"
              >
                Abrir Loja Virtual <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                readOnly
                value={publicStoreUrl}
                className="flex-1 h-11 px-3.5 rounded-xl border border-purple-200 dark:border-slate-700 bg-purple-50/40 dark:bg-slate-800/80 text-xs font-mono text-purple-900 dark:text-slate-300"
              />
              <button
                type="button"
                onClick={handleCopyStoreUrl}
                className="h-11 px-4 rounded-xl bg-purple-100 dark:bg-slate-800 text-purple-800 dark:text-slate-300 hover:bg-purple-200 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer shrink-0"
              >
                {copiedStoreLink ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-600" /> Link Copiado!
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" /> Copiar Link da Loja
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/30 p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
              <Webhook className="w-4 h-4 text-emerald-600" />
              Como configurar o Webhook no painel do Mercado Pago Developers:
            </div>
            <button
              type="button"
              onClick={() => setIsTutorialOpen(true)}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
              Abrir tutorial completo PASSO A PASSO
            </button>
          </div>
          <ol className="list-decimal list-inside text-xs text-slate-600 dark:text-slate-400 space-y-1 leading-relaxed">
            <li>
              Acesse{' '}
              <a
                href="https://www.mercadopago.com.br/developers/panel/app"
                target="_blank"
                rel="noopener noreferrer"
                className="text-emerald-700 dark:text-emerald-400 font-semibold underline"
              >
                Mercado Pago Developers
              </a>{' '}
              com a conta da sua empresa e selecione sua aplicação.
            </li>
            <li>
              No menu lateral esquerdo, clique em <strong>Webhooks</strong> &gt; <strong>Configurar notificações</strong>.
            </li>
            <li>
              Cole a <strong>URL do Webhook do Marketplace</strong> acima no campo de URL de Produção (e de Teste, se desejar) e marque o evento <strong>Pagamentos (payment)</strong>.
            </li>
            <li>
              Se desejar validação criptográfica adicional, copie a <strong>Assinatura secreta</strong> gerada pelo Mercado Pago e cole no campo <em>Webhook Secret</em> acima.
            </li>
          </ol>
        </div>

        <div className="pt-4 border-t border-emerald-100 dark:border-emerald-950 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              Isolamento Multi-tenant ativo: credenciais armazenadas apenas no banco criptografado da organização (nunca expostas no navegador).
            </span>
          </div>

          <div className="flex items-center gap-3">
            {saveSuccess && (
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 animate-in fade-in">
                <CheckCircle2 className="w-4 h-4" /> Configurações salvas e validadas!
              </span>
            )}

            <button
              type="button"
              disabled={isSaving || !isEditing}
              onClick={() => void handleSaveSettings()}
              className={`inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-bold transition shadow-xs ${
                !isEditing
                  ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-600 cursor-not-allowed border border-slate-300 dark:border-slate-700'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
              }`}
            >
              <Save className="w-4 h-4" />
              {isSaving ? 'Validando e Salvando...' : 'Salvar Configurações'}
            </button>
          </div>
        </div>
      </div>

      <MercadoPagoTutorialModal
        isOpen={isTutorialOpen}
        onClose={() => setIsTutorialOpen(false)}
        webhookUrl={webhookUrlWithOrg}
      />
    </div>
  )
}
