/**
 * Domínio de Taxas de Cartão: tipos, constantes, validações, resolução de taxa
 * vigente e cálculos financeiros com precisão decimal para operações em BRL.
 */

export type CardBrand =
  | 'all'
  | 'visa'
  | 'mastercard'
  | 'elo'
  | 'amex'
  | 'hipercard'
  | 'other'

export type CardModality = 'debit' | 'credit_cash' | 'credit_installment'

export type SettlementTermPreset = 'instant' | '1_day' | '14_days' | '30_days' | 'custom'

export type FeePassThroughMode = 'merchant_absorbs' | 'pass_to_customer'

export type CardFeeHistoryAction = 'created' | 'updated' | 'activated' | 'inactivated'

export const CARD_BRAND_OPTIONS: { value: CardBrand; label: string }[] = [
  { value: 'all', label: 'Todas as bandeiras (Padrão)' },
  { value: 'visa', label: 'Visa' },
  { value: 'mastercard', label: 'Mastercard' },
  { value: 'elo', label: 'Elo' },
  { value: 'amex', label: 'American Express' },
  { value: 'hipercard', label: 'Hipercard' },
  { value: 'other', label: 'Outras' },
]

export const CARD_BRAND_LABELS: Record<CardBrand, string> = {
  all: 'Todas as bandeiras',
  visa: 'Visa',
  mastercard: 'Mastercard',
  elo: 'Elo',
  amex: 'American Express',
  hipercard: 'Hipercard',
  other: 'Outras',
}

export const CARD_MODALITY_OPTIONS: { value: CardModality; label: string }[] = [
  { value: 'debit', label: 'Débito' },
  { value: 'credit_cash', label: 'Crédito à vista' },
  { value: 'credit_installment', label: 'Crédito parcelado' },
]

export const CARD_MODALITY_LABELS: Record<CardModality, string> = {
  debit: 'Débito',
  credit_cash: 'Crédito à vista',
  credit_installment: 'Crédito parcelado',
}

export const SETTLEMENT_TERM_OPTIONS: {
  value: SettlementTermPreset
  label: string
  days: number
}[] = [
  { value: 'instant', label: 'Na hora', days: 0 },
  { value: '1_day', label: '1 dia', days: 1 },
  { value: '14_days', label: '14 dias', days: 14 },
  { value: '30_days', label: '30 dias', days: 30 },
  { value: 'custom', label: 'Outro prazo', days: 0 },
]

export const PASS_THROUGH_MODE_LABELS: Record<FeePassThroughMode, string> = {
  merchant_absorbs: 'Empresa absorve a taxa',
  pass_to_customer: 'Repassar a taxa ao cliente',
}

export interface CardOperator {
  id: string
  organizationId: string
  name: string
  description: string | null
  isActive: boolean
  integrationProvider: string | null
  externalMerchantId: string | null
  createdAt: string
  updatedAt: string
}

export interface CardOperatorFee {
  id: string
  organizationId: string
  operatorId: string
  operatorName?: string
  brand: CardBrand
  modality: CardModality
  installments: number
  percentageFee: string
  fixedFee: string
  settlementTerm: string
  settlementDays: number
  validFrom: string
  validUntil: string | null
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface CardOperatorFeeHistoryEntry {
  id: string
  organizationId: string
  feeId: string
  operatorId: string
  operatorName?: string
  brand?: CardBrand
  modality?: CardModality
  installments?: number
  action: CardFeeHistoryAction
  previousPercentageFee: string | null
  newPercentageFee: string
  previousFixedFee: string | null
  newFixedFee: string
  previousSettlementTerm: string | null
  newSettlementTerm: string
  previousValidFrom: string | null
  newValidFrom: string
  previousValidUntil: string | null
  newValidUntil: string | null
  previousIsActive: boolean | null
  newIsActive: boolean
  changedBy: string | null
  changedByName: string
  changedAt: string
  notes: string | null
}

export interface OrganizationCardFeeSettings {
  organizationId: string
  feePassThroughMode: FeePassThroughMode
  updatedAt: string
}

export interface SaleCardFeeSnapshot {
  id: string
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
  createdAt: string
}

export interface CardFeeSimulationResult {
  fee: CardOperatorFee
  usedFallbackAllBrands: boolean
  passThroughMode: FeePassThroughMode
  baseSaleAmount: string
  chargedAmount: string
  percentageFee: string
  percentageFeeAmount: string
  fixedFeeAmount: string
  totalFeeAmount: string
  netAmount: string
  customerSurcharge: string
}

/**
 * Arredondamento financeiro HALF_UP com 2 casas decimais evitando imprecisão de ponto flutuante.
 */
export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.round((value + Number.EPSILON) * 100) / 100
}

export function formatMoneyDecimal(value: number): string {
  return roundMoney(value).toFixed(2)
}

