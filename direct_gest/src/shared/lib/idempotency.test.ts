import { describe, expect, it, vi } from 'vitest'
import {
  clearOperationKey,
  getOrCreateOperationKey,
  runIdempotentOperation,
} from './idempotency'

describe('idempotency', () => {
  it('blocks concurrent in-flight double-click for the same context', async () => {
    let resolveFirst!: (val: { success: boolean; id: string }) => void
    const firstPromise = new Promise<{ success: boolean; id: string }>((resolve) => {
      resolveFirst = resolve
    })

    const fn = vi.fn().mockReturnValue(firstPromise)

    const p1 = runIdempotentOperation('test:double-click', fn)
    const p2 = runIdempotentOperation('test:double-click', fn)

    const res2 = await p2
    expect(res2.success).toBe(false)
    expect((res2 as { error?: string }).error).toContain('já está sendo processada')
    expect(fn).toHaveBeenCalledTimes(1)

    resolveFirst({ success: true, id: 'ok' })
    const res1 = await p1
    expect(res1).toEqual({ success: true, id: 'ok' })
  })

  it('reuses the same idempotencyKey after a failed network attempt and rotates after success', async () => {
    const keys: string[] = []

    const failAttempt = await runIdempotentOperation(
      'test:retry',
      async (key) => {
        keys.push(key)
        return { success: false, error: 'network timeout' }
      },
      { preserveKeyOnError: true },
    )
    expect(failAttempt.success).toBe(false)

    const retryAttempt = await runIdempotentOperation(
      'test:retry',
      async (key) => {
        keys.push(key)
        return { success: true }
      },
      { preserveKeyOnError: true },
    )
    expect(retryAttempt.success).toBe(true)

    const nextLegitOperation = await runIdempotentOperation('test:retry', async (key) => {
      keys.push(key)
      return { success: true }
    })
    expect(nextLegitOperation.success).toBe(true)

    expect(keys[0]).toBe(keys[1])
    expect(keys[2]).not.toBe(keys[1])
  })

  it('maintains stable operation key until cleared', () => {
    const k1 = getOrCreateOperationKey('ctx-1')
    const k2 = getOrCreateOperationKey('ctx-1')
    expect(k1).toBe(k2)

    clearOperationKey('ctx-1')
    const k3 = getOrCreateOperationKey('ctx-1')
    expect(k3).not.toBe(k1)
  })
})
