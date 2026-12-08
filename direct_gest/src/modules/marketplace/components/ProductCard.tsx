import { useState } from 'react'
import { Package, Plus, Minus, Check, ShoppingCart, Eye } from 'lucide-react'
import { formatCurrency } from '@shared/utils/monetary'
import { useMarketplaceCart } from '../context/MarketplaceCartContext'
import type { MarketplaceProduct } from '../types/marketplace'

interface ProductCardProps {
  product: MarketplaceProduct
  onViewDetails: (product: MarketplaceProduct) => void
  primaryColor?: string
  showStockQuantity?: boolean
}

export function ProductCard({
  product,
  onViewDetails,
  primaryColor = '#7c3aed',
  showStockQuantity = true,
}: ProductCardProps) {
  const { addToCart, cart } = useMarketplaceCart()
  const [quantity, setQuantity] = useState(1)
  const [justAdded, setJustAdded] = useState(false)

  const availableStock = Number(product.quantityOnHand || 0)
  const cartItem = cart.find((i) => i.product.id === product.id)
  const inCartQty = cartItem?.quantity ?? 0
  const remainingStock = Math.max(0, availableStock - inCartQty)
  const isOutOfStock = remainingStock <= 0

  const handleIncrement = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (quantity < remainingStock) {
      setQuantity((q) => q + 1)
    }
  }

  const handleDecrement = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (quantity > 1) {
      setQuantity((q) => q - 1)
    }
  }

  const handleAdd = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (isOutOfStock) return

    const res = addToCart(product, quantity)
    if (res.success) {
      setJustAdded(true)
      setTimeout(() => setJustAdded(false), 1500)
      setQuantity(1)
    }
  }

  return (
    <div
      role="article"
      aria-label={`Produto ${product.name}`}
      className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-gray-200/90 bg-white shadow-xs transition hover:border-purple-300 hover:shadow-md dark:border-gray-800 dark:bg-gray-900"
    >
      {/* Imagem do Produto */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => onViewDetails(product)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            onViewDetails(product)
          }
        }}
        className="relative aspect-4/3 w-full overflow-hidden bg-gray-50 flex items-center justify-center cursor-pointer select-none group-hover:opacity-95"
      >
        {product.imagePath ? (
          <img
            src={product.imagePath}
            alt={product.name}
            loading="lazy"
            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex flex-col items-center justify-center gap-2 text-gray-300">
            <Package className="h-12 w-12 stroke-[1.5]" />
            <span className="text-[11px] font-medium uppercase tracking-wider text-gray-400">
              Sem foto
            </span>
          </div>
        )}

        {/* Categoria Badge */}
        {product.category && (
          <span className="absolute top-2.5 left-2.5 rounded-full bg-white/90 backdrop-blur-xs px-2.5 py-0.5 text-[11px] font-semibold text-gray-700 shadow-xs border border-gray-100">
            {product.category}
          </span>
        )}

        {/* Botão Ver Detalhes Flutuante */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onViewDetails(product)
          }}
          aria-label={`Ver detalhes de ${product.name}`}
          className="absolute top-2.5 right-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-gray-600 shadow-xs transition hover:bg-white hover:text-purple-600 focus:outline-none"
        >
          <Eye className="h-4 w-4" />
        </button>
      </div>

      {/* Conteúdo do Card */}
      <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
        <div>
          {/* Título */}
          <h3
            onClick={() => onViewDetails(product)}
            className="text-base font-semibold text-gray-900 line-clamp-2 hover:text-purple-600 cursor-pointer transition"
            title={product.name}
          >
            {product.name}
          </h3>

          {/* Descrição Curta */}
          {product.description && (
            <p className="mt-1 text-xs text-gray-500 line-clamp-2">
              {product.description}
            </p>
          )}

          {/* Disponibilidade de estoque */}
          <div className="mt-3 flex items-center justify-between text-xs">
            <span className="text-gray-500">Disponibilidade:</span>
            {remainingStock > 0 ? (
              <span className="font-medium text-emerald-600">
                {showStockQuantity
                  ? `${remainingStock} ${product.unit || 'un.'} disponível(is)`
                  : 'Disponível em estoque'}
              </span>
            ) : (
              <span className="font-semibold text-rose-500">
                Esgotado no carrinho
              </span>
            )}
          </div>
        </div>

        {/* Preço e Botão Adicionar */}
        <div className="mt-4 pt-3 border-t border-gray-100 flex flex-col gap-3">
          <div className="flex items-baseline justify-between">
            <span className="text-xs text-gray-500">Preço unitário:</span>
            <div className="text-right">
              <span
                className="text-lg font-extrabold tracking-tight"
                style={{ color: primaryColor }}
              >
                {formatCurrency(Number(product.unitPrice || 0))}
              </span>
              <span className="text-[11px] text-gray-400 ml-1">/{product.unit || 'un'}</span>
            </div>
          </div>

          {/* Seletor de Quantidade + Botão Adicionar */}
          <div className="flex items-center gap-2">
            <div className="flex items-center rounded-xl border border-gray-200 bg-gray-50/80 p-0.5">
              <button
                type="button"
                onClick={handleDecrement}
                disabled={quantity <= 1 || isOutOfStock}
                aria-label="Diminuir quantidade"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-600 transition hover:bg-white hover:text-gray-900 disabled:opacity-30 disabled:hover:bg-transparent"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="w-8 text-center text-xs font-bold text-gray-800">
                {quantity}
              </span>
              <button
                type="button"
                onClick={handleIncrement}
                disabled={quantity >= remainingStock || isOutOfStock}
                aria-label="Aumentar quantidade"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-600 transition hover:bg-white hover:text-gray-900 disabled:opacity-30 disabled:hover:bg-transparent"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleAdd}
              disabled={isOutOfStock}
              style={!justAdded && !isOutOfStock ? { backgroundColor: primaryColor } : undefined}
              className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-2 px-3 text-xs sm:text-sm font-semibold transition shadow-xs focus:outline-none active:scale-98 ${
                justAdded
                  ? 'bg-emerald-600 text-white'
                  : isOutOfStock
                    ? 'bg-gray-100 text-gray-400 cursor-not-allowed border border-gray-200'
                    : 'text-white hover:opacity-90'
              }`}
            >
              {justAdded ? (
                <>
                  <Check className="h-4 w-4" />
                  <span>Adicionado!</span>
                </>
              ) : isOutOfStock ? (
                <span>Sem estoque</span>
              ) : (
                <>
                  <ShoppingCart className="h-4 w-4" />
                  <span>Adicionar</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
