import { supabase } from '@app/config/supabase'
import { logger } from '@shared/lib/logger'
import type { ServiceResult } from '@shared/types/common'
import type {
  CardBrand,
  CardFeeHistoryAction,
  CardModality,
  CardOperator,
  CardOperatorFee,
  CardOperatorFeeHistoryEntry,
  FeePassThroughMode,
  OrganizationCardFeeSettings,
  SaleCardFeeSnapshot,
  SettlementTermPreset,
} from '../domain/card-fees'

interface OperatorRow {
  id: string
  organization_id: string
  name: string
  description: string | null
  is_active: boolean
  integration_provider: string | null
  external_merchant_id: string | null
  created_at: string
  updated_at: string
}

interface FeeRow {
  id: string
  organization_id: string
  operator_id: string
  brand: CardBrand
  modality: CardModality
  installments: number
  percentage_fee: string | number
  fixed_fee: string | number
  settlement_term: string
  settlement_days: number
  valid_from: string
  valid_until: string | null
  is_active: boolean
  created_at: string
  updated_at: string
  card_operators?: { name: string } | { name: string }[] | null
}

interface HistoryRow {
  id: string
  organization_id: string
  fee_id: string
  operator_id: string
  action: CardFeeHistoryAction
  previous_percentage_fee: string | number | null
  new_percentage_fee: string | number
  previous_fixed_fee: string | number | null
  new_fixed_fee: string | number
  previous_settlement_term: string | null
  new_settlement_term: string
  previous_valid_from: string | null
  new_valid_from: string
  previous_valid_until: string | null
  new_valid_until: string | null
  previous_is_active: boolean | null
  new_is_active: boolean
  changed_by: string | null
  changed_by_name: string
  changed_at: string
  notes: string | null
  card_operators?: { name: string } | { name: string }[] | null
  card_operator_fees?: {
    brand: CardBrand
    modality: CardModality
    installments: number
  } | {
    brand: CardBrand
    modality: CardModality
    installments: number
  }[] | null
}

