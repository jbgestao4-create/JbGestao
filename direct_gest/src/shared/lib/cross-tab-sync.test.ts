import { beforeEach, describe, expect, it, vi } from 'vitest'
import { crossTabSync, type CrossTabEvent } from './cross-tab-sync'

describe('crossTabSync', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.restoreAllMocks()
  })

  it('receives events from another tab via storage event and ignores own tabId', () => {
    const received: CrossTabEvent[] = []
    const unsubscribe = crossTabSync.subscribe((ev) => received.push(ev))

    const remoteEvent: CrossTabEvent = {
      type: 'AUTH_SIGNED_OUT',
      userId: 'user-1',
      reason: 'manual',
      sourceTabId: 'tab_remote_other',
      timestamp: Date.now(),
    }

    window.dispatchEvent(
      new StorageEvent('storage', {
        key: 'directgest_cross_tab_event_v1',
        newValue: JSON.stringify(remoteEvent),
      }),
    )

    const ownEvent: CrossTabEvent = {
      type: 'AUTH_SIGNED_OUT',
      userId: 'user-1',
      reason: 'manual',
      sourceTabId: crossTabSync.getTabId(),
      timestamp: Date.now(),
    }

    window.dispatchEvent(
      new StorageEvent('storage', {
        key: 'directgest_cross_tab_event_v1',
        newValue: JSON.stringify(ownEvent),
      }),
    )

    expect(received).toHaveLength(1)
    expect(received[0].type).toBe('AUTH_SIGNED_OUT')
    unsubscribe()
  })

  it('serializes concurrent executions under withRefreshLock', async () => {
    const order: string[] = []

    const p1 = crossTabSync.withRefreshLock(async () => {
      order.push('start-1')
      await new Promise((r) => setTimeout(r, 30))
      order.push('end-1')
      return 'r1'
    })

    const p2 = crossTabSync.withRefreshLock(async () => {
      order.push('start-2')
      order.push('end-2')
      return 'r2'
    })

    const [r1, r2] = await Promise.all([p1, p2])
    expect(r1).toBe('r1')
    expect(r2).toBe('r2')
    expect(order).toEqual(['start-1', 'end-1', 'start-2', 'end-2'])
  })

  it('stores and clears opaque active identity without sensitive fields', () => {
    crossTabSync.setActiveIdentity('uuid-user-123')
    const identity = crossTabSync.getActiveIdentity()
    expect(identity?.userId).toBe('uuid-user-123')
    expect(JSON.stringify(identity)).not.toContain('@')

    crossTabSync.clearActiveIdentity()
    expect(crossTabSync.getActiveIdentity()).toBeNull()
  })

  it('dispatches local custom event when publishDataChanged is called', () => {
    const listener = vi.fn()
    window.addEventListener('directgest-cross-tab-data-changed', listener)

    crossTabSync.publishDataChanged('inventory', 'org-1', 'updated', 'item-99')

    expect(listener).toHaveBeenCalledTimes(1)
    const detail = (listener.mock.calls[0][0] as CustomEvent).detail
    expect(detail).toMatchObject({
      domain: 'inventory',
      organizationId: 'org-1',
      action: 'updated',
      entityId: 'item-99',
      isLocal: true,
    })

    window.removeEventListener('directgest-cross-tab-data-changed', listener)
  })
})
