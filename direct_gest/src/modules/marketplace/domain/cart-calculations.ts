import type { MarketplaceCartItem, MarketplaceProduct } from '../types/marketplace'

export interface CartValidationResult {
  allowed: boolean
  adjustedQuantity: number
  message?: string
}

/**
 * Valida a adição de itens ao carrinho respeitando o estoque disponível (quantityOnHand)
 */
export function validateAddToCart(
  cart: MarketplaceCartItem[],
  product: MarketplaceProduct,
  quantity = 1,
): CartValidationResult {
  const available = Number(product.quantityOnHand || 0)

  if (available <= 0) {
    return {
      allowed: false,
      adjustedQuantity: 0,
      message: 'Produto sem estoque disponível.',
    }
  }

  const existingIndex = cart.findIndex((item) => item.product.id === product.id)
  const currentQty = existingIndex >= 0 ? cart[existingIndex].quantity : 0
  const desiredTotal = currentQty + quantity

  if (desiredTotal > available) {
    const remainingAllowed = Math.max(0, available - currentQty)
    if (remainingAllowed === 0) {
      return {
        allowed: false,
        adjustedQuantity: 0,
        message: `Você já atingiu a quantidade máxima disponível em estoque (${available} un.) para "${product.name}".`,
      }
    }

    return {
      allowed: true,
      adjustedQuantity: remainingAllowed,
      message: `Adicionamos apenas mais ${remainingAllowed} un. de "${product.name}" devido ao limite de estoque (${available} un.).`,
    }
  }

  return {
    allowed: true,
    adjustedQuantity: quantity,
  }
}

/**
 * Calcula totais do carrinho (subtotal e total)
 */
export function calculateCartTotals(cart: MarketplaceCartItem[]) {
  const itemCount = cart.reduce((acc, item) => acc + item.quantity, 0)
  const subtotal = cart.reduce(
    (acc, item) => acc + item.quantity * Number(item.product.unitPrice || 0),
    0,
  )
  return {
    itemCount,
    subtotal: Number(subtotal.toFixed(2)),
    total: Number(subtotal.toFixed(2)),
  }
}

/**
 * Valida se os itens da ordem de compra possuem estoque suficiente no momento da finalização
 */
export function validateOrderStock(
  items: Array<{ inventoryItemId: string; quantity: number }>,
  stockMap: Map<string, { quantityOnHand: number; name: string; availableInStore: boolean }>,
): { valid: boolean; error?: string } {
  for (const item of items) {
    const stockInfo = stockMap.get(item.inventoryItemId)
    if (!stockInfo) {
      return {
        valid: false,
        error: 'Um dos produtos selecionados não foi encontrado no catálogo.',
      }
    }

    if (!stockInfo.availableInStore) {
      return {
        valid: false,
        error: `O produto "${stockInfo.name}" não está mais disponível no Marketplace.`,
      }
    }

    if (stockInfo.quantityOnHand < item.quantity) {
      return {
        valid: false,
        error: `Estoque insuficiente para o produto "${stockInfo.name}". Quantidade disponível: ${stockInfo.quantityOnHand}, solicitada: ${item.quantity}.`,
      }
    }
  }

  return { valid: true }
}
