import { Link } from 'react-router-dom'
import { Cookie } from 'lucide-react'
import { useCookieConsent } from '../context/CookieConsentContext'
import { legalConfig } from '@shared/config/legal'

export function CookieConsentBanner() {
  const { hasResponded, acceptAll, rejectNonEssential, openPreferences } = useCookieConsent()

  if (hasResponded) return null

  return (
    <aside
      role="dialog"
      aria-label="Preferências de Cookies e Privacidade"
      className="fixed bottom-4 left-4 right-4 z-[65] mx-auto max-w-5xl rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900 print:hidden"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-blue-50 p-2.5 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400 shrink-0">
            <Cookie className="h-5 w-5" />
          </div>
          <div className="space-y-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            <p className="font-bold text-slate-900 dark:text-white">
              Sua privacidade no {legalConfig.platformName}
            </p>
            <p>
              Utilizamos cookies estritamente necessários para autenticação e segurança da sessão.
              Cookies analíticos e de marketing permanecem desativados até o seu consentimento.
              Consulte nossa{' '}
              <Link
                to="/legal/cookies"
                className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
              >
                Política de Cookies
              </Link>{' '}
              e{' '}
              <Link
                to="/legal/privacidade"
                className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
              >
                Política de Privacidade
              </Link>
              .
            </p>
          </div>
        </div>

        {/* Botões com exatamente o mesmo peso visual (conformidade Guia ANPD, sem dark patterns) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => void rejectNonEssential()}
            className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-slate-100 px-4 py-2.5 text-xs font-semibold text-slate-900 hover:bg-slate-200 transition-colors cursor-pointer dark:border-slate-600 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700"
          >
            Rejeitar Não Essenciais
          </button>
          <button
            type="button"
            onClick={openPreferences}
            className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-slate-100 px-4 py-2.5 text-xs font-semibold text-slate-900 hover:bg-slate-200 transition-colors cursor-pointer dark:border-slate-600 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700"
          >
            Personalizar
          </button>
          <button
            type="button"
            onClick={() => void acceptAll()}
            className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-slate-100 px-4 py-2.5 text-xs font-semibold text-slate-900 hover:bg-slate-200 transition-colors cursor-pointer dark:border-slate-600 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700"
          >
            Aceitar Todos
          </button>
        </div>
      </div>
    </aside>
  )
}
