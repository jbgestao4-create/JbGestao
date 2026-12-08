import { beforeEach, describe, expect, it, vi } from 'vitest'

const {
  mockGetSession,
  mockSignInWithPassword,
  mockRefreshSession,
  mockSignOut,
} = vi.hoisted(() => ({
  mockGetSession: vi.fn(),
  mockSignInWithPassword: vi.fn(),
  mockRefreshSession: vi.fn(),
  mockSignOut: vi.fn(),
}))

vi.mock('@app/config/supabase', () => ({
  supabase: {
    auth: {
      getSession: mockGetSession,
      signInWithPassword: mockSignInWithPassword,
      refreshSession: mockRefreshSession,
      signOut: mockSignOut,
      getUser: vi.fn(),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    },
  },
}))

import { authService } from './auth.service'
import { crossTabSync } from '@shared/lib/cross-tab-sync'

describe('authService multi-tab protection', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
  })

  it('blocks silent login with a different user when another user is already authenticated', async () => {
    mockGetSession.mockResolvedValueOnce({
      data: {
        session: {
          user: { id: 'user-x', email: 'usuario.x@empresa.com' },
        },
      },
    })

    const res = await authService.signIn({
      email: 'usuario.y@empresa.com',
      password: 'Password123!',
    })

    expect(res.success).toBe(false)
    if (!res.success) {
      expect(res.error).toContain('Já existe outro usuário autenticado neste navegador')
    }
    expect(mockSignInWithPassword).not.toHaveBeenCalled()
  })

  it('allows signIn for the same authenticated user and sets active identity', async () => {
    mockGetSession.mockResolvedValueOnce({
      data: {
        session: {
          user: { id: 'user-x', email: 'usuario.x@empresa.com' },
        },
      },
    })
    mockSignInWithPassword.mockResolvedValueOnce({
      data: {
        user: { id: 'user-x', email: 'usuario.x@empresa.com' },
        session: { access_token: 'tok', user: { id: 'user-x', email: 'usuario.x@empresa.com' } },
      },
      error: null,
    })

    const res = await authService.signIn({
      email: 'usuario.x@empresa.com',
      password: 'Password123!',
    })

    expect(res.success).toBe(true)
    expect(crossTabSync.getActiveIdentity()?.userId).toBe('user-x')
  })

  it('deduplicates concurrent refreshSessionSingleFlight calls and skips refresh if session already fresh', async () => {
    const freshExpiresAt = Math.floor(Date.now() / 1000) + 3600
    mockGetSession.mockResolvedValue({
      data: {
        session: {
          access_token: 'fresh-token',
          expires_at: freshExpiresAt,
          user: { id: 'user-x' },
        },
      },
    })

    const [r1, r2, r3] = await Promise.all([
      authService.refreshSessionSingleFlight(),
      authService.refreshSessionSingleFlight(),
      authService.refreshSessionSingleFlight(),
    ])

    expect(r1.session?.access_token).toBe('fresh-token')
    expect(r2.session?.access_token).toBe('fresh-token')
    expect(r3.session?.access_token).toBe('fresh-token')
    expect(mockRefreshSession).not.toHaveBeenCalled()
  })

  it('clears active identity on signOut', async () => {
    crossTabSync.setActiveIdentity('user-x')
    mockGetSession.mockResolvedValueOnce({
      data: { session: { user: { id: 'user-x' } } },
    })
    mockSignOut.mockResolvedValueOnce({ error: null })

    const res = await authService.signOut('manual')
    expect(res.success).toBe(true)
    expect(crossTabSync.getActiveIdentity()).toBeNull()
  })
})
