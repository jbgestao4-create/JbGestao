import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  SYSTEM_DEFAULT_ACCESS_PLANS,
  MIN_SYSTEM_ACCESS_PLANS,
  accessPlanService,
  formatPlanTrialBadge,
  getMostPopularPlan,
  getPlanSlug,
  getPlanTrialDays,
  hasFiscalAccessPlan,
  resolvePlanFromSlugOrId,
} from './access-plan.service'
import { planTermsService } from '@shared/services/plan-terms.service'

const mockRpc = vi.fn()

vi.mock('@app/config/supabase', () => ({
  supabase: {
    rpc: (...args: unknown[]) => mockRpc(...args),
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({
        data: null,
        error: { message: 'Table offline in mock' },
      }),
    })),
  },
}))

describe('accessPlanService - Estrutura oficial dos 3 planos (Básico, Completo e Premium)', () => {
  it('configura exatamente 3 planos padrão com módulos e preços corretos', () => {
    expect(SYSTEM_DEFAULT_ACCESS_PLANS).toHaveLength(3)

    const [basico, completo, premium] = SYSTEM_DEFAULT_ACCESS_PLANS

    // 1. Básico: sem PDV, sem Nota Fiscal, sem Marketplace
    expect(basico.name).toBe('Básico')
    expect(basico.monthlyPrice).toBe(89.9)
    expect(basico.modules).not.toContain('MOD-01_PDV')
    expect(basico.modules).not.toContain('MOD-01_INVOICES')
    expect(basico.modules).not.toContain('MOD-13')

    // 2. Completo: PDV + Nota Fiscal, sem Marketplace
    expect(completo.name).toBe('Completo')
    expect(completo.monthlyPrice).toBe(189.9)
    expect(completo.modules).toContain('MOD-01_PDV')
    expect(completo.modules).toContain('MOD-01_INVOICES')
    expect(completo.modules).not.toContain('MOD-13')

    // 3. Premium: PDV + Nota Fiscal + Marketplace
    expect(premium.name).toBe('Premium')
    expect(premium.monthlyPrice).toBe(279.9)
    expect(premium.modules).toContain('MOD-01_PDV')
    expect(premium.modules).toContain('MOD-01_INVOICES')
    expect(premium.modules).toContain('MOD-13')
    expect(premium.modules).toContain('MOD-13_STORE')
    expect(premium.modules).toContain('MOD-13_ORDERS')
    expect(premium.modules).toContain('MOD-13_MERCADOPAGO')
  })

  it('libera acesso fiscal apenas para Completo e Premium (bloqueia Básico)', () => {
    expect(hasFiscalAccessPlan({ accessPlanId: '00000000-0000-4000-8000-000000000001', accessPlanName: 'Básico' })).toBe(false)
    expect(hasFiscalAccessPlan({ accessPlanId: '00000000-0000-4000-8000-000000000002', accessPlanName: 'Completo' })).toBe(true)
    expect(hasFiscalAccessPlan({ accessPlanId: '00000000-0000-4000-8000-000000000004', accessPlanName: 'Premium' })).toBe(true)
  })

  it('retorna os slugs encurtados corretos para cada plano', () => {
    expect(getPlanSlug('00000000-0000-4000-8000-000000000001')).toBe('basico')
    expect(getPlanSlug('00000000-0000-4000-8000-000000000002')).toBe('completo')
    expect(getPlanSlug('00000000-0000-4000-8000-000000000004')).toBe('premium')
  })

  it('resolve o plano a partir de slug amigável curto e aliases legados', () => {
    const completo = resolvePlanFromSlugOrId('completo', SYSTEM_DEFAULT_ACCESS_PLANS)
    expect(completo).toBeDefined()
    expect(completo?.id).toBe('00000000-0000-4000-8000-000000000002')
    expect(completo?.name).toBe('Completo')

    const premium = resolvePlanFromSlugOrId('premium', SYSTEM_DEFAULT_ACCESS_PLANS)
    expect(premium).toBeDefined()
    expect(premium?.id).toBe('00000000-0000-4000-8000-000000000004')
    expect(premium?.name).toBe('Premium')
  })

  it('resolve o plano a partir de número simplificado', () => {
    const plan1 = resolvePlanFromSlugOrId('1', SYSTEM_DEFAULT_ACCESS_PLANS)
    expect(plan1?.id).toBe('00000000-0000-4000-8000-000000000001')

    const plan2 = resolvePlanFromSlugOrId('2', SYSTEM_DEFAULT_ACCESS_PLANS)
    expect(plan2?.id).toBe('00000000-0000-4000-8000-000000000002')

    const plan3 = resolvePlanFromSlugOrId('3', SYSTEM_DEFAULT_ACCESS_PLANS)
    expect(plan3?.id).toBe('00000000-0000-4000-8000-000000000004')
  })

  it('mantém compatibilidade total com o UUID legado longo', () => {
    const plan = resolvePlanFromSlugOrId(
      '00000000-0000-4000-8000-000000000002',
      SYSTEM_DEFAULT_ACCESS_PLANS,
    )
    expect(plan).toBeDefined()
    expect(plan?.id).toBe('00000000-0000-4000-8000-000000000002')
  })

  it('permite que planTermsService busque termos usando o slug curto', async () => {
    const term = await planTermsService.getTermForPlan('completo')
    expect(term).toBeDefined()
    expect(term.planId).toBe('00000000-0000-4000-8000-000000000002')
    expect(term.title).toContain('Plano Completo')
  })

  describe('Remoção de planos e sincronização exata de quantidade com /#planos', () => {
    beforeEach(() => {
      localStorage.clear()
      mockRpc.mockReset()
    })

    it('permite manter 2, 3, 4 ou 5 planos e reflete exatamente a mesma quantidade em list() e listPublic() (/#planos)', async () => {
      expect(MIN_SYSTEM_ACCESS_PLANS).toBe(1)

      let dbPlans = SYSTEM_DEFAULT_ACCESS_PLANS.map((p) => ({
        id: p.id,
        name: p.name,
        description: p.description,
        module_codes: p.modules,
        is_active: p.isActive,
        is_system: p.isSystem,
        is_locked: p.isLocked,
        monthly_price: p.monthlyPrice,
      }))

      mockRpc.mockImplementation((fnName: string, params?: Record<string, unknown>) => {
        if (fnName === 'admin_list_access_plans' || fnName === 'public_list_access_plans') {
          return Promise.resolve({
            data: [...dbPlans],
            error: null,
          })
        }
        if (fnName === 'admin_delete_access_plan') {
          dbPlans = dbPlans.filter((p) => p.id !== params?.p_id)
          return Promise.resolve({ data: null, error: null })
        }
        if (fnName === 'admin_save_access_plan') {
          const newPlan = {
            id: (params?.p_id as string) || `00000000-0000-4000-8000-00000000001${dbPlans.length + 1}`,
            name: params?.p_name as string,
            description: params?.p_description as string,
            module_codes: params?.p_module_codes as string[],
            is_active: params?.p_is_active as boolean,
            is_system: false,
            is_locked: false,
            monthly_price: (params?.p_monthly_price as number) ?? 189.9,
          }
          const idx = dbPlans.findIndex((p) => p.id === newPlan.id)
          if (idx >= 0) dbPlans[idx] = newPlan
          else dbPlans.push(newPlan)
          return Promise.resolve({ data: newPlan, error: null })
        }
        return Promise.resolve({ data: null, error: null })
      })

      // Inicialmente temos 3 planos cadastrados (Básico, Completo, Premium)
      const initialAdmin = await accessPlanService.list()
      const initialPublic = await accessPlanService.listPublic()
      expect(initialAdmin.success && initialAdmin.data.length).toBe(3)
      expect(initialPublic).toHaveLength(3)

      // Caso remova 1 plano, deve aparecer somente 2 em /#planos
      await accessPlanService.remove('00000000-0000-4000-8000-000000000004')

      const admin2 = await accessPlanService.list()
      const public2 = await accessPlanService.listPublic()
      expect(admin2.success && admin2.data).toHaveLength(2)
      expect(public2).toHaveLength(2)
      expect(public2.map((p) => p.id)).toEqual([
        '00000000-0000-4000-8000-000000000001',
        '00000000-0000-4000-8000-000000000002',
      ])

      // Caso adicione planos até ter 5 cadastrados, deve aparecer 5 em /#planos
      await accessPlanService.save({
        name: 'Plano 3',
        description: 'Terceiro plano',
        modules: ['MOD-01'],
        isActive: true,
        monthlyPrice: 189.9,
      })
      await accessPlanService.save({
        name: 'Plano 4',
        description: 'Quarto plano',
        modules: ['MOD-01'],
        isActive: true,
        monthlyPrice: 279.9,
      })
      await accessPlanService.save({
        name: 'Plano 5 Enterprise',
        description: 'Quinto plano',
        modules: ['MOD-01'],
        isActive: true,
        monthlyPrice: 399.9,
      })

      const admin5 = await accessPlanService.list()
      const public5 = await accessPlanService.listPublic()
      expect(admin5.success && admin5.data).toHaveLength(5)
      expect(public5).toHaveLength(5)
    })

    it('bloqueia apenas quando resta 1 único plano para não deixar o sistema sem nenhum plano', async () => {
      const onlyOne = SYSTEM_DEFAULT_ACCESS_PLANS.slice(0, 1)
      mockRpc.mockResolvedValue({
        data: onlyOne.map((p) => ({
          id: p.id,
          name: p.name,
          description: p.description,
          module_codes: p.modules,
          is_active: p.isActive,
          is_system: p.isSystem,
          is_locked: p.isLocked,
          monthly_price: p.monthlyPrice,
        })),
        error: null,
      })

      const removeRes = await accessPlanService.remove(onlyOne[0].id)
      expect(removeRes.success).toBe(false)
    })

    it('salva período de teste grátis configurável em dias e permite desativar teste grátis', async () => {
      let dbPlans = SYSTEM_DEFAULT_ACCESS_PLANS.map((p) => ({
        id: p.id,
        name: p.name,
        description: p.description,
        module_codes: p.modules,
        is_active: p.isActive,
        is_system: p.isSystem,
        is_locked: p.isLocked,
        monthly_price: p.monthlyPrice,
        has_free_trial: p.hasFreeTrial,
        free_trial_days: p.freeTrialDays,
        is_most_popular: p.isMostPopular,
      }))

      mockRpc.mockImplementation((fnName: string, params?: Record<string, unknown>) => {
        if (fnName === 'admin_list_access_plans' || fnName === 'public_list_access_plans') {
          return Promise.resolve({ data: [...dbPlans], error: null })
        }
        if (fnName === 'admin_save_access_plan') {
          const updated = {
            id: (params?.p_id as string) || '00000000-0000-4000-8000-000000000099',
            name: params?.p_name as string,
            description: params?.p_description as string,
            module_codes: params?.p_module_codes as string[],
            is_active: params?.p_is_active as boolean,
            is_system: false,
            is_locked: false,
            monthly_price: (params?.p_monthly_price as number) ?? 189.9,
            has_free_trial: params?.p_has_free_trial as boolean,
            free_trial_days: params?.p_free_trial_days as number,
            is_most_popular: params?.p_is_most_popular as boolean,
          }
          const idx = dbPlans.findIndex((p) => p.id === updated.id)
          if (idx >= 0) dbPlans[idx] = updated
          else dbPlans.push(updated)
          return Promise.resolve({ data: updated, error: null })
        }
        return Promise.resolve({ data: null, error: null })
      })

      await accessPlanService.list()

      // Desmarca teste grátis no Básico
      const noTrialRes = await accessPlanService.save({
        id: '00000000-0000-4000-8000-000000000001',
        name: 'Básico',
        description: 'Plano sem teste',
        modules: ['MOD-01'],
        isActive: true,
        monthlyPrice: 89.9,
        hasFreeTrial: false,
        freeTrialDays: 0,
        isMostPopular: false,
      })
      expect(noTrialRes.success).toBe(true)
      if (noTrialRes.success) {
        expect(noTrialRes.data.hasFreeTrial).toBe(false)
        expect(noTrialRes.data.freeTrialDays).toBe(0)
        expect(getPlanTrialDays(noTrialRes.data)).toBe(0)
        expect(formatPlanTrialBadge(noTrialRes.data)).toBe('')
      }

      // Configura 14 dias grátis no Premium
      const trial14Res = await accessPlanService.save({
        id: '00000000-0000-4000-8000-000000000004',
        name: 'Premium',
        description: 'Plano com 14 dias',
        modules: ['MOD-01'],
        isActive: true,
        monthlyPrice: 279.9,
        hasFreeTrial: true,
        freeTrialDays: 14,
        isMostPopular: false,
      })
      expect(trial14Res.success).toBe(true)
      if (trial14Res.success) {
        expect(trial14Res.data.hasFreeTrial).toBe(true)
        expect(trial14Res.data.freeTrialDays).toBe(14)
        expect(getPlanTrialDays(trial14Res.data)).toBe(14)
        expect(formatPlanTrialBadge(trial14Res.data)).toBe('14 dias grátis')
      }

      // Rejeita 0 dias quando teste grátis está marcado
      const invalidDaysRes = await accessPlanService.save({
        id: '00000000-0000-4000-8000-000000000004',
        name: 'Premium',
        description: 'Inválido',
        modules: ['MOD-01'],
        isActive: true,
        monthlyPrice: 279.9,
        hasFreeTrial: true,
        freeTrialDays: 0,
        isMostPopular: false,
      })
      expect(invalidDaysRes.success).toBe(false)
    })

    it('permite SOMENTE UM plano marcado como "Mais escolhido" e bloqueia selecionar outro enquanto houver um marcado', async () => {
      let dbPlans = SYSTEM_DEFAULT_ACCESS_PLANS.map((p) => ({
        id: p.id,
        name: p.name,
        description: p.description,
        module_codes: p.modules,
        is_active: p.isActive,
        is_system: p.isSystem,
        is_locked: p.isLocked,
        monthly_price: p.monthlyPrice,
        has_free_trial: p.hasFreeTrial,
        free_trial_days: p.freeTrialDays,
        is_most_popular: p.isMostPopular,
      }))

      mockRpc.mockImplementation((fnName: string, params?: Record<string, unknown>) => {
        if (fnName === 'admin_list_access_plans' || fnName === 'public_list_access_plans') {
          return Promise.resolve({ data: [...dbPlans], error: null })
        }
        if (fnName === 'admin_save_access_plan') {
          const updated = {
            id: (params?.p_id as string) || '00000000-0000-4000-8000-000000000099',
            name: params?.p_name as string,
            description: params?.p_description as string,
            module_codes: params?.p_module_codes as string[],
            is_active: params?.p_is_active as boolean,
            is_system: false,
            is_locked: false,
            monthly_price: (params?.p_monthly_price as number) ?? 189.9,
            has_free_trial: params?.p_has_free_trial as boolean,
            free_trial_days: params?.p_free_trial_days as number,
            is_most_popular: params?.p_is_most_popular as boolean,
          }
          const idx = dbPlans.findIndex((p) => p.id === updated.id)
          if (idx >= 0) dbPlans[idx] = updated
          else dbPlans.push(updated)
          return Promise.resolve({ data: updated, error: null })
        }
        return Promise.resolve({ data: null, error: null })
      })

      const initial = await accessPlanService.list()
      expect(initial.success).toBe(true)
      if (initial.success) {
        expect(getMostPopularPlan(initial.data)?.name).toBe('Completo')
      }

      // Tenta marcar Premium como mais escolhido enquanto Completo ainda está marcado -> DEVE BLOQUEAR
      const blockedRes = await accessPlanService.save({
        id: '00000000-0000-4000-8000-000000000004',
        name: 'Premium',
        description: 'Plano Premium',
        modules: ['MOD-01'],
        isActive: true,
        monthlyPrice: 279.9,
        hasFreeTrial: true,
        freeTrialDays: 30,
        isMostPopular: true,
      })
      expect(blockedRes.success).toBe(false)
      if (!blockedRes.success) {
        expect(blockedRes.error).toContain('Completo')
      }

      // Desmarca Completo primeiro
      const unmarkRes = await accessPlanService.save({
        id: '00000000-0000-4000-8000-000000000002',
        name: 'Completo',
        description: 'Plano Completo',
        modules: ['MOD-01'],
        isActive: true,
        monthlyPrice: 189.9,
        hasFreeTrial: true,
        freeTrialDays: 30,
        isMostPopular: false,
      })
      expect(unmarkRes.success).toBe(true)

      // Agora permite marcar Premium como "Mais escolhido"
      const markPremiumRes = await accessPlanService.save({
        id: '00000000-0000-4000-8000-000000000004',
        name: 'Premium',
        description: 'Plano Premium',
        modules: ['MOD-01'],
        isActive: true,
        monthlyPrice: 279.9,
        hasFreeTrial: true,
        freeTrialDays: 30,
        isMostPopular: true,
      })
      expect(markPremiumRes.success).toBe(true)

      const updatedPublic = await accessPlanService.listPublic()
      expect(getMostPopularPlan(updatedPublic)?.id).toBe('00000000-0000-4000-8000-000000000004')
    })
  })
})
