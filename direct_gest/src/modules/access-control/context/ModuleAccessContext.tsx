import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import {
  moduleAccessService,
  PLATFORM_MODULES_CATALOG,
  type GrantedModule,
  type PlatformModule,
} from '../services/module-access.service'
import { useOrganization } from '@modules/organizations/context/OrganizationContext'
import { useAuth } from '@modules/auth/context/AuthContext'
import { supabase } from '@app/config/supabase'
import type { DashboardModuleCode, ModuleCode } from '@shared/types/database'
import type { InventoryAccessLevel } from '@shared/types/common'
import { logger } from '@shared/lib/logger'
import { companyManagementService } from '@modules/companies/services/company-management.service'
import { isSystemOwner } from '@shared/utils/system-owner'
import {
  buildScopedCacheKey,
  PLAN_INVALIDATION_EVENT,
  swrCache,
} from '@shared/lib/swr-cache'

interface ModuleAccessContextType {
  allModules: PlatformModule[]
  grantedModules: GrantedModule[]
  memberAllowedModules: ModuleCode[]
  orgAllowedDashboardModules: DashboardModuleCode[]
  memberAllowedDashboardModules: DashboardModuleCode[]
  inventoryAccessLevel: InventoryAccessLevel
  canCreateInventoryProduct: boolean
  canEditInventoryProduct: boolean
  canDeleteInventoryProduct: boolean
  canMoveInventory: boolean
  isLoading: boolean
  canAccess: (moduleCode: ModuleCode) => boolean
  canAccessDashboardModule: (moduleCode: DashboardModuleCode) => boolean
  canAccessSubFeature: (subFeatureCode: string) => boolean
  refreshAccess: () => Promise<void>
}

const ModuleAccessContext = createContext<ModuleAccessContextType | undefined>(undefined)

