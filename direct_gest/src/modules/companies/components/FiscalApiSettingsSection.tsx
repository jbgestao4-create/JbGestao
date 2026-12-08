import { useEffect, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  Globe,
  Key,
  Save,
  ShieldCheck,
} from 'lucide-react'
import {
  fiscalApiSettingsService,
  type FiscalApiSettings,
  type FiscalProviderId,
} from '../services/fiscal-api-settings.service'

const PROVIDER_OPTIONS: Array<{
  id: FiscalProviderId
  label: string
  defaultUrl: string
  description: string
  requiresToken: boolean
}> = [
  {
    id: 'consulta_danfe',
    label: 'Consulta DANFE (Gratuita)',
    defaultUrl: 'https://consultadanfe.com/api/v1/consulta',
    description:
      'API pública gratuita (sem token obrigatório). Valida a NF-e e gera o PDF do DANFE (não fornece XML completo).',
    requiresToken: false,
  },
  {
    id: 'focus_nfe',
    label: 'Focus NFe',
    defaultUrl: 'https://api.focusnfe.com.br',
    description: 'Consulta de NF-e recebidas com download completo de XML via API v2 da Focus NFe.',
    requiresToken: true,
  },
  {
    id: 'nfe_io',
    label: 'NFe.io',
    defaultUrl: 'https://api.nfse.io',
    description: 'Consulta de NF-e por chave de acesso com XML completo via NFe.io.',
    requiresToken: true,
  },
  {
    id: 'fiscal_api',
    label: 'API Fiscal Customizada',
    defaultUrl: 'https://api.seuprovedorfiscal.com.br',
    description: 'Endpoint REST próprio compatível com consulta por chave de 44 dígitos.',
    requiresToken: true,
  },
]

