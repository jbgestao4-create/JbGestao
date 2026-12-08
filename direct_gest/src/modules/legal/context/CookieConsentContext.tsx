import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { supabase } from '@app/config/supabase'
import { legalConfig } from '@shared/config/legal'

export interface CookieConsentPreferences {
  necessary: true
  analytics: boolean
  marketing: boolean
  version: string
  updatedAt: string
}

interface CookieConsentContextValue {
  preferences: CookieConsentPreferences
  hasResponded: boolean
  isPreferencesModalOpen: boolean
  acceptAll: () => Promise<void>
  rejectNonEssential: () => Promise<void>
  savePreferences: (prefs: { analytics: boolean; marketing: boolean }) => Promise<void>
  openPreferences: () => void
  closePreferences: () => void
}

const CONSENT_STORAGE_KEY = 'directgest_cookie_consent_v1'
const LEGACY_CONSENT_STORAGE_KEY = 'controlesoft_cookie_consent_v1'
const ANON_ID_STORAGE_KEY = 'directgest_anon_id_v1'
const LEGACY_ANON_ID_STORAGE_KEY = 'controlesoft_anon_id_v1'

const DEFAULT_PREFERENCES: CookieConsentPreferences = {
  necessary: true,
  analytics: false,
  marketing: false,
  version: legalConfig.documentsVersion.cookies,
  updatedAt: '',
}

const CookieConsentContext = createContext<CookieConsentContextValue | null>(null)

function getOrCreateAnonymousId(): string {
  if (typeof window === 'undefined') return 'ssr-anon-id'
  try {
    const existing =
      localStorage.getItem(ANON_ID_STORAGE_KEY) || localStorage.getItem(LEGACY_ANON_ID_STORAGE_KEY)
    if (existing && existing.length >= 8) {
      if (!localStorage.getItem(ANON_ID_STORAGE_KEY)) {
        localStorage.setItem(ANON_ID_STORAGE_KEY, existing)
      }
      return existing
    }
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `anon-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
    localStorage.setItem(ANON_ID_STORAGE_KEY, generated)
    return generated
  } catch {
    return `anon-${Date.now()}`
  }
}

function readStoredConsent(): { preferences: CookieConsentPreferences; hasResponded: boolean } {
  if (typeof window === 'undefined') {
    return { preferences: DEFAULT_PREFERENCES, hasResponded: false }
  }
  try {
    const raw =
      localStorage.getItem(CONSENT_STORAGE_KEY) || localStorage.getItem(LEGACY_CONSENT_STORAGE_KEY)
    if (!raw) return { preferences: DEFAULT_PREFERENCES, hasResponded: false }
    if (!localStorage.getItem(CONSENT_STORAGE_KEY)) {
      localStorage.setItem(CONSENT_STORAGE_KEY, raw)
    }
    const parsed = JSON.parse(raw) as Partial<CookieConsentPreferences>
    return {
      preferences: {
        necessary: true,
        analytics: Boolean(parsed.analytics),
        marketing: Boolean(parsed.marketing),
        version: parsed.version || legalConfig.documentsVersion.cookies,
        updatedAt: parsed.updatedAt || new Date().toISOString(),
      },
      hasResponded: true,
    }
  } catch {
    return { preferences: DEFAULT_PREFERENCES, hasResponded: false }
  }
}

export function CookieConsentProvider({ children }: { children: ReactNode }) {
  const initial = useMemo(() => readStoredConsent(), [])
  const [preferences, setPreferences] = useState<CookieConsentPreferences>(initial.preferences)
  const [hasResponded, setHasResponded] = useState<boolean>(initial.hasResponded)
  const [isPreferencesModalOpen, setIsPreferencesModalOpen] = useState(false)

  const persistConsent = useCallback(async (analytics: boolean, marketing: boolean) => {
    const nextPrefs: CookieConsentPreferences = {
      necessary: true,
      analytics,
      marketing,
      version: legalConfig.documentsVersion.cookies,
      updatedAt: new Date().toISOString(),
    }

    setPreferences(nextPrefs)
    setHasResponded(true)
    setIsPreferencesModalOpen(false)

    try {
      localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(nextPrefs))
    } catch {
      // Ignora erro de storage bloqueado pelo navegador
    }

    try {
      const anonymousId = getOrCreateAnonymousId()
      const userAgent = typeof navigator !== 'undefined' ? navigator.userAgent || '' : ''
      await supabase.rpc('upsert_cookie_consent', {
        p_anonymous_id: anonymousId,
        p_analytics: analytics,
        p_marketing: marketing,
        p_user_agent: userAgent,
      })
    } catch {
      // Mantém persistência local mesmo offline
    }
  }, [])

  const acceptAll = useCallback(async () => {
    await persistConsent(true, true)
  }, [persistConsent])

  const rejectNonEssential = useCallback(async () => {
    await persistConsent(false, false)
  }, [persistConsent])

  const savePreferences = useCallback(
    async (prefs: { analytics: boolean; marketing: boolean }) => {
      await persistConsent(prefs.analytics, prefs.marketing)
    },
    [persistConsent],
  )

  const openPreferences = useCallback(() => setIsPreferencesModalOpen(true), [])
  const closePreferences = useCallback(() => setIsPreferencesModalOpen(false), [])

  // Sincroniza estado caso outra aba altere as preferências
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === CONSENT_STORAGE_KEY) {
        const updated = readStoredConsent()
        setPreferences(updated.preferences)
        setHasResponded(updated.hasResponded)
      }
    }
    window.addEventListener('storage', handleStorage)
    return () => window.removeEventListener('storage', handleStorage)
  }, [])

  const value = useMemo<CookieConsentContextValue>(
    () => ({
      preferences,
      hasResponded,
      isPreferencesModalOpen,
      acceptAll,
      rejectNonEssential,
      savePreferences,
      openPreferences,
      closePreferences,
    }),
    [
      preferences,
      hasResponded,
      isPreferencesModalOpen,
      acceptAll,
      rejectNonEssential,
      savePreferences,
      openPreferences,
      closePreferences,
    ],
  )

  return <CookieConsentContext.Provider value={value}>{children}</CookieConsentContext.Provider>
}

export function useCookieConsent(): CookieConsentContextValue {
  const ctx = useContext(CookieConsentContext)
  if (!ctx) {
    throw new Error('useCookieConsent deve ser usado dentro de CookieConsentProvider')
  }
  return ctx
}