export function ModuleAccessProvider({ children }: { children: ReactNode }) {
  const { currentOrganization, userRole } = useOrganization()
  const { user } = useAuth()
  const [allModules, setAllModules] = useState<PlatformModule[]>(PLATFORM_MODULES_CATALOG)
  const [grantedModules, setGrantedModules] = useState<GrantedModule[]>([])
  const [memberAllowedModules, setMemberAllowedModules] = useState<ModuleCode[]>([])
  const [orgAllowedDashboardModules, setOrgAllowedDashboardModules] = useState<DashboardModuleCode[]>([])
  const [memberAllowedDashboardModules, setMemberAllowedDashboardModules] = useState<
    DashboardModuleCode[]
  >([])
  const [inventoryAccessLevel, setInventoryAccessLevel] = useState<InventoryAccessLevel>(3)
  const [loadedOrgKey, setLoadedOrgKey] = useState<string | null>(null)

  const targetKey = `${currentOrganization?.id ?? 'none'}:${user?.id ?? 'none'}:${userRole ?? 'none'}`
  const isLoading = loadedOrgKey !== targetKey

  const loadAccess = useCallback(
    async (options?: { force?: boolean }) => {
      if (!user) {
        setGrantedModules([])
        setMemberAllowedModules([])
        setOrgAllowedDashboardModules([])
        setMemberAllowedDashboardModules([])
        setInventoryAccessLevel(3)
        setLoadedOrgKey(targetKey)
        return
      }

      const accessCacheKey = buildScopedCacheKey(
        { userId: user.id, organizationId: currentOrganization?.id },
        `module-access:${userRole ?? 'none'}`,
      )

      const snapshot = await swrCache.fetch(
        accessCacheKey,
        async () => {
          const catResult = await moduleAccessService.getAllModules()
          const nextAllModules = catResult.success ? catResult.data : PLATFORM_MODULES_CATALOG

          if (!currentOrganization) {
            return {
              allModules: nextAllModules,
              grantedModules: [] as GrantedModule[],
              orgAllowedDashboardModules: [] as DashboardModuleCode[],
              memberAllowedModules: [] as ModuleCode[],
              memberAllowedDashboardModules: [] as DashboardModuleCode[],
              inventoryAccessLevel: 3 as InventoryAccessLevel,
            }
          }

          const [grantResult, orgModules] = await Promise.all([
            moduleAccessService.getOrganizationModules(currentOrganization.id),
            companyManagementService.getCompanyModules(currentOrganization.id),
          ])

          const nextGranted = grantResult.success ? grantResult.data : []
          let nextMemberModules: ModuleCode[] = []
          let nextMemberDashboardModules: DashboardModuleCode[] = []
          let nextInventoryLevel: InventoryAccessLevel = 3

          if (userRole === 'member') {
            const [memberRes, dashboardRes, invRes] = await Promise.all([
              supabase
                .from('organization_member_modules')
                .select('module_code')
                .eq('organization_id', currentOrganization.id)
                .eq('user_id', user.id),
              supabase
                .from('organization_member_dashboard_modules')
                .select('module_code')
                .eq('organization_id', currentOrganization.id)
                .eq('user_id', user.id),
              supabase
                .from('organization_members')
                .select('inventory_access_level' as never)
                .eq('organization_id', currentOrganization.id)
                .eq('user_id', user.id)
                .maybeSingle(),
            ])

            if (memberRes.error) {
              logger.error('Erro ao carregar permissões de módulos do membro', memberRes.error)
            } else {
              nextMemberModules = memberRes.data.map((p) => p.module_code as ModuleCode)
            }

            if (dashboardRes.error) {
              logger.error('Erro ao carregar permissões dos cartões no Supabase', dashboardRes.error)
            } else {
              nextMemberDashboardModules = dashboardRes.data.map(
                (p) => p.module_code as DashboardModuleCode,
              )
            }

            const memberRecord = invRes.data as { inventory_access_level?: number | null } | null
            if (invRes.error) {
              logger.error('Erro ao consultar nível de acesso ao estoque no Supabase', invRes.error)
              nextInventoryLevel = 1
            } else if (
              memberRecord?.inventory_access_level === 1 ||
              memberRecord?.inventory_access_level === 2 ||
              memberRecord?.inventory_access_level === 3
            ) {
              nextInventoryLevel = memberRecord.inventory_access_level
            }
          }

          return {
            allModules: nextAllModules,
            grantedModules: nextGranted,
            orgAllowedDashboardModules: orgModules,
            memberAllowedModules: nextMemberModules,
            memberAllowedDashboardModules: nextMemberDashboardModules,
            inventoryAccessLevel: nextInventoryLevel,
          }
        },
        { staleTimeMs: 30_000, force: options?.force ?? false },
      )

      setAllModules(snapshot.allModules)
      setGrantedModules(snapshot.grantedModules)
      setOrgAllowedDashboardModules(snapshot.orgAllowedDashboardModules)
      setMemberAllowedModules(snapshot.memberAllowedModules)
      setMemberAllowedDashboardModules(snapshot.memberAllowedDashboardModules)
      setInventoryAccessLevel(snapshot.inventoryAccessLevel)
      setLoadedOrgKey(targetKey)
    },
    [currentOrganization, targetKey, user, userRole],
  )

  useEffect(() => {
    void Promise.resolve().then(() => loadAccess())
  }, [loadAccess])

  useEffect(() => {
    const handleInvalidate = () => {
      if (user?.id) {
        swrCache.invalidateByPrefix(`u:${user.id}:`)
      }
      void loadAccess({ force: true })
    }
    const handleFocusOrVisible = () => {
      if (document.visibilityState === 'hidden') return
      void loadAccess()
    }
    window.addEventListener(PLAN_INVALIDATION_EVENT, handleInvalidate)
    window.addEventListener('organization-billing-updated', handleInvalidate)
    window.addEventListener('focus', handleFocusOrVisible)
    document.addEventListener('visibilitychange', handleFocusOrVisible)

    // Escuta em tempo real alterações de módulos/plano da organização atual no Supabase
    let realtimeChannel: ReturnType<typeof supabase.channel> | null = null
    if (user?.id && currentOrganization?.id) {
      let debounceTimer: number | null = null
      const scheduleForceReload = () => {
        if (debounceTimer !== null) {
          window.clearTimeout(debounceTimer)
        }
        debounceTimer = window.setTimeout(() => {
          swrCache.invalidateByPrefix(`u:${user.id}:`)
          void loadAccess({ force: true })
        }, 250)
      }

      realtimeChannel = supabase
        .channel(`org-dashboard-modules:${currentOrganization.id}:${user.id}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'organization_dashboard_modules',
            filter: `organization_id=eq.${currentOrganization.id}`,
          },
          scheduleForceReload,
        )
        .subscribe()
    }

    return () => {
      window.removeEventListener(PLAN_INVALIDATION_EVENT, handleInvalidate)
      window.removeEventListener('organization-billing-updated', handleInvalidate)
      window.removeEventListener('focus', handleFocusOrVisible)
      document.removeEventListener('visibilitychange', handleFocusOrVisible)
      if (realtimeChannel) {
        void supabase.removeChannel(realtimeChannel)
      }
    }
  }, [user?.id, currentOrganization?.id, loadAccess])

  /**
   * Avalia se a organização atual e o usuário específico têm acesso ativo a determinado módulo.
   */
  const canAccess = (moduleCode: ModuleCode): boolean => {
    if (!currentOrganization) return false

    // O proprietário mantém acesso total, independentemente das concessões da organização.
    if (userRole === 'owner' || isSystemOwner(user)) return true

    // Administradores da empresa têm acesso ao módulo principal orcafacil
    if (userRole === 'admin' && moduleCode === 'orcafacil') return true

    // 1. Verifica se a organização possui o módulo ativo
    const orgHasModule = grantedModules.some(
      (m) =>
        m.code === moduleCode &&
        m.status === 'active' &&
        (!m.expiresAt || new Date(m.expiresAt) > new Date()),
    )

    if (orgHasModule) {
      if (userRole === 'admin') {
        return true
      }
      return memberAllowedModules.includes(moduleCode)
    }

    // Se for o módulo orcafacil e a organização estiver ativa, concede acesso padrão
    if (moduleCode === 'orcafacil' && currentOrganization.isActive) {
      return true
    }

    return false
  }

  const canAccessDashboardModule = (moduleCode: DashboardModuleCode): boolean => {
    if (!currentOrganization) return false

    // Marketplace (MOD-13) só é exibido quando estiver explicitamente habilitado no plano da empresa
    if (moduleCode === 'MOD-13') {
      const orgHasMarketplaceInPlan = orgAllowedDashboardModules.some(
        (code) => code === 'MOD-13' || (typeof code === 'string' && code.startsWith('MOD-13_')),
      )
      if (!orgHasMarketplaceInPlan) {
        return false
      }
    }

    // Apenas o Proprietário do Sistema visualiza todos os módulos incondicionalmente.
    // Administradores e funcionários respeitam rigorosamente os módulos liberados para a empresa pelo Proprietário.
    if (!isSystemOwner(user)) {
      if (orgAllowedDashboardModules.length > 0 && !orgAllowedDashboardModules.includes(moduleCode)) {
        return false
      }
    }

    if (userRole === 'owner' || userRole === 'admin' || !userRole) {
      return true
    }

    return memberAllowedDashboardModules.includes(moduleCode)
  }

  const canAccessSubFeature = (subFeatureCode: string): boolean => {
    if (!currentOrganization) return false

    // O proprietário do sistema tem acesso total incondicional
    if (isSystemOwner(user)) return true

    // Extrai o módulo pai a partir do prefixo (ex: "MOD-01" de "MOD-01_QUICK_SALE")
    const parentModule = (
      subFeatureCode.includes('_') ? subFeatureCode.split('_')[0] : subFeatureCode
    )

    // Se a empresa/usuário não puder acessar o módulo pai, o sub-recurso está bloqueado
    if (!canAccessDashboardModule(parentModule)) {
      return false
    }

    // Se o código for o próprio módulo pai, o acesso já foi verificado e liberado
    if (!subFeatureCode.includes('_')) {
      return true
    }

    // Avalia se a organização possui regras granulares salvas para este módulo
    const orgHasGranularForModule = orgAllowedDashboardModules.some(
      (code) => typeof code === 'string' && code.startsWith(`${parentModule}_`),
    )

    if (userRole === 'owner' || userRole === 'admin' || !userRole) {
      if (!orgHasGranularForModule) {
        // Legado ou sem restrição granular específica: libera todos os sub-itens por padrão
        return true
      }
      return orgAllowedDashboardModules.includes(subFeatureCode)
    }

    // Se for funcionário (member):
    // 1. Deve ser permitido para a organização
    if (
      orgHasGranularForModule &&
      !orgAllowedDashboardModules.includes(subFeatureCode)
    ) {
      return false
    }

    // 2. Avalia as permissões atribuídas ao funcionário
    const memberHasGranular = memberAllowedDashboardModules.some(
      (code) => typeof code === 'string' && code.startsWith(`${parentModule}_`),
    )

    if (!memberHasGranular) {
      return memberAllowedDashboardModules.includes(parentModule)
    }

    return memberAllowedDashboardModules.includes(subFeatureCode)
  }

  const effectiveInventoryLevel: InventoryAccessLevel =
    userRole === 'owner' || userRole === 'admin' ? 3 : inventoryAccessLevel

  const canCreateInventoryProduct =
    canAccessDashboardModule('MOD-02') && effectiveInventoryLevel >= 2

  const canEditInventoryProduct =
    canAccessDashboardModule('MOD-02') && effectiveInventoryLevel === 3

  const canDeleteInventoryProduct =
    canAccessDashboardModule('MOD-02') && effectiveInventoryLevel === 3

  const canMoveInventory =
    canAccessDashboardModule('MOD-02') && effectiveInventoryLevel === 3

  return (
    <ModuleAccessContext.Provider
      value={{
        allModules,
        grantedModules,
        memberAllowedModules,
        orgAllowedDashboardModules,
        memberAllowedDashboardModules,
        inventoryAccessLevel: effectiveInventoryLevel,
        canCreateInventoryProduct,
        canEditInventoryProduct,
        canDeleteInventoryProduct,
        canMoveInventory,
        isLoading,
        canAccess,
        canAccessDashboardModule,
        canAccessSubFeature,
        refreshAccess: () => loadAccess({ force: true }),
      }}
    >
      {children}
    </ModuleAccessContext.Provider>
  )
}

export function useModuleAccess(): ModuleAccessContextType {
  const context = useContext(ModuleAccessContext)
  if (!context) {
    throw new Error('useModuleAccess deve ser utilizado dentro de um ModuleAccessProvider')
  }
  return context
}
