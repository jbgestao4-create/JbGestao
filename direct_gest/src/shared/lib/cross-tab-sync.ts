/**
 * Sincronização entre abas (BroadcastChannel + fallback via localStorage)
 * e coordenação de lock de renovação de token (Web Locks API).
 *
 * IMPORTANTE:
 * - Este módulo é um mecanismo de sincronização de UI/cache e coordenação,
 *   NUNCA um mecanismo de autorização ou segurança.
 * - Não transmite tokens, senhas ou dados pessoais sensíveis entre abas.
 */

export type CrossTabDataDomain =
  | 'sales'
  | 'inventory'
  | 'cash'
  | 'cash_session'
  | 'cash_bills'
  | 'customers'
  | 'suppliers'
  | 'quotes'
  | 'service_orders'

export type CrossTabEvent =
  | {
      type: 'AUTH_SIGNED_IN'
      userId: string
      sourceTabId: string
      timestamp: number
    }
  | {
      type: 'AUTH_SIGNED_OUT'
      userId: string | null
      reason: 'manual' | 'inactivity' | 'expired' | 'revoked'
      sourceTabId: string
      timestamp: number
    }
  | {
      type: 'AUTH_TOKEN_REFRESHED'
      userId: string
      sourceTabId: string
      timestamp: number
    }
  | {
      type: 'ORG_CHANGED'
      userId: string
      organizationId: string
      sourceTabId: string
      timestamp: number
    }
  | {
      type: 'DATA_CHANGED'
      domain: CrossTabDataDomain
      action: 'created' | 'updated' | 'deleted' | 'paid' | 'canceled' | 'closed' | 'opened'
      organizationId: string
      entityId?: string
      sourceTabId: string
      timestamp: number
    }

const CHANNEL_NAME = 'directgest_cross_tab_sync_v1'
const STORAGE_EVENT_KEY = 'directgest_cross_tab_event_v1'
const ACTIVE_IDENTITY_KEY = 'directgest_active_identity_v1'
const REFRESH_LOCK_NAME = 'directgest_auth_refresh_lock'
const FALLBACK_REFRESH_LOCK_KEY = 'directgest_auth_refresh_lease'

const TAB_ID =
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? `tab_${crypto.randomUUID()}`
    : `tab_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`

type Listener = (event: CrossTabEvent) => void

const listeners = new Set<Listener>()
let channel: BroadcastChannel | null = null
let initialized = false
let inMemoryRefreshTail: Promise<unknown> = Promise.resolve()

function notifyListeners(event: CrossTabEvent): void {
  if (event.sourceTabId === TAB_ID) return
  for (const listener of listeners) {
    try {
      listener(event)
    } catch {
      // Isola falhas individuais de ouvintes
    }
  }
}

function ensureInitialized(): void {
  if (initialized || typeof window === 'undefined') return
  initialized = true

  if (typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(CHANNEL_NAME)
      channel.onmessage = (msg: MessageEvent<CrossTabEvent>) => {
        if (msg.data && typeof msg.data.type === 'string') {
          notifyListeners(msg.data)
        }
      }
    } catch {
      channel = null
    }
  }

  window.addEventListener('storage', (e: StorageEvent) => {
    if (e.key !== STORAGE_EVENT_KEY || !e.newValue) return
    try {
      const parsed = JSON.parse(e.newValue) as CrossTabEvent
      if (parsed && typeof parsed.type === 'string') {
        notifyListeners(parsed)
      }
    } catch {
      // Ignora payload malformado
    }
  })
}

