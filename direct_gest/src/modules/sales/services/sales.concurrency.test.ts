import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockRpc, mockFrom } = vi.hoisted(() => ({
  mockRpc: vi.fn(),
  mockFrom: vi.fn(),
}))

vi.mock('@app/config/supabase', () => ({
  supabase: {
    rpc: mockRpc,
    from: mockFrom,
  },
}))

vi.mock('@modules/cash/services/cash-session.service', () => ({
  cashSessionService: {
    findBestOpenSession: vi.fn().mockResolvedValue({ id: 'session-1' }),
    getOpenCashManagementSession: vi.fn().mockResolvedValue({ success: true, data: { id: 'session-1' } }),
    getSelectedRegisterName: vi.fn().mockReturnValue('Caixa 01'),
  },
}))

import { salesService } from './sales.service'
import { inventoryService } from '@modules/inventory/services/inventory.service'

describe('sales & inventory concurrency protection', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  function setupValidInventoryCheck() {
    const chain: any = {
      select: () => chain,
      eq: () => chain,
      in: () =>
        Promise.resolve({
          data: [{ id: 'item-1', name: 'Produto A', can_sell: true, attributes: {} }],
          error: null,
        }),
      limit: () => chain,
      maybeSingle: () => Promise.resolve({ data: { id: 'cust-1' }, error: null }),
      insert: () => ({ then: (cb: any) => cb() }),
    }
    mockFrom.mockReturnValue(chain)
  }

  it('prevents concurrent double-click sale creation and forwards idempotencyKey to create_sale_atomic', async () => {
    setupValidInventoryCheck()

    let resolveRpc!: (value: unknown) => void
    mockRpc.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveRpc = resolve
      }),
    )

    const saleParams = {
      customerId: 'cust-1',
      items: [
        {
          inventoryItemId: 'item-1',
          itemType: 'product' as const,
          description: 'Produto A',
          unit: 'UN',
          quantity: '1',
          unitPrice: '50.00',
        },
      ],
      paymentMethod: 'money' as const,
      sessionId: 'session-1',
    }

    const p1 = salesService.createSale('org-1', saleParams)
    const p2 = salesService.createSale('org-1', saleParams)

    const r2 = await p2
    expect(r2.success).toBe(false)
    if (!r2.success) {
      expect(r2.error).toContain('já está sendo processada')
    }

    resolveRpc({
      data: {
        success: true,
        idempotent_replay: false,
        data: { saleId: 'sale-123', saleNumber: 'VND-2026-00001' },
      },
      error: null,
    })

    const r1 = await p1
    expect(r1.success).toBe(true)
    expect(mockRpc).toHaveBeenCalledTimes(1)
    expect(mockRpc.mock.calls[0][0]).toBe('create_sale_atomic')
    expect(mockRpc.mock.calls[0][1].p_idempotency_key).toBeTruthy()
  })

  it('returns clear user-friendly error when concurrent sale depletes last stock item', async () => {
    setupValidInventoryCheck()
    mockRpc.mockResolvedValueOnce({
      data: null,
      error: { code: 'P0001', message: 'INSUFFICIENT_STOCK: Produto A' },
    })

    const res = await salesService.createSale('org-1', {
      customerId: 'cust-1',
      items: [
        {
          inventoryItemId: 'item-1',
          itemType: 'product',
          description: 'Produto A',
          unit: 'UN',
          quantity: '1',
          unitPrice: '50.00',
        },
      ],
      paymentMethod: 'pix',
      sessionId: 'session-1',
    })

    expect(res.success).toBe(false)
    if (!res.success) {
      expect(res.error).toContain('estoque foi atualizado')
    }
  })

  it('detects stale tab edit via expectedVersion optimistic locking on inventoryService.update', async () => {
    const updateChain: any = {
      eq: () => updateChain,
      select: () => updateChain,
      returns: () => updateChain,
      maybeSingle: () => Promise.resolve({ data: null, error: null }),
    }
    mockFrom.mockReturnValue({
      select: () => ({
        eq: () => ({
          eq: () => ({
            neq: () => ({
              limit: () => Promise.resolve({ data: [], error: null }),
            }),
          }),
        }),
      }),
      update: () => updateChain,
    })

    const res = await inventoryService.update('org-1', 'item-1', {
      supplierId: '',
      supplierIds: [],
      name: 'Produto A',
      unit: 'UN',
      quantityOnHand: '10',
      minimumQuantity: '1',
      unitPrice: '25.00',
      sku: 'SKU-1',
      barcode: '',
      description: '',
      category: '',
      subcategory: '',
      brand: '',
      manufacturer: '',
      model: '',
      manufacturerReference: '',
      attributes: {},
      purchasePrice: '10.00',
      extraPurchaseCost: '0',
      supplierProductCode: '',
      leadTimeDays: '',
      promotionalPrice: '',
      targetMarginPercent: '',
      minimumSalePrice: '',
      maximumQuantity: '0',
      idealRestockQuantity: '0',
      location: '',
      warehouse: '',
      allowNegativeStock: false,
      trackExpiry: false,
      trackLot: false,
      trackSerialNumber: false,
      fiscalNcm: '',
      fiscalCest: '',
      fiscalOrigin: '',
      commercialUnit: '',
      fiscalProductCode: '',
      gtin: '',
      isActive: true,
      canSell: true,
      canPurchase: true,
      notes: '',
      purchaseUnit: '',
      purchaseUnitFactor: '1',
      imagePath: '',
      expectedVersion: 3,
    })

    expect(res.success).toBe(false)
    if (!res.success) {
      expect(res.error).toContain('alterado em outra aba')
    }
  })
})
