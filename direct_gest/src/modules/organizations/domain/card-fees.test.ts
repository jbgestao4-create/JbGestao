import { describe, expect, it } from 'vitest'
import {
  calculateCardFeeSimulation,
  resolveApplicableCardFee,
  validateCardFeeInput,
  type CardOperatorFee,
} from './card-fees'

function makeFee(overrides: Partial<CardOperatorFee> = {}): CardOperatorFee {
  return {
    id: 'fee-1',
    organizationId: 'org-1',
    operatorId: 'op-1',
    operatorName: 'Stone',
    brand: 'all',
    modality: 'credit_cash',
    installments: 1,
    percentageFee: '3.5000',
    fixedFee: '0.00',
    settlementTerm: '30_days',
    settlementDays: 30,
    validFrom: '2026-01-01',
    validUntil: null,
    isActive: true,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

describe('card-fees domain', () => {
  describe('calculateCardFeeSimulation', () => {
    it('calculates merchant_absorbs accurately for percentage-only fee (R$ 1.000,00 @ 3,50%)', () => {
      const fee = makeFee({ percentageFee: '3.5000', fixedFee: '0.00' })
      const result = calculateCardFeeSimulation({
        fee,
        saleAmount: 1000,
        passThroughMode: 'merchant_absorbs',
      })

      expect(result.chargedAmount).toBe('1000.00')
      expect(result.percentageFeeAmount).toBe('35.00')
      expect(result.fixedFeeAmount).toBe('0.00')
      expect(result.totalFeeAmount).toBe('35.00')
      expect(result.netAmount).toBe('965.00')
      expect(result.customerSurcharge).toBe('0.00')
    })

    it('calculates merchant_absorbs with percentage and fixed fee', () => {
      const fee = makeFee({ percentageFee: '2.9900', fixedFee: '0.50' })
      const result = calculateCardFeeSimulation({
        fee,
        saleAmount: 100,
        passThroughMode: 'merchant_absorbs',
      })

      expect(result.percentageFeeAmount).toBe('2.99')
      expect(result.fixedFeeAmount).toBe('0.50')
      expect(result.totalFeeAmount).toBe('3.49')
      expect(result.netAmount).toBe('96.51')
    })

    it('calculates pass_to_customer so merchant receives desired net amount', () => {
      const fee = makeFee({ percentageFee: '5.0000', fixedFee: '1.00' })
      const result = calculateCardFeeSimulation({
        fee,
        saleAmount: 100,
        passThroughMode: 'pass_to_customer',
      })

      // (100 + 1) / (1 - 0.05) = 101 / 0.95 = 106.32
      expect(result.chargedAmount).toBe('106.32')
      expect(result.percentageFeeAmount).toBe('5.32')
      expect(result.fixedFeeAmount).toBe('1.00')
      expect(result.totalFeeAmount).toBe('6.32')
      expect(result.netAmount).toBe('100.00')
      expect(result.customerSurcharge).toBe('6.32')
    })
  })

  describe('resolveApplicableCardFee', () => {
    it('prefers specific brand fee over "all" fallback', () => {
      const fees = [
        makeFee({ id: 'fee-all', brand: 'all', percentageFee: '3.5000' }),
        makeFee({ id: 'fee-visa', brand: 'visa', percentageFee: '2.8000' }),
      ]

      const resolved = resolveApplicableCardFee(fees, {
        operatorId: 'op-1',
        brand: 'visa',
        modality: 'credit_cash',
        installments: 1,
        referenceDate: '2026-06-01',
      })

      expect(resolved?.fee.id).toBe('fee-visa')
      expect(resolved?.usedFallbackAllBrands).toBe(false)
    })

    it('falls back to "all" when specific brand does not exist', () => {
      const fees = [makeFee({ id: 'fee-all', brand: 'all', percentageFee: '3.5000' })]

      const resolved = resolveApplicableCardFee(fees, {
        operatorId: 'op-1',
        brand: 'elo',
        modality: 'credit_cash',
        installments: 1,
        referenceDate: '2026-06-01',
      })

      expect(resolved?.fee.id).toBe('fee-all')
      expect(resolved?.usedFallbackAllBrands).toBe(true)
    })

    it('ignores inactive or expired fees', () => {
      const fees = [
        makeFee({
          id: 'fee-expired',
          brand: 'visa',
          validFrom: '2025-01-01',
          validUntil: '2025-12-31',
        }),
        makeFee({ id: 'fee-inactive', brand: 'visa', isActive: false }),
      ]

      const resolved = resolveApplicableCardFee(fees, {
        operatorId: 'op-1',
        brand: 'visa',
        modality: 'credit_cash',
        installments: 1,
        referenceDate: '2026-06-01',
      })

      expect(resolved).toBeNull()
    })
  })

  describe('validateCardFeeInput', () => {
    const baseInput = {
      operatorId: 'op-1',
      brand: 'visa' as const,
      modality: 'credit_installment' as const,
      installments: 3,
      percentageFee: '4.50',
      fixedFee: '0.00',
      settlementTerm: '30_days' as const,
      settlementDays: 30,
      validFrom: '2026-06-01',
      validUntil: '2026-12-31',
      isActive: true,
    }

    it('rejects negative percentage, fixed fees, negative installments or zero installments on debit', () => {
      expect(validateCardFeeInput({ ...baseInput, percentageFee: '-1' }, [])).not.toBeNull()
      expect(validateCardFeeInput({ ...baseInput, fixedFee: '-0.50' }, [])).not.toBeNull()
      expect(validateCardFeeInput({ ...baseInput, installments: -1 }, [])).not.toBeNull()
      expect(validateCardFeeInput({ ...baseInput, modality: 'debit', installments: 0 }, [])).not.toBeNull()
    })

    it('rejects inactive operator', () => {
      expect(validateCardFeeInput(baseInput, [], undefined, false)).toContain('operadora inativa')
    })

    it('rejects overlapping validity period for active fees with same key', () => {
      const existing = [
        makeFee({
          id: 'fee-existing',
          brand: 'visa',
          modality: 'credit_installment',
          installments: 3,
          validFrom: '2026-01-01',
          validUntil: '2026-07-01',
        }),
      ]
      expect(validateCardFeeInput(baseInput, existing)).toContain('vigência conflitante')
    })

    it('allows non-overlapping validity period for the same key', () => {
      const existing = [
        makeFee({
          id: 'fee-existing',
          brand: 'visa',
          modality: 'credit_installment',
          installments: 3,
          validFrom: '2026-01-01',
          validUntil: '2026-05-31',
        }),
      ]
      expect(validateCardFeeInput(baseInput, existing)).toBeNull()
    })

    it('accepts installments = 0 (Todas as parcelas) for credit_installment and resolves it as fallback', () => {
      expect(
        validateCardFeeInput(
          { ...baseInput, modality: 'credit_installment', installments: 0 },
          [],
        ),
      ).toBeNull()

      const allInstallmentsFee = makeFee({
        id: 'fee-all-inst',
        brand: 'all',
        modality: 'credit_installment',
        installments: 0,
        percentageFee: '4.50',
      })
      const specific12xFee = makeFee({
        id: 'fee-12x',
        brand: 'all',
        modality: 'credit_installment',
        installments: 12,
        percentageFee: '12.00',
      })

      // 6x usa fallback "Todas as parcelas"
      const resolved6x = resolveApplicableCardFee([allInstallmentsFee, specific12xFee], {
        operatorId: 'op-1',
        brand: 'visa',
        modality: 'credit_installment',
        installments: 6,
        referenceDate: '2026-06-15',
      })
      expect(resolved6x?.fee.id).toBe('fee-all-inst')

      // 12x usa a taxa específica de 12x
      const resolved12x = resolveApplicableCardFee([allInstallmentsFee, specific12xFee], {
        operatorId: 'op-1',
        brand: 'visa',
        modality: 'credit_installment',
        installments: 12,
        referenceDate: '2026-06-15',
      })
      expect(resolved12x?.fee.id).toBe('fee-12x')
    })
  })
})