export function formatSettlementTerm(settlementTerm: string, settlementDays: number): string {
  switch (settlementTerm) {
    case 'instant':
      return 'Na hora'
    case '1_day':
      return '1 dia'
    case '14_days':
      return '14 dias'
    case '30_days':
      return '30 dias'
    default:
      return settlementDays === 1 ? '1 dia' : `${settlementDays} dias`
  }
}

export const ALL_INSTALLMENTS = 0

export function formatInstallmentsLabel(modality: CardModality, installments: number): string {
  if (modality === 'debit') return 'À vista (Débito)'
  if (modality === 'credit_cash') return '1x (À vista)'
  if (installments === ALL_INSTALLMENTS) return 'Todas as parcelas'
  return `${installments}x`
}

export function isFeeValidOnDate(
  fee: Pick<CardOperatorFee, 'validFrom' | 'validUntil' | 'isActive'>,
  referenceDate: string,
): boolean {
  if (!fee.isActive) return false
  if (fee.validFrom > referenceDate) return false
  if (fee.validUntil && fee.validUntil < referenceDate) return false
  return true
}

export function doValidityRangesOverlap(
  aFrom: string,
  aUntil: string | null,
  bFrom: string,
  bUntil: string | null,
): boolean {
  const effectiveAUntil = aUntil || '9999-12-31'
  const effectiveBUntil = bUntil || '9999-12-31'
  return aFrom <= effectiveBUntil && effectiveAUntil >= bFrom
}

/**
 * Localiza a taxa aplicável para uma simulação ou venda.
 * Regra: usa taxa específica da bandeira quando existir; caso contrário, recorre a "all" (Todas as bandeiras).
 */
export function resolveApplicableCardFee(
  fees: CardOperatorFee[],
  params: {
    operatorId: string
    brand: CardBrand
    modality: CardModality
    installments: number
    referenceDate?: string
  },
): { fee: CardOperatorFee; usedFallbackAllBrands: boolean } | null {
  const refDate = params.referenceDate ?? new Date().toISOString().slice(0, 10)
  const targetInstallments = params.modality === 'credit_installment' ? params.installments : 1

  const pickByBrand = (
    candidates: CardOperatorFee[],
  ): { fee: CardOperatorFee; usedFallbackAllBrands: boolean } | null => {
    if (candidates.length === 0) return null

    const specificMatches = candidates
      .filter((f) => f.brand === params.brand)
      .sort((a, b) => b.validFrom.localeCompare(a.validFrom))

    if (specificMatches.length > 0) {
      return { fee: specificMatches[0], usedFallbackAllBrands: false }
    }

    if (params.brand !== 'all') {
      const fallbackMatches = candidates
        .filter((f) => f.brand === 'all')
        .sort((a, b) => b.validFrom.localeCompare(a.validFrom))

      if (fallbackMatches.length > 0) {
        return { fee: fallbackMatches[0], usedFallbackAllBrands: true }
      }
    } else {
      const anyBrandMatches = [...candidates].sort((a, b) => b.validFrom.localeCompare(a.validFrom))
      if (anyBrandMatches.length > 0) {
        return { fee: anyBrandMatches[0], usedFallbackAllBrands: true }
      }
    }

    return null
  }

  const baseEligible = fees.filter(
    (f) =>
      f.operatorId === params.operatorId &&
      f.modality === params.modality &&
      isFeeValidOnDate(f, refDate),
  )

  const exactInstallmentCandidates = baseEligible.filter((f) => f.installments === targetInstallments)
  const exactMatch = pickByBrand(exactInstallmentCandidates)
  if (exactMatch) return exactMatch

  // Fallback para taxa configurada como "Todas as parcelas" (installments === 0) no crédito parcelado
  if (params.modality === 'credit_installment' && targetInstallments !== ALL_INSTALLMENTS) {
    const allInstallmentsCandidates = baseEligible.filter((f) => f.installments === ALL_INSTALLMENTS)
    const allInstallmentsMatch = pickByBrand(allInstallmentsCandidates)
    if (allInstallmentsMatch) return allInstallmentsMatch
  }

  return null
}

/**
 * Calcula os custos da transação e o valor líquido / repasse ao cliente.
 *
 * - merchant_absorbs: taxa descontada do valor da venda.
 * - pass_to_customer: calcula o valor bruto necessário para que o lojista receba o valor desejado:
 *     valorCobrado = (valorDesejado + taxaFixa) / (1 - taxaPercentual/100)
 */
