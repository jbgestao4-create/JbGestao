import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  buildScopedCacheKey,
  buildScopedStorageKey,
  purgeAllClientCaches,
  swrCache,
} from './swr-cache'

describe('swr-cache e expurgo LGPD', () => {
  beforeEach(() => {
    swrCache.clear()
    localStorage.clear()
    sessionStorage.clear()
  })

  it('isola chaves de cache por usuário e organização', () => {
    const keyUserAOrg1 = buildScopedCacheKey(
      { userId: 'user-a', organizationId: 'org-1' },
      'plan',
    )
    const keyUserBOrg1 = buildScopedCacheKey(
      { userId: 'user-b', organizationId: 'org-1' },
      'plan',
    )

    swrCache.set(keyUserAOrg1, { plan: 'PREMIUM' })
    swrCache.set(keyUserBOrg1, { plan: 'BASICO' })

    expect(swrCache.get<{ plan: string }>(keyUserAOrg1)?.data.plan).toBe('PREMIUM')
    expect(swrCache.get<{ plan: string }>(keyUserBOrg1)?.data.plan).toBe('BASICO')
  })

  it('deduplica chamadas simultâneas via single-flight', async () => {
    const fetcher = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 10))
      return { plan: 'PREMIUM' }
    })

    const key = buildScopedCacheKey({ userId: 'user-1', organizationId: 'org-1' }, 'orgs')
    const [r1, r2, r3] = await Promise.all([
      swrCache.fetch(key, fetcher, { force: true }),
      swrCache.fetch(key, fetcher, { force: true }),
      swrCache.fetch(key, fetcher, { force: true }),
    ])

    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(r1).toEqual({ plan: 'PREMIUM' })
    expect(r2).toEqual({ plan: 'PREMIUM' })
    expect(r3).toEqual({ plan: 'PREMIUM' })
  })

  it('purgeAllClientCaches limpa cache em memória e storages locais no logout/troca de conta', () => {
    const key = buildScopedCacheKey({ userId: 'user-1' }, 'organizations')
    swrCache.set(key, [{ id: 'org-1' }])

    localStorage.setItem(buildScopedStorageKey('orcafacil_active_org_id', 'user-1'), 'org-1')
    localStorage.setItem('cs_active_user_session', '{"accountHash":"acct_1"}')
    localStorage.setItem('jb_mp_settings_cache', '{"isSandbox":true}')
    sessionStorage.setItem('orcafacil:read-notifications:user-1', '["n1"]')
    sessionStorage.setItem('jb_cash_alerts_dismissed_org-1', 'true')

    purgeAllClientCaches('user-1')

    expect(swrCache.get(key)).toBeNull()
    expect(localStorage.getItem(buildScopedStorageKey('orcafacil_active_org_id', 'user-1'))).toBeNull()
    expect(localStorage.getItem('cs_active_user_session')).toBeNull()
    expect(localStorage.getItem('jb_mp_settings_cache')).toBeNull()
    expect(sessionStorage.getItem('orcafacil:read-notifications:user-1')).toBeNull()
    expect(sessionStorage.getItem('jb_cash_alerts_dismissed_org-1')).toBeNull()
  })
})