export function FiscalApiSettingsSection() {
  const [settings, setSettings] = useState<FiscalApiSettings>({
    provider: 'focus_nfe',
    apiToken: '',
    apiUrl: '',
    isActive: true,
  })
  const [showToken, setShowToken] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [saveSuccess, setSaveSuccess] = useState(false)

  useEffect(() => {
    let isMounted = true
    void fiscalApiSettingsService.getSettings().then((res) => {
      if (!isMounted) return
      setIsLoading(false)
      if (res.success) {
        setSettings(res.data)
      } else {
        setErrorMsg(res.error)
      }
    })
    return () => {
      isMounted = false
    }
  }, [])

  const selectedProviderMeta =
    PROVIDER_OPTIONS.find((item) => item.id === settings.provider) || PROVIDER_OPTIONS[0]

  const handleSave = async () => {
    setErrorMsg(null)
    setSaveSuccess(false)

    if (
      settings.isActive &&
      selectedProviderMeta.requiresToken &&
      !settings.apiToken.trim()
    ) {
      setErrorMsg('Informe o Token da API Fiscal para ativar a integração com este provedor.')
      return
    }

    if (settings.provider === 'fiscal_api' && settings.isActive && !settings.apiUrl.trim()) {
      setErrorMsg('Para API Fiscal Customizada, informe a URL base do provedor.')
      return
    }

    setIsSaving(true)
    const res = await fiscalApiSettingsService.saveSettings(settings)
    setIsSaving(false)

    if (!res.success) {
      setErrorMsg(res.error || 'Erro ao salvar configurações da API fiscal.')
      return
    }

    if (res.data) {
      setSettings(res.data)
    }
    setSaveSuccess(true)
    setTimeout(() => setSaveSuccess(false), 3500)
  }

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xs space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-gray-900 dark:text-white">
              Integração Fiscal (Consulta de NF-e por Chave de 44 Dígitos)
            </h2>
            <p className="text-xs text-gray-500 dark:text-slate-400">
              Configure o provedor e o token global utilizados pelo endpoint{' '}
              <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px]">
                /api/nfe/consult
              </code>
              .
            </p>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border self-start sm:self-center ${
            settings.isActive && (!selectedProviderMeta.requiresToken || settings.apiToken.trim())
              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border-emerald-300/80 dark:border-emerald-800'
              : 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border-amber-300/80 dark:border-amber-800'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          {settings.isActive && (!selectedProviderMeta.requiresToken || settings.apiToken.trim())
            ? selectedProviderMeta.requiresToken
              ? 'Configurada'
              : 'Configurada (Gratuita)'
            : 'Pendente de Token'}
        </span>
      </div>

      <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/60 p-4 flex items-start gap-3">
        <Globe className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
        <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
          <p className="font-semibold text-slate-800 dark:text-slate-100">
            Configuração Global para Todos os Cadastros
          </p>
          <p>
            Apenas o perfil <strong>Proprietário</strong> pode visualizar e editar estas credenciais. Uma vez
            salva e ativa, a consulta automática de NF-e por chave de 44 dígitos fica disponível para todas as
            empresas cadastradas na plataforma (com fallback para a variável de ambiente{' '}
            <code className="px-1 py-0.5 rounded bg-white dark:bg-slate-900">FISCAL_API_TOKEN</code> caso esta
            configuração esteja vazia ou inativa).
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/70 p-4 flex items-start gap-3 text-xs text-red-700 dark:text-red-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {isLoading ? (
        <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
          Carregando configurações fiscais...
        </div>
      ) : (
        <div className="space-y-5">
          {/* Provedor */}
          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Provedor Fiscal
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {PROVIDER_OPTIONS.map((opt) => {
                const selected = settings.provider === opt.id
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSettings((prev) => ({ ...prev, provider: opt.id }))}
                    className={`text-left p-4 rounded-2xl border transition cursor-pointer ${
                      selected
                        ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40 dark:border-emerald-600 shadow-xs'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <p className="text-sm font-bold text-gray-900 dark:text-white">{opt.label}</p>
                    <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">{opt.description}</p>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Ativo */}
          <div className="flex items-center justify-between p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30">
            <div>
              <p className="text-sm font-bold text-gray-900 dark:text-white">
                Ativar integração fiscal pelo painel
              </p>
              <p className="text-xs text-gray-500 dark:text-slate-400">
                Quando ativa, as credenciais abaixo têm prioridade sobre as variáveis de ambiente do servidor.
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={settings.isActive}
                onChange={(e) => setSettings((prev) => ({ ...prev, isActive: e.target.checked }))}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-300 dark:bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600" />
            </label>
          </div>

          {/* Token */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              {selectedProviderMeta.requiresToken
                ? 'Token da API Fiscal (FISCAL_API_TOKEN)'
                : 'Token / X-Api-Key (Opcional para Consulta DANFE Gratuita)'}
            </label>
            <div className="relative">
              <Key className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showToken ? 'text' : 'password'}
                value={settings.apiToken}
                onChange={(e) => setSettings((prev) => ({ ...prev, apiToken: e.target.value }))}
                placeholder={
                  selectedProviderMeta.requiresToken
                    ? 'Cole aqui o token do provedor fiscal...'
                    : 'Deixe em branco para usar o plano gratuito público (60 req/min por IP)'
                }
                autoComplete="off"
                className="w-full pl-10 pr-11 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
              <button
                type="button"
                onClick={() => setShowToken((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                title={showToken ? 'Ocultar token' : 'Exibir token'}
              >
                {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* URL customizada */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              URL Base da API (Opcional — FISCAL_API_URL)
            </label>
            <input
              type="url"
              value={settings.apiUrl}
              onChange={(e) => setSettings((prev) => ({ ...prev, apiUrl: e.target.value }))}
              placeholder={`Padrão: ${selectedProviderMeta.defaultUrl}`}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            />
            <p className="text-[11px] text-gray-500 dark:text-slate-400">
              Deixe em branco para usar o endereço oficial padrão ({selectedProviderMeta.defaultUrl}).
            </p>
          </div>

          {/* Botão salvar */}
          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={isSaving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-bold shadow-sm transition cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {isSaving ? 'Salvando...' : 'Salvar Configuração Fiscal'}
            </button>

            {saveSuccess && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4" />
                Configurações salvas e aplicadas para todos os cadastros!
              </span>
            )}
          </div>

          {/* Instruções de obtenção do token */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 p-5 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Como conseguir o Token da API (Focus NFe / NFe.io)
            </h3>
            <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
              <li>
                <strong>Crie ou acesse sua conta no provedor:</strong> para <strong>Focus NFe</strong> acesse{' '}
                <code className="px-1 py-0.5 rounded bg-white dark:bg-slate-900">focusnfe.com.br</code> (ou{' '}
                <code className="px-1 py-0.5 rounded bg-white dark:bg-slate-900">nfe.io</code> para NFe.io).
              </li>
              <li>
                <strong>Habilite o módulo de NF-e Recebidas / Destinadas:</strong> cadastre a empresa no painel do
                provedor e faça o upload do <strong>Certificado Digital A1 (.pfx)</strong> para autorizar a busca
                automática de notas na SEFAZ.
              </li>
              <li>
                <strong>Gere e copie o Token:</strong> no painel da Focus NFe, vá em <strong>Tokens</strong> (ou{' '}
                <strong>API &gt; Tokens de Acesso</strong>) e copie o <strong>Token de Produção</strong> (ou de
                Homologação para testes).
              </li>
              <li>
                <strong>Cole acima e salve:</strong> informe o token no campo <strong>Token da API Fiscal</strong>,
                mantenha a integração ativa e salve. Caso use token de homologação da Focus NFe, preencha a URL Base
                como <code className="px-1 py-0.5 rounded bg-white dark:bg-slate-900">https://homologacao.focusnfe.com.br</code>.
              </li>
            </ol>
          </div>
        </div>
      )}
    </div>
  )
}
