import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Cookie, Lock, X } from 'lucide-react'
import { useCookieConsent } from '../context/CookieConsentContext'

export function CookiePreferencesModal() {
  const {
    preferences,
    isPreferencesModalOpen,
    closePreferences,
    acceptAll,
    rejectNonEssential,
    savePreferences,
  } = useCookieConsent()

  const [analytics, setAnalytics] = useState(preferences.analytics)
  const [marketing, setMarketing] = useState(preferences.marketing)

  useEffect(() => {
    if (isPreferencesModalOpen) {
      setAnalytics(preferences.analytics)
      setMarketing(preferences.marketing)
    }
  }, [isPreferencesModalOpen, preferences.analytics, preferences.marketing])

  if (!isPreferencesModalOpen) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cookie-prefs-title"
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs print:hidden"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-blue-50 p-2 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
              <Cookie className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="cookie-prefs-title"
                className="text-base font-bold text-slate-900 dark:text-white"
              >
                Central de Preferências de Cookies
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Gerencie ou revogue seu consentimento a qualquer momento (Guia ANPD).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closePreferences}
            aria-label="Fechar preferências de cookies"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 text-xs">
          {/* Estritamente necessários */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-700 dark:bg-slate-800/60">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Lock className="h-3.5 w-3.5 text-emerald-600" />
                <span className="font-bold text-slate-900 dark:text-white">
                  Estritamente Necessários
                </span>
              </div>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                Sempre ativo
              </span>
            </div>
            <p className="mt-1.5 text-slate-600 dark:text-slate-300 leading-relaxed">
              Essenciais para autenticação (Supabase Auth), segurança de sessão e gravação desta
              preferência.
            </p>
          </div>

          {/* Analíticos */}
          <label className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 p-3.5 cursor-pointer hover:border-slate-300 dark:border-slate-700">
            <div className="space-y-1">
              <span className="font-bold text-slate-900 dark:text-white block">
                Analíticos e Desempenho
              </span>
              <span className="text-slate-600 dark:text-slate-300 leading-relaxed block">
                Métricas agregadas de desempenho e usabilidade para aprimoramento da plataforma.
              </span>
            </div>
            <input
              type="checkbox"
              checked={analytics}
              onChange={(e) => setAnalytics(e.target.checked)}
              className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300 accent-blue-600 cursor-pointer"
            />
          </label>

          {/* Marketing */}
          <label className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 p-3.5 cursor-pointer hover:border-slate-300 dark:border-slate-700">
            <div className="space-y-1">
              <span className="font-bold text-slate-900 dark:text-white block">
                Funcionais e Marketing
              </span>
              <span className="text-slate-600 dark:text-slate-300 leading-relaxed block">
                Personalização de comunicações e medição de campanhas institucionais.
              </span>
            </div>
            <input
              type="checkbox"
              checked={marketing}
              onChange={(e) => setMarketing(e.target.checked)}
              className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300 accent-blue-600 cursor-pointer"
            />
          </label>
        </div>

        <div className="text-[11px] text-slate-500 dark:text-slate-400">
          Saiba mais na{' '}
          <Link
            to="/legal/cookies"
            onClick={closePreferences}
            className="font-semibold text-blue-600 hover:underline"
          >
            Política de Cookies
          </Link>
          .
        </div>

        {/* Botões com peso visual equivalente */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => void rejectNonEssential()}
            className="rounded-xl border border-slate-300 bg-slate-100 px-3 py-2.5 text-xs font-semibold text-slate-900 hover:bg-slate-200 transition-colors cursor-pointer dark:border-slate-600 dark:bg-slate-800 dark:text-white"
          >
            Rejeitar Não Essenciais
          </button>
          <button
            type="button"
            onClick={() => void savePreferences({ analytics, marketing })}
            className="rounded-xl border border-slate-300 bg-slate-100 px-3 py-2.5 text-xs font-semibold text-slate-900 hover:bg-slate-200 transition-colors cursor-pointer dark:border-slate-600 dark:bg-slate-800 dark:text-white"
          >
            Salvar Preferências
          </button>
          <button
            type="button"
            onClick={() => void acceptAll()}
            className="rounded-xl border border-slate-300 bg-slate-100 px-3 py-2.5 text-xs font-semibold text-slate-900 hover:bg-slate-200 transition-colors cursor-pointer dark:border-slate-600 dark:bg-slate-800 dark:text-white"
          >
            Aceitar Todos
          </button>
        </div>
      </div>
    </div>
  )
}
