import { useState } from 'react'
import { X, Package, Plus, Minus, Check, ShoppingCart, Tag, ShieldCheck } from 'lucide-react'
import { formatCurrency } from '@shared/utils/monetary'
import { useMarketplaceCart } from '../context/MarketplaceCartContext'
import type { MarketplaceProduct } from '../types/marketplace'

interface ProductDetailModalProps {
  product: MarketplaceProduct | null
  onClose: () => void
  primaryColor?: string
  showStockQuantity?: boolean
}

export function ProductDetailModal({
  product,
  onClose,
  primaryColor = '#7c3aed',
  showStockQuantity = true,
}: ProductDetailModalProps) {
  const { addToCart, cart } = useMarketplaceCart()
  const [quantity, setQuantity] = useState(1)
  const [justAdded, setJustAdded] = useState(false)

  if (!product) return null

  const availableStock = Number(product.quantityOnHand || 0)
  const inCartItem = cart.find((i) => i.product.id === product.id)
  const inCartQty = inCartItem?.quantity ?? 0
  const remainingStock = Math.max(0, availableStock - inCartQty)
  const isOutOfStock = remainingStock <= 0

  const handleIncrement = () => {
    if (quantity < remainingStock) {
      setQuantity((q) => q + 1)
    }
  }

  const handleDecrement = () => {
    if (quantity > 1) {
      setQuantity((q) => q - 1)
    }
  }

  const handleAdd = () => {
    if (isOutOfStock) return

    const res = addToCart(product, quantity)
    if (res.success) {
      setJustAdded(true)
      setTimeout(() => {
        setJustAdded(false)
        onClose()
      }, 1000)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-product-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      {/* Modal Card */}
      <div className="relative w-full max-w-2xl overflow-hidden rounded-3xl bg-white shadow-2xl transition-all z-10">
        {/* Botão Fechar */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar detalhes"
          className="absolute top-4 right-4 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-gray-500 shadow-sm hover:bg-white hover:text-gray-900 focus:outline-none"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="grid grid-cols-1 md:grid-cols-2">
          {/* Imagem do Produto */}
          <div className="relative flex aspect-square md:aspect-auto items-center justify-center bg-gray-50 p-6">
            {product.imagePath ? (
              <img
                src={product.imagePath}
                alt={product.name}
                className="max-h-80 w-full object-contain"
              />
            ) : (
              <div className="flex flex-col items-center justify-center gap-3 text-gray-300">
                <Package className="h-20 w-20 stroke-[1.5]" />
                <span className="text-xs font-medium uppercase tracking-wider text-gray-400">
                  Foto indisponível
                </span>
              </div>
            )}

            {product.category && (
              <span className="absolute top-4 left-4 inline-flex items-center gap-1 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-gray-700 shadow-xs border border-gray-100">
                <Tag className="h-3 w-3 text-purple-600" />
                {product.category}
              </span>
            )}
          </div>

          {/* Detalhes do Produto */}
          <div className="flex flex-col justify-between p-6 sm:p-8">
            <div className="space-y-4">
              <div>
                {product.sku && (
                  <p className="text-[11px] font-mono font-medium uppercase text-gray-400">
                    Código: {product.sku}
                  </p>
                )}
                <h2 id="modal-product-title" className="text-xl sm:text-2xl font-bold text-gray-900 mt-0.5">
                  {product.name}
                </h2>
              </div>

              {/* Informações adicionais */}
              <div className="flex flex-wrap gap-2 text-xs text-gray-600">
                {product.brand && (
                  <span className="rounded-md bg-gray-100 px-2 py-1 font-medium">
                    Marca: {product.brand}
                  </span>
                )}
                {product.model && (
                  <span className="rounded-md bg-gray-100 px-2 py-1 font-medium">
                    Modelo: {product.model}
                  </span>
                )}
                <span className="rounded-md bg-gray-100 px-2 py-1 font-medium">
                  Unidade: {product.unit || 'UN'}
                </span>
              </div>

              {/* Descrição */}
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                  Descrição
                </h4>
                <p className="mt-1 text-sm text-gray-600 leading-relaxed whitespace-pre-line max-h-40 overflow-y-auto pr-1">
                  {product.description || 'Nenhuma descrição detalhada informada para este produto.'}
                </p>
              </div>

              {/* Estoque */}
              <div className="rounded-xl bg-gray-50 p-3 text-xs border border-gray-100 flex items-center justify-between">
                <span className="text-gray-500">Estoque disponível:</span>
                {remainingStock > 0 ? (
                  <span className="font-semibold text-emerald-700">
                    {showStockQuantity
                      ? `${remainingStock} ${product.unit || 'un.'} em estoque`
                      : 'Disponível em estoque'}
                  </span>
                ) : (
                  <span className="font-semibold text-rose-600">
                    Sem estoque no momento
                  </span>
                )}
              </div>
            </div>

            {/* Preço e Botão Adicionar */}
            <div className="mt-6 pt-5 border-t border-gray-100 space-y-4">
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-gray-500 font-medium">Preço de venda:</span>
                <span
                  className="text-2xl font-black tracking-tight"
                  style={{ color: primaryColor }}
                >
                  {formatCurrency(Number(product.unitPrice || 0))}
                </span>
              </div>

              <div className="flex items-center gap-3">
                {/* Seletor de quantidade */}
                <div className="flex items-center rounded-xl border border-gray-300 bg-white p-1">
                  <button
                    type="button"
                    onClick={handleDecrement}
                    disabled={quantity <= 1 || isOutOfStock}
                    aria-label="Diminuir quantidade"
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-600 transition hover:bg-gray-100 disabled:opacity-30"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-10 text-center text-sm font-bold text-gray-900">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={handleIncrement}
                    disabled={quantity >= remainingStock || isOutOfStock}
                    aria-label="Aumentar quantidade"
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-600 transition hover:bg-gray-100 disabled:opacity-30"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                {/* Botão Adicionar */}
                <button
                  type="button"
                  onClick={handleAdd}
                  disabled={isOutOfStock}
                  style={!justAdded && !isOutOfStock ? { backgroundColor: primaryColor } : undefined}
                  className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-3 px-4 text-sm font-bold shadow-md transition focus:outline-none ${
                    justAdded
                      ? 'bg-emerald-600 text-white'
                      : isOutOfStock
                        ? 'bg-gray-100 text-gray-400 cursor-not-allowed border border-gray-200 shadow-none'
                        : 'text-white hover:opacity-95'
                  }`}
                >
                  {justAdded ? (
                    <>
                      <Check className="h-5 w-5" />
                      <span>Item Adicionado!</span>
                    </>
                  ) : isOutOfStock ? (
                    <span>Indisponível</span>
                  ) : (
                    <>
                      <ShoppingCart className="h-5 w-5" />
                      <span>Adicionar ao Pedido</span>
                    </>
                  )}
                </button>
              </div>

              <div className="flex items-center justify-center gap-1.5 text-[11px] text-gray-400">
                <ShieldCheck className="h-3.5 w-3.5 text-purple-600" />
                <span>Geração direta de Ordem de Compra oficial no Direct Gest</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
