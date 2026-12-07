import { supabase } from '@app/config/supabase'
import type { ServiceResult } from '@shared/types/common'

export type FiscalProviderId = 'focus_nfe' | 'nfe_io' | 'fiscal_api' | 'consulta_danfe'

export interface FiscalApiSettings {
  id?: string
  provider: FiscalProviderId
  apiToken: string
  apiUrl: string
  isActive: boolean
  updatedAt?: string
}

function mapRpcRow(data: Record<string, any> | null | undefined): FiscalApiSettings {
  const rawProvider = String(data?.provider || 'focus_nfe').trim().toLowerCase()
  const provider: FiscalProviderId =
    rawProvider === 'nfe_io' ||
    rawProvider === 'fiscal_api' ||
    rawProvider === 'consulta_danfe'
      ? rawProvider
      : 'focus_nfe'

  return {
    id: data?.id ? String(data.id) : undefined,
    provider,
    apiToken: String(data?.api_token || ''),
    apiUrl: String(data?.api_url || ''),
    isActive: data?.is_active !== false,
    updatedAt: data?.updated_at ? String(data.updated_at) : undefined,
  }
}

export const fiscalApiSettingsService = {
  async getSettings(): Promise<ServiceResult<FiscalApiSettings>> {
    try {
      const { data, error } = await supabase.rpc('admin_get_fiscal_api_settings')
      if (error) {
        return {
          success: false,
          error: error.message || 'Não foi possível carregar as configurações da API fiscal.',
        }
      }

      return {
        success: true,
        data: mapRpcRow(data as Record<string, any>),
      }
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Erro inesperado ao carregar as configurações da API fiscal.',
      }
    }
  },

  async saveSettings(settings: FiscalApiSettings): Promise<ServiceResult<FiscalApiSettings>> {
    try {
      const { data, error } = await supabase.rpc('admin_save_fiscal_api_settings', {
        p_provider: settings.provider,
        p_api_token: settings.apiToken.trim(),
        p_api_url: settings.apiUrl.trim(),
        p_is_active: settings.isActive,
      })

      if (error) {
        return {
          success: false,
          error: error.message || 'Não foi possível salvar as configurações da API fiscal.',
        }
      }

      return {
        success: true,
        data: mapRpcRow(data as Record<string, any>),
      }
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Erro inesperado ao salvar as configurações da API fiscal.',
      }
    }
  },
}
