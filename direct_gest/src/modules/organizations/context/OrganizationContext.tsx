import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { organizationService } from '../services/organization.service'
import { useAuth } from '@modules/auth/context/AuthContext'
import {
  isSystemOwner,
  SYSTEM_OWNER_TEST_ORGANIZATION_SLUG,
} from '@shared/utils/system-owner'
import {
  buildScopedCacheKey,
  buildScopedStorageKey,
  PLAN_INVALIDATION_EVENT,
  swrCache,
} from '@shared/lib/swr-cache'
import { crossTabSync } from '@shared/lib/cross-tab-sync'
import type { Organization, OrganizationRole, ServiceResult, UUID } from '@shared/types/common'

interface OrganizationContextType {
  currentOrganization: Organization | null
  userRole: OrganizationRole | null
  organizations: Organization[]
  isLoading: boolean
  isRefreshing: boolean
  setCurrentOrganization: (org: Organization) => void
  reloadOrganizations: (options?: { force?: boolean }) => Promise<void>
  createOrganization: (name: string, slug: string) => Promise<ServiceResult<UUID>>
  updatePdvBackground: (backgroundUrl: string | null) => Promise<ServiceResult<void>>
}

const OrganizationContext = createContext<OrganizationContextType | undefined>(undefined)

const ACTIVE_ORG_STORAGE_PREFIX = 'orcafacil_active_org_id'
const LEGACY_ACTIVE_ORG_STORAGE_KEY = 'orcafacil_active_org_id'

function getActiveOrgStorageKey(userId: string): string {
  return buildScopedStorageKey(ACTIVE_ORG_STORAGE_PREFIX, userId)
}

function mergePreservingPlan(
  incoming: Organization[],
  previous: Organization[],
): Organization[] {
  if (previous.length === 0) return incoming
  const prevById = new Map(previous.map((o) => [o.id, o]))
  return incoming.map((org) => {
    const prev = prevById.get(org.id)
    if (!prev) return org
    return {
      ...org,
      accessPlanId: org.accessPlanId ?? prev.accessPlanId ?? null,
      accessPlanName: org.accessPlanName ?? prev.accessPlanName ?? null,
    }
  })
}