export function calculateCardFeeSimulation(params: {
  fee: CardOperatorFee
  usedFallbackAllBrands?: boolean
  saleAmount: number
  passThroughMode: FeePassThroughMode
}): CardFeeSimulationResult {
  const saleAmount = roundMoney(params.saleAmount)
  const percentage = Number(params.fee.percentageFee)
  const fixedFee = roundMoney(Number(params.fee.fixedFee))

  if (!Number.isFinite(saleAmount) || saleAmount <= 0) {
    throw new Error('O valor da venda deve ser maior que zero.')
  }
  if (!Number.isFinite(percentage) || percentage < 0 || percentage >= 100) {
    throw new Error('A taxa percentual deve estar entre 0% e 99,99%.')
  }
  if (!Number.isFinite(fixedFee) || fixedFee < 0) {
    throw new Error('A taxa fixa não pode ser negativa.')
  }

  const rate = percentage / 100

  if (params.passThroughMode === 'pass_to_customer') {
    const charged = roundMoney((saleAmount + fixedFee) / (1 - rate))
    const percentageFeeAmount = roundMoney(charged * rate)
    const totalFeeAmount = roundMoney(percentageFeeAmount + fixedFee)
    const netAmount = Math.max(0, roundMoney(charged - totalFeeAmount))
    const customerSurcharge = Math.max(0, roundMoney(charged - saleAmount))

    return {
      fee: params.fee,
      usedFallbackAllBrands: Boolean(params.usedFallbackAllBrands),
      passThroughMode: params.passThroughMode,
      baseSaleAmount: formatMoneyDecimal(saleAmount),
      chargedAmount: formatMoneyDecimal(charged),
      percentageFee: percentage.toFixed(2),
      percentageFeeAmount: formatMoneyDecimal(percentageFeeAmount),
      fixedFeeAmount: formatMoneyDecimal(fixedFee),
      totalFeeAmount: formatMoneyDecimal(totalFeeAmount),
      netAmount: formatMoneyDecimal(netAmount),
      customerSurcharge: formatMoneyDecimal(customerSurcharge),
    }
  }

  const percentageFeeAmount = roundMoney(saleAmount * rate)
  const totalFeeAmount = roundMoney(percentageFeeAmount + fixedFee)
  const netAmount = Math.max(0, roundMoney(saleAmount - totalFeeAmount))

  return {
    fee: params.fee,
    usedFallbackAllBrands: Boolean(params.usedFallbackAllBrands),
    passThroughMode: params.passThroughMode,
    baseSaleAmount: formatMoneyDecimal(saleAmount),
    chargedAmount: formatMoneyDecimal(saleAmount),
    percentageFee: percentage.toFixed(2),
    percentageFeeAmount: formatMoneyDecimal(percentageFeeAmount),
    fixedFeeAmount: formatMoneyDecimal(fixedFee),
    totalFeeAmount: formatMoneyDecimal(totalFeeAmount),
    netAmount: formatMoneyDecimal(netAmount),
    customerSurcharge: '0.00',
  }
}

export interface CardFeeFormValidationInput {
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
}

export function validateCardFeeInput(
  input: CardFeeFormValidationInput,
  existingFees: CardOperatorFee[],
  editingFeeId?: string,
  operatorIsActive = true,
): string | null {
  if (!input.operatorId) {
    return 'Selecione uma operadora de cartão.'
  }
  if (( !editingFeeId || input.isActive ) && !operatorIsActive) {
    return 'Não é permitido cadastrar ou ativar taxas utilizando uma operadora inativa.'
  }

  const pct = Number(input.percentageFee.replace(',', '.'))
  if (!Number.isFinite(pct) || pct < 0 || pct >= 100) {
    return 'Informe uma taxa percentual válida entre 0% e 99,99%.'
  }

  const fixed = input.fixedFee.trim() === '' ? 0 : Number(input.fixedFee.replace(',', '.'))
  if (!Number.isFinite(fixed) || fixed < 0) {
    return 'A taxa fixa não pode ser negativa.'
  }

  if (input.modality === 'credit_installment') {
    if (!Number.isInteger(input.installments) || input.installments < 0) {
      return 'Informe uma quantidade de parcelas válida ou selecione "Todas as parcelas".'
    }
  } else if (!Number.isInteger(input.installments) || input.installments !== 1) {
    return 'Para débito ou crédito à vista, a quantidade de parcelas deve ser 1x.'
  }

  if (!Number.isInteger(input.settlementDays) || input.settlementDays < 0) {
    return 'O prazo de recebimento em dias não pode ser negativo.'
  }

  if (!input.validFrom) {
    return 'Informe a data inicial de vigência.'
  }

  if (input.validUntil && input.validUntil < input.validFrom) {
    return 'A data final de vigência deve ser igual ou posterior à data inicial.'
  }

  if (input.isActive) {
    const normalizedInstallments = input.modality === 'credit_installment' ? input.installments : 1
    const conflict = existingFees.find(
      (f) =>
        f.id !== editingFeeId &&
        f.isActive &&
        f.operatorId === input.operatorId &&
        f.brand === input.brand &&
        f.modality === input.modality &&
        f.installments === normalizedInstallments &&
        doValidityRangesOverlap(input.validFrom, input.validUntil, f.validFrom, f.validUntil),
    )

    if (conflict) {
      return 'Já existe uma taxa ativa com período de vigência conflitante para esta operadora, bandeira, modalidade e parcelamento.'
    }
  }

  return null
}
