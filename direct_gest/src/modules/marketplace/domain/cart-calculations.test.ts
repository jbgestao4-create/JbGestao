import { describe, expect, it } from 'vitest'
import {
  validateAddToCart,
  calculateCartTotals,
  validateOrderStock,
} from './cart-calculations'
import type { MarketplaceProduct, MarketplaceCartItem } from '../types/marketplace'

describe('Marketplace domain: cart-calculations', () => {
  const fakeProduct1: MarketplaceProduct = {
    id: 'prod-001',
    name: 'Teclado Mecânico RGB',
    description: 'Switch azul',
    category: 'Periféricos',
    unit: 'UN',
    unitPrice: '250.00',
    quantityOnHand: '5',
    imagePath: null,
    sku: 'TEC-001',
  }

  const fakeProductZeroStock: MarketplaceProduct = {
    id: 'prod-002',
    name: 'Mouse Sem Fio',
    description: 'Mouse óptico',
    category: 'Periféricos',
    unit: 'UN',
    unitPrice: '120.00',
    quantityOnHand: '0',
    imagePath: null,
    sku: 'MOU-002',
  }

  it('Cenário 3 e 4: Produto com estoque zerado é bloqueado ao adicionar ao carrinho', () => {
    const result = validateAddToCart([], fakeProductZeroStock, 1)

    expect(result.allowed).toBe(false)
    expect(result.adjustedQuantity).toBe(0)
    expect(result.message).toBe('Produto sem estoque disponível.')
  })

  it('Cenário 8: Não permite solicitar quantidade superior ao estoque disponível', () => {
    // Tenta adicionar 10 unidades quando só há 5
    const result = validateAddToCart([], fakeProduct1, 10)

    expect(result.allowed).toBe(true)
    expect(result.adjustedQuantity).toBe(5)
    expect(result.message).toContain('limite de estoque (5 un.)')

    // Tenta adicionar mais quando o carrinho já possui o limite (5 un.)
    const existingCart: MarketplaceCartItem[] = [{ product: fakeProduct1, quantity: 5 }]
    const secondResult = validateAddToCart(existingCart, fakeProduct1, 1)

    expect(secondResult.allowed).toBe(false)
    expect(secondResult.adjustedQuantity).toBe(0)
    expect(secondResult.message).toContain('quantidade máxima disponível')
  })

  it('Cenário 7: Calcula subtotal e valor total da ordem corretamente', () => {
    const cart: MarketplaceCartItem[] = [
      { product: fakeProduct1, quantity: 2 },
      {
        product: {
          id: 'prod-003',
          name: 'Fone Headset',
          description: null,
          category: 'Áudio',
          unit: 'UN',
          unitPrice: '150.50',
          quantityOnHand: '10',
          imagePath: null,
          sku: 'FON-003',
        },
        quantity: 1,
      },
    ]

    const totals = calculateCartTotals(cart)

    expect(totals.itemCount).toBe(3)
    // 2 * 250.00 + 1 * 150.50 = 650.50
    expect(totals.subtotal).toBe(650.5)
    expect(totals.total).toBe(650.5)
  })

  it('Cenário 9: Identifica alterações de estoque ou indisponibilidade no momento da confirmação', () => {
    const items = [{ inventoryItemId: 'prod-001', quantity: 4 }]

    // Simula que o estoque baixou para 2 antes da confirmação
    const stockMapInsuficiente = new Map([
      ['prod-001', { quantityOnHand: 2, name: 'Teclado Mecânico RGB', availableInStore: true }],
    ])

    const resultInsuficiente = validateOrderStock(items, stockMapInsuficiente)
    expect(resultInsuficiente.valid).toBe(false)
    expect(resultInsuficiente.error).toContain('Estoque insuficiente para o produto "Teclado Mecânico RGB"')

    // Simula que o produto foi desmarcado da loja
    const stockMapDesmarcado = new Map([
      ['prod-001', { quantityOnHand: 10, name: 'Teclado Mecânico RGB', availableInStore: false }],
    ])

    const resultDesmarcado = validateOrderStock(items, stockMapDesmarcado)
    expect(resultDesmarcado.valid).toBe(false)
    expect(resultDesmarcado.error).toContain('não está mais disponível no Marketplace')
  })
})