function mapOperator(row: OperatorRow): CardOperator {
  return {
    id: row.id,
    organizationId: row.organization_id,
    name: row.name,
    description: row.description,
    isActive: row.is_active,
    integrationProvider: row.integration_provider,
    externalMerchantId: row.external_merchant_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function extractJoined<T>(val: T | T[] | null | undefined): T | undefined {
  if (!val) return undefined
  return Array.isArray(val) ? val[0] : val
}

function mapFee(row: FeeRow): CardOperatorFee {
  const op = extractJoined(row.card_operators)
  return {
    id: row.id,
    organizationId: row.organization_id,
    operatorId: row.operator_id,
    operatorName: op?.name,
    brand: row.brand,
    modality: row.modality,
    installments: Number(row.installments),
    percentageFee: Number(row.percentage_fee).toFixed(4),
    fixedFee: Number(row.fixed_fee).toFixed(2),
    settlementTerm: row.settlement_term,
    settlementDays: Number(row.settlement_days),
    validFrom: row.valid_from,
    validUntil: row.valid_until,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function mapHistory(row: HistoryRow): CardOperatorFeeHistoryEntry {
  const op = extractJoined(row.card_operators)
  const fee = extractJoined(row.card_operator_fees)
  return {
    id: row.id,
    organizationId: row.organization_id,
    feeId: row.fee_id,
    operatorId: row.operator_id,
    operatorName: op?.name,
    brand: fee?.brand,
    modality: fee?.modality,
    installments: fee?.installments,
    action: row.action,
    previousPercentageFee:
      row.previous_percentage_fee !== null ? Number(row.previous_percentage_fee).toFixed(4) : null,
    newPercentageFee: Number(row.new_percentage_fee).toFixed(4),
    previousFixedFee:
      row.previous_fixed_fee !== null ? Number(row.previous_fixed_fee).toFixed(2) : null,
    newFixedFee: Number(row.new_fixed_fee).toFixed(2),
    previousSettlementTerm: row.previous_settlement_term,
    newSettlementTerm: row.new_settlement_term,
    previousValidFrom: row.previous_valid_from,
    newValidFrom: row.new_valid_from,
    previousValidUntil: row.previous_valid_until,
    newValidUntil: row.new_valid_until,
    previousIsActive: row.previous_is_active,
    newIsActive: row.new_is_active,
    changedBy: row.changed_by,
    changedByName: row.changed_by_name,
    changedAt: row.changed_at,
    notes: row.notes,
  }
}

function translateDbError(error: { message?: string; code?: string } | null, fallback: string): string {
  if (!error) return fallback
  const msg = error.message ?? ''
  if (error.code === '23505' || msg.includes('idx_card_operators_org_name_unique')) {
    return 'Já existe uma operadora cadastrada com este nome nesta organização.'
  }
  if (msg.includes('operadora inativa')) {
    return 'Não é permitido cadastrar ou ativar taxas utilizando uma operadora inativa.'
  }
  if (msg.includes('vigência conflitante')) {
    return 'Já existe uma taxa ativa com período de vigência conflitante para esta operadora, bandeira, modalidade e parcelamento.'
  }
  if (msg.includes('utilizada em vendas')) {
    return 'Esta taxa já foi utilizada em vendas e não pode ser excluída definitivamente. Inative-a em vez de excluir.'
  }
  return msg || fallback
}

export const cardFeesService = {
  async listOperators(organizationId: string): Promise<ServiceResult<CardOperator[]>> {
    try {
      const { data, error } = await supabase
        .from('card_operators')
        .select('*')
        .eq('organization_id', organizationId)
        .order('name', { ascending: true })

      if (error) {
        return { success: false, error: translateDbError(error, 'Erro ao carregar operadoras.') }
      }

      return { success: true, data: ((data ?? []) as OperatorRow[]).map(mapOperator) }
    } catch (err) {
      logger.error('Erro inesperado ao listar operadoras de cartão', err)
      return { success: false, error: 'Erro ao carregar operadoras de cartão.' }
    }
  },

  async createOperator(params: {
    organizationId: string
    name: string
    description?: string | null
    isActive?: boolean
    userId?: string | null
  }): Promise<ServiceResult<CardOperator>> {
    try {
      const trimmedName = params.name.trim()
      if (!trimmedName) {
        return { success: false, error: 'O nome da operadora é obrigatório.' }
      }

      const { data, error } = await supabase
        .from('card_operators')
        .insert({
          organization_id: params.organizationId,
          name: trimmedName,
          description: params.description?.trim() || null,
          is_active: params.isActive ?? true,
          created_by: params.userId ?? null,
          updated_by: params.userId ?? null,
        })
        .select('*')
        .single()

      if (error || !data) {
        return { success: false, error: translateDbError(error, 'Erro ao cadastrar operadora.') }
      }

      return { success: true, data: mapOperator(data as OperatorRow) }
    } catch (err) {
      logger.error('Erro ao cadastrar operadora de cartão', err)
      return { success: false, error: 'Erro ao cadastrar operadora de cartão.' }
    }
  },

  async updateOperator(params: {
    id: string
    organizationId: string
    name: string
    description?: string | null
    isActive: boolean
    userId?: string | null
  }): Promise<ServiceResult<CardOperator>> {
    try {
      const trimmedName = params.name.trim()
      if (!trimmedName) {
        return { success: false, error: 'O nome da operadora é obrigatório.' }
      }

      const { data, error } = await supabase
        .from('card_operators')
        .update({
          name: trimmedName,
          description: params.description?.trim() || null,
          is_active: params.isActive,
          updated_by: params.userId ?? null,
        })
        .eq('id', params.id)
        .eq('organization_id', params.organizationId)
        .select('*')
        .single()

      if (error || !data) {
        return { success: false, error: translateDbError(error, 'Erro ao atualizar operadora.') }
      }

      return { success: true, data: mapOperator(data as OperatorRow) }
    } catch (err) {
      logger.error('Erro ao atualizar operadora de cartão', err)
      return { success: false, error: 'Erro ao atualizar operadora de cartão.' }
    }
  },

  async listFees(organizationId: string): Promise<ServiceResult<CardOperatorFee[]>> {
    try {
      const { data, error } = await supabase
        .from('card_operator_fees')
        .select('*, card_operators(name)')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false })

      if (error) {
        return { success: false, error: translateDbError(error, 'Erro ao carregar taxas de cartão.') }
      }

      return { success: true, data: ((data ?? []) as FeeRow[]).map(mapFee) }
    } catch (err) {
      logger.error('Erro inesperado ao listar taxas de cartão', err)
      return { success: false, error: 'Erro ao carregar taxas de cartão.' }
    }
  },

  async createFee(params: {
    organizationId: string
    operatorId: string
    brand: CardBrand
    modality: CardModality
    installments: number
    percentageFee: string
    fixedFee: string
    settlementTerm: SettlementTermPreset
    settlementDays: number
    validFrom: string
    validUntil: string | null
    isActive: boolean
    userId?: string | null
    userName?: string
  }): Promise<ServiceResult<CardOperatorFee>> {
    try {
      const normalizedInstallments = params.modality === 'credit_installment' ? params.installments : 1
      const pct = Number(params.percentageFee.replace(',', '.'))
      const fixed = params.fixedFee.trim() === '' ? 0 : Number(params.fixedFee.replace(',', '.'))

      const { data, error } = await supabase
        .from('card_operator_fees')
        .insert({
          organization_id: params.organizationId,
          operator_id: params.operatorId,
          brand: params.brand,
          modality: params.modality,
          installments: normalizedInstallments,
          percentage_fee: pct,
          fixed_fee: fixed,
          settlement_term: params.settlementTerm,
          settlement_days: params.settlementDays,
          valid_from: params.validFrom,
          valid_until: params.validUntil || null,
          is_active: params.isActive,
          created_by: params.userId ?? null,
          updated_by: params.userId ?? null,
        })
        .select('*, card_operators(name)')
        .single()

      if (error || !data) {
        return { success: false, error: translateDbError(error, 'Erro ao cadastrar taxa.') }
      }

      const created = mapFee(data as FeeRow)

      await supabase.from('card_operator_fee_history').insert({
        organization_id: params.organizationId,
        fee_id: created.id,
        operator_id: created.operatorId,
        action: 'created',
        previous_percentage_fee: null,
        new_percentage_fee: pct,
        previous_fixed_fee: null,
        new_fixed_fee: fixed,
        previous_settlement_term: null,
        new_settlement_term: params.settlementTerm,
        previous_valid_from: null,
        new_valid_from: params.validFrom,
        previous_valid_until: null,
        new_valid_until: params.validUntil || null,
        previous_is_active: null,
        new_is_active: params.isActive,
        changed_by: params.userId ?? null,
        changed_by_name: params.userName?.trim() || 'Usuário',
        notes: 'Cadastro inicial da taxa',
      })

      return { success: true, data: created }
    } catch (err) {
      logger.error('Erro ao cadastrar taxa de cartão', err)
      return { success: false, error: 'Erro ao cadastrar taxa de cartão.' }
    }
  },

  async updateFee(params: {
    id: string
    organizationId: string
    operatorId: string
    brand: CardBrand
    modality: CardModality
    installments: number
    percentageFee: string
    fixedFee: string
    settlementTerm: SettlementTermPreset
    settlementDays: number
    validFrom: string
    validUntil: string | null
    isActive: boolean
    userId?: string | null
    userName?: string
  }): Promise<ServiceResult<CardOperatorFee>> {
    try {
      const { data: previousRow } = await supabase
        .from('card_operator_fees')
        .select('*')
        .eq('id', params.id)
        .eq('organization_id', params.organizationId)
        .single()

      if (!previousRow) {
        return { success: false, error: 'Taxa não encontrada.' }
      }

      const normalizedInstallments = params.modality === 'credit_installment' ? params.installments : 1
      const pct = Number(params.percentageFee.replace(',', '.'))
      const fixed = params.fixedFee.trim() === '' ? 0 : Number(params.fixedFee.replace(',', '.'))

      const { data, error } = await supabase
        .from('card_operator_fees')
        .update({
          operator_id: params.operatorId,
          brand: params.brand,
          modality: params.modality,
          installments: normalizedInstallments,
          percentage_fee: pct,
          fixed_fee: fixed,
          settlement_term: params.settlementTerm,
          settlement_days: params.settlementDays,
          valid_from: params.validFrom,
          valid_until: params.validUntil || null,
          is_active: params.isActive,
          updated_by: params.userId ?? null,
        })
        .eq('id', params.id)
        .eq('organization_id', params.organizationId)
        .select('*, card_operators(name)')
        .single()

      if (error || !data) {
        return { success: false, error: translateDbError(error, 'Erro ao atualizar taxa.') }
      }

      const updated = mapFee(data as FeeRow)

      await supabase.from('card_operator_fee_history').insert({
        organization_id: params.organizationId,
        fee_id: updated.id,
        operator_id: updated.operatorId,
        action: 'updated',
        previous_percentage_fee: previousRow.percentage_fee,
        new_percentage_fee: pct,
        previous_fixed_fee: previousRow.fixed_fee,
        new_fixed_fee: fixed,
        previous_settlement_term: previousRow.settlement_term,
        new_settlement_term: params.settlementTerm,
        previous_valid_from: previousRow.valid_from,
        new_valid_from: params.validFrom,
        previous_valid_until: previousRow.valid_until,
        new_valid_until: params.validUntil || null,
        previous_is_active: previousRow.is_active,
        new_is_active: params.isActive,
        changed_by: params.userId ?? null,
        changed_by_name: params.userName?.trim() || 'Usuário',
        notes: 'Atualização de condições comerciais',
      })

      return { success: true, data: updated }
    } catch (err) {
      logger.error('Erro ao atualizar taxa de cartão', err)
      return { success: false, error: 'Erro ao atualizar taxa de cartão.' }
    }
  },

  async toggleFeeStatus(params: {
    fee: CardOperatorFee
    isActive: boolean
    userId?: string | null
    userName?: string
  }): Promise<ServiceResult<CardOperatorFee>> {
    try {
      const { data, error } = await supabase
        .from('card_operator_fees')
        .update({
          is_active: params.isActive,
          updated_by: params.userId ?? null,
        })
        .eq('id', params.fee.id)
        .eq('organization_id', params.fee.organizationId)
        .select('*, card_operators(name)')
        .single()

      if (error || !data) {
        return { success: false, error: translateDbError(error, 'Erro ao alterar status da taxa.') }
      }

      const updated = mapFee(data as FeeRow)

      await supabase.from('card_operator_fee_history').insert({
        organization_id: params.fee.organizationId,
        fee_id: updated.id,
        operator_id: updated.operatorId,
        action: params.isActive ? 'activated' : 'inactivated',
        previous_percentage_fee: Number(params.fee.percentageFee),
        new_percentage_fee: Number(updated.percentageFee),
        previous_fixed_fee: Number(params.fee.fixedFee),
        new_fixed_fee: Number(updated.fixedFee),
        previous_settlement_term: params.fee.settlementTerm,
        new_settlement_term: updated.settlementTerm,
        previous_valid_from: params.fee.validFrom,
        new_valid_from: updated.validFrom,
        previous_valid_until: params.fee.validUntil,
        new_valid_until: updated.validUntil,
        previous_is_active: params.fee.isActive,
        new_is_active: updated.isActive,
        changed_by: params.userId ?? null,
        changed_by_name: params.userName?.trim() || 'Usuário',
        notes: params.isActive ? 'Taxa reativada' : 'Taxa inativada',
      })

      return { success: true, data: updated }
    } catch (err) {
      logger.error('Erro ao alterar status da taxa', err)
      return { success: false, error: 'Erro ao alterar status da taxa.' }
    }
  },

  async listFeeHistory(
    organizationId: string,
    feeId?: string,
  ): Promise<ServiceResult<CardOperatorFeeHistoryEntry[]>> {
    try {
      let query = supabase
        .from('card_operator_fee_history')
        .select('*, card_operators(name), card_operator_fees(brand, modality, installments)')
        .eq('organization_id', organizationId)
        .order('changed_at', { ascending: false })
        .limit(200)

      if (feeId) {
        query = query.eq('fee_id', feeId)
      }

      const { data, error } = await query

      if (error) {
        return { success: false, error: translateDbError(error, 'Erro ao carregar histórico.') }
      }

      return { success: true, data: ((data ?? []) as HistoryRow[]).map(mapHistory) }
    } catch (err) {
      logger.error('Erro ao carregar histórico de taxas', err)
      return { success: false, error: 'Erro ao carregar histórico de taxas.' }
    }
  },

  async getSettings(organizationId: string): Promise<ServiceResult<OrganizationCardFeeSettings>> {
    try {
      const { data, error } = await supabase
        .from('organization_card_fee_settings')
        .select('*')
        .eq('organization_id', organizationId)
        .maybeSingle()

      if (error) {
        return {
          success: false,
          error: translateDbError(error, 'Erro ao carregar configuração de repasse.'),
        }
      }

      if (!data) {
        return {
          success: true,
          data: {
            organizationId,
            feePassThroughMode: 'merchant_absorbs',
            updatedAt: new Date().toISOString(),
          },
        }
      }

      return {
        success: true,
        data: {
          organizationId: data.organization_id as string,
          feePassThroughMode: data.fee_pass_through_mode as FeePassThroughMode,
          updatedAt: data.updated_at as string,
        },
      }
    } catch (err) {
      logger.error('Erro ao buscar configuração de repasse de taxas', err)
      return { success: false, error: 'Erro ao carregar configuração de repasse.' }
    }
  },

  async saveSettings(params: {
    organizationId: string
    feePassThroughMode: FeePassThroughMode
    userId?: string | null
  }): Promise<ServiceResult<OrganizationCardFeeSettings>> {
    try {
      const { data, error } = await supabase
        .from('organization_card_fee_settings')
        .upsert(
          {
            organization_id: params.organizationId,
            fee_pass_through_mode: params.feePassThroughMode,
            updated_by: params.userId ?? null,
          },
          { onConflict: 'organization_id' },
        )
        .select('*')
        .single()

      if (error || !data) {
        return {
          success: false,
          error: translateDbError(error, 'Erro ao salvar configuração de repasse.'),
        }
      }

      return {
        success: true,
        data: {
          organizationId: data.organization_id as string,
          feePassThroughMode: data.fee_pass_through_mode as FeePassThroughMode,
          updatedAt: data.updated_at as string,
        },
      }
    } catch (err) {
      logger.error('Erro ao salvar configuração de repasse de taxas', err)
      return { success: false, error: 'Erro ao salvar configuração de repasse.' }
    }
  },

  /**
   * Grava o snapshot imutável das condições comerciais aplicadas no momento de uma venda.
   */
  async recordSaleCardFeeSnapshot(params: {
    organizationId: string
    saleId: string | null
    feeId: string | null
    operatorId: string | null
    operatorName: string
    brand: CardBrand
    modality: CardModality
    installments: number
    percentageFee: string
    fixedFee: string
    settlementTerm: string
    settlementDays: number
    feePassThroughMode: FeePassThroughMode
    grossAmount: string
    chargedAmount: string
    feeAmount: string
    netAmount: string
  }): Promise<ServiceResult<SaleCardFeeSnapshot>> {
    try {
      const { data, error } = await supabase
        .from('sale_card_fee_snapshots')
        .insert({
          organization_id: params.organizationId,
          sale_id: params.saleId,
          fee_id: params.feeId,
          operator_id: params.operatorId,
          operator_name: params.operatorName,
          brand: params.brand,
          modality: params.modality,
          installments: params.installments,
          percentage_fee: Number(params.percentageFee),
          fixed_fee: Number(params.fixedFee),
          settlement_term: params.settlementTerm,
          settlement_days: params.settlementDays,
          fee_pass_through_mode: params.feePassThroughMode,
          gross_amount: Number(params.grossAmount),
          charged_amount: Number(params.chargedAmount),
          fee_amount: Number(params.feeAmount),
          net_amount: Number(params.netAmount),
        })
        .select('*')
        .single()

      if (error || !data) {
        return {
          success: false,
          error: translateDbError(error, 'Erro ao registrar snapshot da taxa na venda.'),
        }
      }

      return {
        success: true,
        data: {
          id: data.id as string,
          organizationId: data.organization_id as string,
          saleId: (data.sale_id as string | null) ?? null,
          feeId: (data.fee_id as string | null) ?? null,
          operatorId: (data.operator_id as string | null) ?? null,
          operatorName: data.operator_name as string,
          brand: data.brand as CardBrand,
          modality: data.modality as CardModality,
          installments: Number(data.installments),
          percentageFee: Number(data.percentage_fee).toFixed(4),
          fixedFee: Number(data.fixed_fee).toFixed(2),
          settlementTerm: data.settlement_term as string,
          settlementDays: Number(data.settlement_days),
          feePassThroughMode: data.fee_pass_through_mode as FeePassThroughMode,
          grossAmount: Number(data.gross_amount).toFixed(2),
          chargedAmount: Number(data.charged_amount).toFixed(2),
          feeAmount: Number(data.fee_amount).toFixed(2),
          netAmount: Number(data.net_amount).toFixed(2),
          createdAt: data.created_at as string,
        },
      }
    } catch (err) {
      logger.error('Erro ao gravar snapshot de taxa de venda', err)
      return { success: false, error: 'Erro ao gravar snapshot da taxa na venda.' }
    }
  },
}