export function OrganizationProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [organizations, setOrganizations] = useState<Organization[]>([])
  const [currentOrganization, setCurrentOrganizationState] = useState<Organization | null>(null)
  const [userRole, setUserRole] = useState<OrganizationRole | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const requestSeqRef = useRef(0)
  const lastFocusRevalidateRef = useRef(0)
  const organizationsRef = useRef<Organization[]>([])
  organizationsRef.current = organizations

  const loadRole = useCallback(
    async (orgId: UUID, userId: UUID): Promise<OrganizationRole | null> => {
      if (isSystemOwner(user)) {
        setUserRole('owner')
        return 'owner'
      }

      const roleKey = buildScopedCacheKey({ userId, organizationId: orgId }, 'org-role')
      const role = await swrCache.fetch(
        roleKey,
        () => organizationService.getUserRole(orgId, userId),
        { staleTimeMs: 60_000 },
      )
      setUserRole(role)
      return role
    },
    [user],
  )

  const setCurrentOrganization = useCallback(
    (org: Organization) => {
      setCurrentOrganizationState(org)
      if (user?.id) {
        try {
          localStorage.setItem(getActiveOrgStorageKey(user.id), org.id)
          localStorage.removeItem(LEGACY_ACTIVE_ORG_STORAGE_KEY)
        } catch {
          // ignore
        }
        crossTabSync.publish({
          type: 'ORG_CHANGED',
          userId: user.id,
          organizationId: org.id,
        })
        void loadRole(org.id, user.id)
      }
    },
    [user?.id, loadRole],
  )

  const loadOrganizations = useCallback(
    async (options?: { force?: boolean }) => {
      const seq = ++requestSeqRef.current

      if (!user) {
        setOrganizations([])
        setCurrentOrganizationState(null)
        setUserRole(null)
        setIsLoading(false)
        setIsRefreshing(false)
        return
      }

      const cacheKey = buildScopedCacheKey({ userId: user.id }, 'organizations')
      const cached = swrCache.get<ServiceResult<Organization[]>>(cacheKey)

      if (cached && cached.data.success && !options?.force) {
        const cachedOrgs = mergePreservingPlan(cached.data.data, organizationsRef.current)
        setOrganizations(cachedOrgs)
        if (!cached.isStale) {
          setIsLoading(false)
          return
        }
      }

      if (organizationsRef.current.length === 0 && !cached) {
        setIsLoading(true)
      } else {
        setIsRefreshing(true)
      }

      try {
        const result = await swrCache.fetch(
          cacheKey,
          () => organizationService.getUserOrganizations(),
          { staleTimeMs: 30_000, force: options?.force ?? false },
        )

        if (seq !== requestSeqRef.current) return

        if (result.success) {
          const orgs = mergePreservingPlan(result.data, organizationsRef.current)
          setOrganizations(orgs)

          if (orgs.length > 0) {
            const scopedKey = getActiveOrgStorageKey(user.id)
            let savedId: string | null = null
            try {
              savedId = localStorage.getItem(scopedKey)
              localStorage.removeItem(LEGACY_ACTIVE_ORG_STORAGE_KEY)
            } catch {
              savedId = null
            }

            const savedOrganization = orgs.find((o) => o.id === savedId)
            const ownerTestOrganization = isSystemOwner(user)
              ? orgs.find((o) => o.slug === SYSTEM_OWNER_TEST_ORGANIZATION_SLUG)
              : undefined
            let active =
              ownerTestOrganization && savedOrganization?.slug !== ownerTestOrganization.slug
                ? ownerTestOrganization
                : savedOrganization

            // Proprietários iniciam no ambiente de testes; demais usuários mantêm a organização salva.
            if (!active) {
              const bryanOrg = orgs.find((o) => o.name.toLowerCase().includes('bryan'))
              active = ownerTestOrganization ?? bryanOrg ?? orgs[0]
            }

            setCurrentOrganizationState(active)
            if (active) {
              try {
                localStorage.setItem(scopedKey, active.id)
              } catch {
                // ignore
              }
              await loadRole(active.id, user.id)
            }
          } else {
            setCurrentOrganizationState(null)
            // Apenas o Proprietário do Sistema pode ter papel owner quando não há organização vinculada
            setUserRole(isSystemOwner(user) ? 'owner' : null)
          }
        }
      } finally {
        if (seq === requestSeqRef.current) {
          setIsLoading(false)
          setIsRefreshing(false)
        }
      }
    },
    [user, loadRole],
  )

  useEffect(() => {
    // No login ou reload da página, força revalidação para garantir plano/status atualizados
    void loadOrganizations({ force: true })
  }, [user?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!user?.id) return

    const handleInvalidate = () => {
      swrCache.invalidateUser(user.id)
      void loadOrganizations({ force: true })
    }

    const handleVisibilityOrFocus = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
      const now = Date.now()
      if (now - lastFocusRevalidateRef.current < 15_000) return
      lastFocusRevalidateRef.current = now
      void loadOrganizations({ force: true })
    }

    window.addEventListener(PLAN_INVALIDATION_EVENT, handleInvalidate)
    window.addEventListener('organization-billing-updated', handleInvalidate)
    document.addEventListener('visibilitychange', handleVisibilityOrFocus)
    window.addEventListener('focus', handleVisibilityOrFocus)

    const unsubscribeCrossTab = crossTabSync.subscribe((event) => {
      if (event.type === 'ORG_CHANGED' && event.userId === user.id) {
        const matched = organizationsRef.current.find((o) => o.id === event.organizationId)
        if (matched) {
          setCurrentOrganizationState(matched)
          void loadRole(matched.id, user.id)
        } else {
          void loadOrganizations({ force: true })
        }
      }
    })

    return () => {
      window.removeEventListener(PLAN_INVALIDATION_EVENT, handleInvalidate)
      window.removeEventListener('organization-billing-updated', handleInvalidate)
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus)
      window.removeEventListener('focus', handleVisibilityOrFocus)
      unsubscribeCrossTab()
    }
  }, [user?.id, loadOrganizations, loadRole])

  const handleCreateOrganization = async (
    name: string,
    slug: string,
  ): Promise<ServiceResult<UUID>> => {
    if (!user) {
      return { success: false, error: 'Usuário não autenticado.' }
    }

    const result = await organizationService.createOrganization(name, slug, user.id)

    if (result.success) {
      const newOrgId = result.data
      try {
        localStorage.setItem(getActiveOrgStorageKey(user.id), newOrgId)
      } catch {
        // ignore
      }
      await loadOrganizations({ force: true })
    }

    return result
  }

  const handleUpdatePdvBackground = async (
    backgroundUrl: string | null,
  ): Promise<ServiceResult<void>> => {
    if (!currentOrganization) return { success: false, error: 'Organização não selecionada.' }
    const result = await organizationService.updatePdvBackground(currentOrganization.id, backgroundUrl)
    if (result.success) {
      setCurrentOrganizationState((prev) =>
        prev ? { ...prev, pdvBackgroundUrl: backgroundUrl, logoUrl: backgroundUrl } : prev,
      )
      setOrganizations((prev) =>
        prev.map((o) =>
          o.id === currentOrganization.id
            ? { ...o, pdvBackgroundUrl: backgroundUrl, logoUrl: backgroundUrl }
            : o,
        ),
      )
    }
    return result
  }

  return (
    <OrganizationContext.Provider
      value={{
        currentOrganization,
        userRole,
        organizations,
        isLoading,
        isRefreshing,
        setCurrentOrganization,
        reloadOrganizations: loadOrganizations,
        createOrganization: handleCreateOrganization,
        updatePdvBackground: handleUpdatePdvBackground,
      }}
    >
      {children}
    </OrganizationContext.Provider>
  )
}

export function useOrganization(): OrganizationContextType {
  const context = useContext(OrganizationContext)
  if (!context) {
    throw new Error('useOrganization deve ser utilizado dentro de um OrganizationProvider')
  }
  return context
}
