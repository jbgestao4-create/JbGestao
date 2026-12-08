/**
 * Gerenciador centralizado de cache em memória (SWR + Single-Flight) e expurgo LGPD.
 *
 * Diretrizes:
 * - Isolamento estrito por usuário (userId) e organização/tenant (organizationId).
 * - Deduplicação de requisições concorrentes (single-flight) para evitar tempestades de fetch.
 * - Revalidação Stale-While-Revalidate (SWR) e invalidação por evento/escopo.
 * - Expurgo integral no logout ou troca de conta (LGPD Art. 16 / minimização).
 */

export interface CacheScope {
  userId?: string | null
  organizationId?: string | null
}

interface CacheEntry<T> {
  data: T
  updatedAt: number
}

export interface SwrFetchOptions {
  /** Tempo em ms durante o qual o dado é considerado fresco (padrão: 30s). */
  staleTimeMs?: number
  /** Tempo máximo em ms antes de descartar dado expirado (padrão: 5min). */
  maxAgeMs?: number
  /** Força revalidação ignorando cache fresco. */
  force?: boolean
}

const DEFAULT_STALE_TIME_MS = 30_000
const DEFAULT_MAX_AGE_MS = 5 * 60_000

const memoryCache = new Map<string, CacheEntry<unknown>>()
const inFlightRequests = new Map<string, Promise<unknown>>()

export function buildScopedCacheKey(scope: CacheScope, resource: string): string {
  const userPart = scope.userId ? `u:${scope.userId}` : 'u:anon'
  const orgPart = scope.organizationId ? `o:${scope.organizationId}` : 'o:none'
  return `${userPart}:${orgPart}:${resource}`
}

export function buildScopedStorageKey(
  prefix: string,
  userId?: string | null,
  organizationId?: string | null,
): string {
  const u = userId?.trim() || 'anon'
  if (organizationId?.trim()) {
    return `${prefix}:${u}:${organizationId.trim()}`
  }
  return `${prefix}:${u}`
}

export const swrCache = {
  get<T>(key: string, maxAgeMs = DEFAULT_MAX_AGE_MS): { data: T; isStale: boolean } | null {
    const entry = memoryCache.get(key) as CacheEntry<T> | undefined
    if (!entry) return null

    const age = Date.now() - entry.updatedAt
    if (age > maxAgeMs) {
      memoryCache.delete(key)
      return null
    }

    return {
      data: entry.data,
      isStale: age > DEFAULT_STALE_TIME_MS,
    }
  },

  set<T>(key: string, data: T): void {
    memoryCache.set(key, {
      data,
      updatedAt: Date.now(),
    })
  },

  isFresh(key: string, staleTimeMs = DEFAULT_STALE_TIME_MS): boolean {
    const entry = memoryCache.get(key)
    if (!entry) return false
    return Date.now() - entry.updatedAt <= staleTimeMs
  },

  /**
   * Executa fetch com deduplicação single-flight e armazenamento em cache.
   * Se `force` for false e o dado estiver fresco, retorna imediatamente do cache.
   */
  async fetch<T>(
    key: string,
    fetcher: () => Promise<T>,
    options: SwrFetchOptions = {},
  ): Promise<T> {
    const staleTimeMs = options.staleTimeMs ?? DEFAULT_STALE_TIME_MS
    const maxAgeMs = options.maxAgeMs ?? DEFAULT_MAX_AGE_MS

    if (!options.force) {
      const existing = memoryCache.get(key) as CacheEntry<T> | undefined
      if (existing) {
        const age = Date.now() - existing.updatedAt
        if (age <= staleTimeMs && age <= maxAgeMs) {
          return existing.data
        }
      }
    }

    const existingFlight = inFlightRequests.get(key) as Promise<T> | undefined
    if (existingFlight) {
      return existingFlight
    }

    const promise = fetcher()
      .then((result) => {
        memoryCache.set(key, {
          data: result,
          updatedAt: Date.now(),
        })
        return result
      })
      .finally(() => {
        inFlightRequests.delete(key)
      })

    inFlightRequests.set(key, promise)
    return promise
  },

  invalidate(key: string): void {
    memoryCache.delete(key)
  },

  invalidateByPrefix(prefix: string): void {
    for (const key of memoryCache.keys()) {
      if (key.startsWith(prefix)) {
        memoryCache.delete(key)
      }
    }
  },

  invalidateUser(userId: string): void {
    this.invalidateByPrefix(`u:${userId}:`)
  },

  clear(): void {
    memoryCache.clear()
    inFlightRequests.clear()
  },
}

const SENSITIVE_LOCAL_STORAGE_EXACT_KEYS = [
  'orcafacil_active_org_id',
  'cs_active_user_session',
  'cs_device_session_token',
  'jb_software_contracts',
  'jb_contract_invoices',
  'cs_undone_invoice_timestamps_v1',
  'jb_mp_settings_cache',
  'jb_system_owner_custom_emails',
  'jb_terms_acceptance_v2',
  'pdv_bg_last',
  'pdv_background_url',
  'directgest_plans_cache_v1',
  'directgest_plans_updated_at',
  'controlesoft_plans_cache_v1',
  'controlesoft_plans_updated_at',
]

const SENSITIVE_LOCAL_STORAGE_PREFIXES = [
  'orcafacil_active_org_id:',
  'jb_terms_acceptance_v2_',
  'jb_terms_acceptance_company_',
  'jb_company_modules_',
  'jb-font-size:',
  'jb_dashboard_modules_order',
  'pdv_bg_',
  'jb_cash_selected_register_',
  'jb_lgpd_schedule_',
]

const SENSITIVE_SESSION_STORAGE_PREFIXES = [
  'orcafacil:read-notifications:',
  'jb_cash_alerts_dismissed_',
  'pdv_fullscreen_locked',
]

/**
 * Remove todos os caches em memória e dados persistidos no navegador vinculados
 * à sessão, usuário ou organização (conformidade LGPD no logout e troca de conta).
 */
export function purgeAllClientCaches(userId?: string | null): void {
  if (userId) {
    swrCache.invalidateUser(userId)
  }
  swrCache.clear()

  if (typeof window === 'undefined') return

  try {
    for (const exactKey of SENSITIVE_LOCAL_STORAGE_EXACT_KEYS) {
      localStorage.removeItem(exactKey)
    }

    const localKeysToRemove: string[] = []
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i)
      if (!k) continue
      if (
        SENSITIVE_LOCAL_STORAGE_PREFIXES.some((prefix) => k.startsWith(prefix)) ||
        (userId && k.includes(userId))
      ) {
        localKeysToRemove.push(k)
      }
    }
    for (const k of localKeysToRemove) {
      localStorage.removeItem(k)
    }
  } catch {
    // ignore storage access errors
  }

  try {
    const sessionKeysToRemove: string[] = []
    for (let i = 0; i < sessionStorage.length; i += 1) {
      const k = sessionStorage.key(i)
      if (!k) continue
      if (
        SENSITIVE_SESSION_STORAGE_PREFIXES.some((prefix) => k.startsWith(prefix)) ||
        (userId && k.includes(userId))
      ) {
        sessionKeysToRemove.push(k)
      }
    }
    for (const k of sessionKeysToRemove) {
      sessionStorage.removeItem(k)
    }
  } catch {
    // ignore storage access errors
  }
}

export const PLAN_INVALIDATION_EVENT = 'orcafacil:invalidate-plan'

export function dispatchPlanInvalidation(detail?: { organizationId?: string; reason?: string }): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(PLAN_INVALIDATION_EVENT, { detail }))
}
