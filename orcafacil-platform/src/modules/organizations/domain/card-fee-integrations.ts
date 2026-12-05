/**
 * Camada de preparação para futuras integrações automáticas com APIs oficiais
 * de operadoras de cartão e importação em lote via CSV / Excel.
 *
 * IMPORTANTE: Não simula endpoints inexistentes nem fornece taxas fictícias.
 * O cadastro manual permanece independente e totalmente funcional.
 */

import type { CardBrand, CardModality, SettlementTermPreset } from './card-fees'

export interface CardOperatorSyncCapabilities {
  providerCode: string
  providerName: string
  supportsOfficialFeeLookup: boolean
  documentationUrl?: string
}

export interface CardOperatorFeeSyncAdapter {
  readonly capabilities: CardOperatorSyncCapabilities
  fetchOperatorFees(params: {
    organizationId: string
    externalMerchantId: string
  }): Promise<{
    supported: boolean
    message: string
  }>
}

/**
 * Registro de adaptadores oficiais. Permanece vazio até que uma operadora
 * tenha integração oficial documentada e credenciais configuradas.
 */
const registeredAdapters = new Map<string, CardOperatorFeeSyncAdapter>()

export function registerCardOperatorAdapter(adapter: CardOperatorFeeSyncAdapter): void {
  registeredAdapters.set(adapter.capabilities.providerCode, adapter)
}

export function getCardOperatorAdapter(
  providerCode: string | null | undefined,
): CardOperatorFeeSyncAdapter | null {
  if (!providerCode) return null
  return registeredAdapters.get(providerCode) ?? null
}

export interface CardFeeImportRow {
  operatorName: string
  brand: CardBrand
  modality: CardModality
  installments: number
  percentageFee: string
  fixedFee: string
  settlementTerm: SettlementTermPreset
  settlementDays: number
  validFrom: string
  validUntil: string | null
}

export interface CardFeeImportValidationResult {
  validRows: CardFeeImportRow[]
  errors: { rowIndex: number; message: string }[]
}

/**
 * Estrutura preparatória para validação de linhas importadas de planilhas CSV/Excel.
 */
export function validateCardFeeImportRows(
  rows: Partial<CardFeeImportRow>[],
): CardFeeImportValidationResult {
  const validRows: CardFeeImportRow[] = []
  const errors: { rowIndex: number; message: string }[] = []

  rows.forEach((row, index) => {
    const rowNumber = index + 1
    if (!row.operatorName || !row.operatorName.trim()) {
      errors.push({ rowIndex: rowNumber, message: 'Nome da operadora obrigatório.' })
      return
    }
    const pct = Number(String(row.percentageFee ?? '').replace(',', '.'))
    if (!Number.isFinite(pct) || pct < 0 || pct >= 100) {
      errors.push({ rowIndex: rowNumber, message: 'Taxa percentual inválida.' })
      return
    }
    const fixed = row.fixedFee ? Number(String(row.fixedFee).replace(',', '.')) : 0
    if (!Number.isFinite(fixed) || fixed < 0) {
      errors.push({ rowIndex: rowNumber, message: 'Taxa fixa inválida.' })
      return
    }
    const installments = Number(row.installments ?? 1)
    if (!Number.isInteger(installments) || installments < 1) {
      errors.push({ rowIndex: rowNumber, message: 'Quantidade de parcelas inválida.' })
      return
    }

    validRows.push({
      operatorName: row.operatorName.trim(),
      brand: row.brand ?? 'all',
      modality: row.modality ?? 'credit_cash',
      installments,
      percentageFee: pct.toFixed(4),
      fixedFee: fixed.toFixed(2),
      settlementTerm: row.settlementTerm ?? '30_days',
      settlementDays: Number.isInteger(row.settlementDays) ? Number(row.settlementDays) : 30,
      validFrom: row.validFrom ?? new Date().toISOString().slice(0, 10),
      validUntil: row.validUntil ?? null,
    })
  })

  return { validRows, errors }
}
