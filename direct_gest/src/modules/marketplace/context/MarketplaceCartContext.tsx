import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { MarketplaceProduct, MarketplaceCartItem, MarketplaceCustomer } from '../types/marketplace'

interface MarketplaceCartContextType {
  cart: MarketplaceCartItem[]
  addToCart: (product: MarketplaceProduct, quantity?: number) => { success: boolean; message?: string }
  removeFromCart: (productId: string) => void
  updateQuantity: (productId: string, quantity: number) => { success: boolean; message?: string }
  syncCartWithCatalog: (products: MarketplaceProduct[]) => void
  clearCart: () => void
  itemCount: number
  subtotal: number
  discountTotal: number
  total: number
  stockWarning: string | null
  setStockWarning: (warning: string | null) => void
  authenticatedCustomer: MarketplaceCustomer | null
  setAuthenticatedCustomer: (customer: MarketplaceCustomer | null) => void
  logoutCustomer: () => void
}

const MarketplaceCartContext = createContext<MarketplaceCartContextType | undefined>(undefined)

const CART_STORAGE_PREFIX = 'orcafacil_mkp_cart_'
const CUSTOMER_STORAGE_PREFIX = 'orcafacil_mkp_customer_'

export function MarketplaceCartProvider({
  orgId,
  children,
}: {
  orgId: string | null
  children: ReactNode
}) {
  const storageKey = orgId ? `${CART_STORAGE_PREFIX}${orgId}` : `${CART_STORAGE_PREFIX}default`
  const customerStorageKey = orgId ? `${CUSTOMER_STORAGE_PREFIX}${orgId}` : `${CUSTOMER_STORAGE_PREFIX}default`

  const [cart, setCart] = useState<MarketplaceCartItem[]>(() => {
    try {
      const stored = localStorage.getItem(storageKey)
      return stored ? JSON.parse(stored) : []
    } catch {
      return []
    }
  })

  const [authenticatedCustomer, setAuthenticatedCustomerState] = useState<MarketplaceCustomer | null>(() => {
    try {
      const stored = localStorage.getItem(customerStorageKey)
      return stored ? JSON.parse(stored) : null
    } catch {
      return null
    }
  })

  const [stockWarning, setStockWarning] = useState<string | null>(null)

  // Recarrega carrinho e sessão do cliente quando o orgId é resolvido
  useEffect(() => {
    try {
      const storedCart = localStorage.getItem(storageKey)
      if (storedCart) {
        setCart(JSON.parse(storedCart))
      } else if (orgId) {
        // Fallback se o cliente adicionou antes do orgId terminar de carregar
        const defaultCart = localStorage.getItem(`${CART_STORAGE_PREFIX}default`)
        if (defaultCart) {
          const parsed = JSON.parse(defaultCart)
          if (Array.isArray(parsed) && parsed.length > 0) {
            setCart(parsed)
          }
        }
      }
    } catch {
      // Ignore
    }

    try {
      const storedCustomer = localStorage.getItem(customerStorageKey)
      if (storedCustomer) {
        setAuthenticatedCustomerState(JSON.parse(storedCustomer))
      }
    } catch {
      // Ignore
    }
  }, [storageKey, customerStorageKey, orgId])

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(cart))
    } catch {
      // Ignore storage errors
    }
  }, [cart, storageKey])

  const setAuthenticatedCustomer = (customer: MarketplaceCustomer | null) => {
    if (!customer) {
      setAuthenticatedCustomerState(null)
      try {
        localStorage.removeItem(customerStorageKey)
      } catch {
        // Ignore
      }
      return
    }

    // Nunca armazena senha em localStorage
    const safeCustomer: MarketplaceCustomer = {
      id: customer.id,
      name: customer.name,
      personType: customer.personType,
      document: customer.document,
      phone: customer.phone,
      email: customer.email,
      address: customer.address,
      postalCode: customer.postalCode,
      addressNumber: customer.addressNumber,
      street: customer.street,
      neighborhood: customer.neighborhood,
      city: customer.city,
      state: customer.state,
      complement: customer.complement,
      notes: customer.notes,
      hasPassword: customer.hasPassword,
    }
    setAuthenticatedCustomerState(safeCustomer)
    try {
      localStorage.setItem(customerStorageKey, JSON.stringify(safeCustomer))
    } catch {
      // Ignore
    }
  }

  const logoutCustomer = () => {
    setAuthenticatedCustomer(null)
  }

  const addToCart = (
    product: MarketplaceProduct,
    quantity = 1,
  ): { success: boolean; message?: string } => {
    const available = Number(product.quantityOnHand)
    if (available <= 0) {
      setStockWarning(`O produto "${product.name}" está sem estoque no momento.`)
      return { success: false, message: 'Produto sem estoque disponível.' }
    }

    const existingIndex = cart.findIndex((item) => item.product.id === product.id)
    const currentQty = existingIndex >= 0 ? cart[existingIndex].quantity : 0
    const desiredTotal = currentQty + quantity

    if (desiredTotal > available) {
      const remainingAllowed = Math.max(0, available - currentQty)
      if (remainingAllowed === 0) {
        const msg = `Você já atingiu a quantidade máxima disponível em estoque (${available} un.) para "${product.name}".`
        setStockWarning(msg)
        return { success: false, message: msg }
      }
      setStockWarning(
        `Adicionamos apenas mais ${remainingAllowed} un. de "${product.name}" devido ao limite de estoque (${available} un.).`,
      )
      setCart((prev) =>
        prev.map((item, idx) =>
          idx === existingIndex ? { product, quantity: available } : item,
        ),
      )
      return { success: true, message: `Quantidade ajustada para o estoque máximo (${available} un.).` }
    }

    setStockWarning(null)
    setCart((prev) => {
      if (existingIndex >= 0) {
        return prev.map((item, idx) =>
          idx === existingIndex ? { product, quantity: desiredTotal } : item,
        )
      }
      return [...prev, { product, quantity }]
    })

    return { success: true }
  }

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId))
  }

  const updateQuantity = (
    productId: string,
    quantity: number,
  ): { success: boolean; message?: string } => {
    if (quantity <= 0) {
      removeFromCart(productId)
      return { success: true }
    }

    const existing = cart.find((item) => item.product.id === productId)
    if (!existing) return { success: false, message: 'Item não encontrado no carrinho.' }

    const available = Number(existing.product.quantityOnHand)
    if (quantity > available) {
      setCart((prev) =>
        prev.map((item) =>
          item.product.id === productId ? { ...item, quantity: available } : item,
        ),
      )
      const msg = `A quantidade solicitada de "${existing.product.name}" excede o estoque disponível (${available} un.). Ajustado para o limite.`
      setStockWarning(msg)
      return { success: false, message: msg }
    }

    setStockWarning(null)
    setCart((prev) =>
      prev.map((item) =>
        item.product.id === productId ? { ...item, quantity } : item,
      ),
    )
    return { success: true }
  }

  const syncCartWithCatalog = (products: MarketplaceProduct[]) => {
    if (!products || products.length === 0) return
    const map = new Map(products.map((p) => [p.id, p]))
    setCart((prev) =>
      prev
        .map((item) => {
          const fresh = map.get(item.product.id)
          if (!fresh) return item
          const maxAvail = Number(fresh.quantityOnHand)
          if (maxAvail <= 0) return null
          return {
            product: fresh,
            quantity: Math.min(item.quantity, maxAvail),
          }
        })
        .filter((x): x is MarketplaceCartItem => x !== null),
    )
  }

  const clearCart = () => {
    setCart([])
    setStockWarning(null)
    try {
      localStorage.removeItem(storageKey)
    } catch {
      // Ignore
    }
  }

  const itemCount = cart.reduce((acc, item) => acc + item.quantity, 0)

  const subtotal = cart.reduce((acc, item) => {
    const basePrice = Number(item.product.originalPrice || item.product.unitPrice || 0)
    return acc + item.quantity * basePrice
  }, 0)

  const total = cart.reduce(
    (acc, item) => acc + item.quantity * Number(item.product.unitPrice || 0),
    0,
  )

  const discountTotal = Math.max(0, Number((subtotal - total).toFixed(2)))

  return (
    <MarketplaceCartContext.Provider
      value={{
        cart,
        addToCart,
        removeFromCart,
        updateQuantity,
        syncCartWithCatalog,
        clearCart,
        itemCount,
        subtotal,
        discountTotal,
        total,
        stockWarning,
        setStockWarning,
        authenticatedCustomer,
        setAuthenticatedCustomer,
        logoutCustomer,
      }}
    >
      {children}
    </MarketplaceCartContext.Provider>
  )
}

export function useMarketplaceCart() {
  const context = useContext(MarketplaceCartContext)
  if (!context) {
    throw new Error('useMarketplaceCart deve ser usado dentro de um MarketplaceCartProvider')
  }
  return context
}
