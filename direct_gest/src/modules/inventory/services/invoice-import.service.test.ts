import { describe, expect, it } from 'vitest'
import type { InventoryItem } from '@shared/types/common'
import { findInvoiceItemMatch } from './invoice-import.service'

function makeItem(overrides: Partial<InventoryItem>): InventoryItem {
  return {
    id: 'item-1',
    organizationId: 'org-1',
    supplierId: null,
    supplierName: null,
    name: 'Produto Teste',
    unit: 'UN',
    quantityOnHand: '10',
    minimumQuantity: '1',
    unitPrice: '50.00',
    sku: '100',
    barcode: null,
    description: null,
    category: null,
    subcategory: null,
    brand: null,
    manufacturer: null,
    model: null,
    manufacturerReference: null,
    attributes: {},
    purchasePrice: '30.00',
    lastPurchasePrice: '30.00',
    averageCost: '30.00',
    extraPurchaseCost: '0.00',
    supplierProductCode: null,
    leadTimeDays: null,
    lastPurchaseAt: null,
    promotionalPrice: null,
    targetMarginPercent: null,
    minimumSalePrice: null,
    maximumQuantity: '0',
    idealRestockQuantity: '0',
    location: null,
    warehouse: null,
    allowNegativeStock: false,
    trackExpiry: false,
    trackLot: false,
    trackSerialNumber: false,
    fiscalNcm: null,
    fiscalCest: null,
    fiscalOrigin: null,
    commercialUnit: null,
    fiscalProductCode: null,
    gtin: null,
    isActive: true,
    canSell: true,
    canPurchase: true,
    notes: null,
    parentItemId: null,
    purchaseUnit: null,
    purchaseUnitFactor: '1',
    imagePath: null,
    availableInStore: false,
    suppliers: [],
    createdAt: '',
    updatedAt: '',
    ...overrides,
  }
}

describe('findInvoiceItemMatch', () => {
  it('matches by EAN/GTIN first', () => {
    const existing = [
      makeItem({ id: 'inv-ean', name: 'Cabo HDMI', gtin: '7891234567895' }),
    ]
    const result = findInvoiceItemMatch(
      { name: 'Cabo HDMI 2m', barcode: '7891234567895', invoiceProductCode: 'FORN-99', code: '1' },
      existing,
    )
    expect(result.confidence).toBe('ean')
    expect(result.item?.id).toBe('inv-ean')
    expect(result.isAmbiguous).toBe(false)
  })

  it('matches by supplier-specific product code when supplierId is known', () => {
    const existing = [
      makeItem({
        id: 'inv-sup-a',
        name: 'Parafuso A',
        suppliers: [
          {
            id: 'rel-1',
            supplierId: 'sup-a',
            supplierName: 'Fornecedor A',
            supplierProductCode: '1234',
            purchasePrice: '10.00',
            leadTimeDays: null,
            notes: null,
          },
        ],
      }),
      makeItem({
        id: 'inv-sup-b',
        name: 'Parafuso B',
        suppliers: [
          {
            id: 'rel-2',
            supplierId: 'sup-b',
            supplierName: 'Fornecedor B',
            supplierProductCode: '1234',
            purchasePrice: '12.00',
            leadTimeDays: null,
            notes: null,
          },
        ],
      }),
    ]

    const result = findInvoiceItemMatch(
      { name: 'Parafuso', invoiceProductCode: '1234', code: '1' },
      existing,
      { supplierId: 'sup-a' },
    )
    expect(result.confidence).toBe('supplier_code')
    expect(result.item?.id).toBe('inv-sup-a')
    expect(result.isAmbiguous).toBe(false)
  })

  it('flags name-only matches as ambiguous so they are not linked blindly', () => {
    const existing = [
      makeItem({ id: 'inv-1', name: 'Lampada LED 9W' }),
      makeItem({ id: 'inv-2', name: 'Lâmpada LED 9W' }),
    ]
    const result = findInvoiceItemMatch(
      { name: 'LAMPADA LED 9W', code: '1' },
      existing,
    )
    expect(result.confidence).toBe('name_suggestion')
    expect(result.isAmbiguous).toBe(true)
    expect(result.candidates).toHaveLength(2)
  })

  it('returns none when product is not registered', () => {
    const existing = [makeItem({ id: 'inv-1', name: 'Outro Produto', sku: '999' })]
    const result = findInvoiceItemMatch(
      { name: 'Produto Novo', invoiceProductCode: 'NEW-1', barcode: '7890000000001', code: '1' },
      existing,
    )
    expect(result.confidence).toBe('none')
    expect(result.item).toBeUndefined()
  })
})