export const crossTabSync = {
  getTabId(): string {
    return TAB_ID
  },

  subscribe(listener: Listener): () => void {
    ensureInitialized()
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },

  publish(
    event:
      | Omit<Extract<CrossTabEvent, { type: 'AUTH_SIGNED_IN' }>, 'sourceTabId' | 'timestamp'>
      | Omit<Extract<CrossTabEvent, { type: 'AUTH_SIGNED_OUT' }>, 'sourceTabId' | 'timestamp'>
      | Omit<Extract<CrossTabEvent, { type: 'AUTH_TOKEN_REFRESHED' }>, 'sourceTabId' | 'timestamp'>
      | Omit<Extract<CrossTabEvent, { type: 'ORG_CHANGED' }>, 'sourceTabId' | 'timestamp'>
      | Omit<Extract<CrossTabEvent, { type: 'DATA_CHANGED' }>, 'sourceTabId' | 'timestamp'>,
  ): void {
    ensureInitialized()
    const fullEvent = {
      ...event,
      sourceTabId: TAB_ID,
      timestamp: Date.now(),
    } as CrossTabEvent

    if (channel) {
      try {
        channel.postMessage(fullEvent)
      } catch {
        // Fallback para storage event abaixo
      }
    }

    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(STORAGE_EVENT_KEY, JSON.stringify(fullEvent))
      } catch {
        // Ignora erro de quota/privacidade
      }
    }
  },

  publishDataChanged(
    domain: CrossTabDataDomain,
    organizationId: string,
    action: Extract<CrossTabEvent, { type: 'DATA_CHANGED' }>['action'] = 'updated',
    entityId?: string,
  ): void {
    this.publish({
      type: 'DATA_CHANGED',
      domain,
      action,
      organizationId,
      entityId,
    })

    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('directgest-cross-tab-data-changed', {
          detail: { domain, action, organizationId, entityId, isLocal: true },
        }),
      )
    }
  },

  /**
   * Executa renovação de token sob mutex entre abas (Web Locks API ou lease fallback),
   * evitando condições de corrida com rotação de refresh_token.
   */
  async withRefreshLock<T>(fn: () => Promise<T>): Promise<T> {
    const runSerialized = async (): Promise<T> => {
      if (typeof navigator !== 'undefined' && navigator.locks && typeof navigator.locks.request === 'function') {
        return navigator.locks.request(REFRESH_LOCK_NAME, { mode: 'exclusive' }, async () => fn())
      }

      // Fallback por lease em localStorage para ambientes sem Web Locks
      if (typeof window !== 'undefined') {
        const leaseOwner = `${TAB_ID}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`
        const deadline = Date.now() + 8000
        while (Date.now() < deadline) {
          try {
            const raw = localStorage.getItem(FALLBACK_REFRESH_LOCK_KEY)
            const now = Date.now()
            if (!raw) break
            const parsed = JSON.parse(raw) as { leaseOwner?: string; expiresAt: number }
            if (parsed.expiresAt < now || parsed.leaseOwner === leaseOwner) break
          } catch {
            break
          }
          await new Promise((r) => setTimeout(r, 40))
        }

        try {
          localStorage.setItem(
            FALLBACK_REFRESH_LOCK_KEY,
            JSON.stringify({ leaseOwner, expiresAt: Date.now() + 8000 }),
          )
        } catch {
          // ignore
        }

        try {
          return await fn()
        } finally {
          try {
            const raw = localStorage.getItem(FALLBACK_REFRESH_LOCK_KEY)
            if (raw) {
              const parsed = JSON.parse(raw) as { leaseOwner?: string }
              if (parsed.leaseOwner === leaseOwner) {
                localStorage.removeItem(FALLBACK_REFRESH_LOCK_KEY)
              }
            }
          } catch {
            // ignore
          }
        }
      }

      return fn()
    }

    const next = inMemoryRefreshTail.then(runSerialized, runSerialized)
    inMemoryRefreshTail = next.then(
      () => undefined,
      () => undefined,
    )
    return next
  },

  /**
   * Registra a identidade ativa no navegador (apenas UUID opaco, sem dados sensíveis).
   */
  setActiveIdentity(userId: string): void {
    if (typeof window === 'undefined') return
    try {
      localStorage.setItem(
        ACTIVE_IDENTITY_KEY,
        JSON.stringify({ userId, updatedAt: Date.now() }),
      )
    } catch {
      // ignore
    }
  },

  getActiveIdentity(): { userId: string; updatedAt: number } | null {
    if (typeof window === 'undefined') return null
    try {
      const raw = localStorage.getItem(ACTIVE_IDENTITY_KEY)
      if (!raw) return null
      const parsed = JSON.parse(raw) as { userId?: string; updatedAt?: number }
      if (typeof parsed.userId === 'string' && parsed.userId.length > 0) {
        return { userId: parsed.userId, updatedAt: parsed.updatedAt ?? 0 }
      }
      return null
    } catch {
      return null
    }
  },

  clearActiveIdentity(): void {
    if (typeof window === 'undefined') return
    try {
      localStorage.removeItem(ACTIVE_IDENTITY_KEY)
    } catch {
      // ignore
    }
  },
}
