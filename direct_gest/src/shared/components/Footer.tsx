import { Link } from 'react-router-dom'
import { legalConfig } from '@shared/config/legal'
import { useCookieConsent } from '@modules/legal/context/CookieConsentContext'

interface FooterProps {
  variant?: 'light' | 'dark'
  className?: string
}

export function Footer({ variant = 'light', className = '' }: FooterProps) {
  const { openPreferences } = useCookieConsent()

  const textClass =
    variant === 'dark'
      ? 'text-slate-400 hover:text-white'
      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'

  const baseText = variant === 'dark' ? 'text-slate-400' : 'text-slate-500 dark:text-slate-400'

  return (
    <footer className={`text-xs ${baseText} ${className}`}>
      <div className="flex flex-col sm:flex-row flex-wrap items-center justify-between gap-3">
        <span>
          © {new Date().getFullYear()} {legalConfig.platformName} · {legalConfig.legalName} (
          {legalConfig.taxIdLabel}: {legalConfig.taxId})
        </span>

        <div className="flex flex-wrap items-center justify-center gap-4">
          <Link to="/legal/termos-de-uso" className={`transition-colors hover:underline ${textClass}`}>
            Termos de Uso
          </Link>
          <Link to="/legal/privacidade" className={`transition-colors hover:underline ${textClass}`}>
            Privacidade (LGPD)
          </Link>
          <Link to="/legal/cookies" className={`transition-colors hover:underline ${textClass}`}>
            Cookies
          </Link>
          <Link to="/legal/dpa" className={`transition-colors hover:underline ${textClass}`}>
            DPA
          </Link>
          <button
            type="button"
            onClick={openPreferences}
            className={`transition-colors hover:underline cursor-pointer ${textClass}`}
          >
            Preferências de Cookies
          </button>
        </div>
      </div>
    </footer>
  )
}
