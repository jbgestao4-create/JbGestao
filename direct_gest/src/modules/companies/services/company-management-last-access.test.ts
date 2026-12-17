import { describe, it, expect, vi, beforeEach } from 'vitest'
import { companyManagementService } from './company-management.service'
import { supabase } from '@app/config/supabase'

vi.mock('@app/config/supabase', () => ({
  supabase: {
    rpc: vi.fn(),
    from: vi.fn(),
  },
}))

describe('companyManagementService - último acesso das empresas', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
  })

  it('mapeia corretamente last_access_at retornado pela RPC admin_get_all_organizations', async () => {
    ;(supabase.rpc as any) = vi.fn().mockResolvedValue({
      data: [
        {
          id: 'org-1',
          name: 'Infotech Informática Ltda',
          slug: 'infotech',
          is_active: true,
          trial_ends_at: null,
          created_at: '2026-12-04T19:51:32.000Z',
          admin_email: 'infotechclmg@yahoo.com.br',
          admin_name: 'Admin',
          cnpj: '',
          address: '',
          responsible: '',
          notes: '',
          members_count: 1,
          modules: ['dashboard'],
          access_plan_id: null,
          access_plan_name: null,
          access_plan_description: null,
          last_access_at: '2026-12-04T20:30:16.227901Z',
          logged_users_count: 0,
        },
        {
          id: 'org-2',
          name: 'Empresa Sem Acesso',
          slug: 'sem-acesso',
          is_active: true,
          trial_ends_at: null,
          created_at: '2026-12-10T10:00:00.000Z',
          admin_email: 'teste@empresa.com',
          admin_name: 'Admin',
          cnpj: '',
          address: '',
          responsible: '',
          notes: '',
          members_count: 1,
          modules: ['dashboard'],
          access_plan_id: null,
          access_plan_name: null,
          access_plan_description: null,
          last_access_at: null,
          logged_users_count: 0,
        },
      ],
      error: null,
    })

    ;(supabase.from as any) = vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        gt: vi.fn().mockResolvedValue({ data: [], error: null }),
      }),
    })

    const res = await companyManagementService.listAll()
    expect(res.success).toBe(true)
    if (res.success) {
      expect(res.data[0].lastAccessAt).toBe('2026-12-04T20:30:16.227901Z')
      expect(res.data[1].lastAccessAt).toBeNull()
    }
  })

  it('preserva last_access_at no fallback direto na tabela organizations quando a RPC falha', async () => {
    ;(supabase.rpc as any) = vi.fn().mockResolvedValue({
      data: null,
      error: { message: 'RPC unavailable' },
    })

    const selectMock = vi.fn().mockImplementation((cols: string) => {
      if (cols.includes('organization_id')) {
        return {
          gt: vi.fn().mockResolvedValue({ data: [], error: null }),
        }
      }
      return {
        order: vi.fn().mockResolvedValue({
          data: [
            {
              id: 'org-1',
              name: 'Infotech Informática Ltda',
              slug: 'infotech',
              is_active: true,
              trial_ends_at: null,
              created_at: '2026-12-04T19:51:32.000Z',
              admin_email: 'infotechclmg@yahoo.com.br',
              admin_name: 'Admin',
              cnpj: '',
              address: '',
              responsible: '',
              notes: '',
              last_access_at: '2026-12-04T20:30:16.227901Z',
            },
          ],
          error: null,
        }),
      }
    })

    ;(supabase.from as any) = vi.fn().mockReturnValue({
      select: selectMock,
    })

    const res = await companyManagementService.listAll()
    expect(res.success).toBe(true)
    expect(selectMock).toHaveBeenCalledWith(expect.stringContaining('last_access_at'))
    if (res.success) {
      expect(res.data[0].lastAccessAt).toBe('2026-12-04T20:30:16.227901Z')
    }
  })
})
