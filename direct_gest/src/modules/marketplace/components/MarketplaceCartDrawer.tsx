import { X, Trash2, Plus, Minus, ShoppingBag, ArrowRight, AlertCircle, Package, ShieldCheck } from 'lucide-react'
import { formatCurrency } from '@shared/utils/monetary'
import { useMarketplaceCart } from '../context/MarketplaceCartContext'

interface MarketplaceCartDrawerProps {
  isOpen: boolean
  onClose: () => void
  onProceedToCheckout: () => void
  primaryColor?: string
}

export function MarketplaceCartDrawer({
  isOpen,
  onClose,
  onProceedToCheckout,
  primaryColor = '#7c3aed',
}: MarketplaceCartDrawerProps) {
  const {
    cart,
    removeFromCart,
    updateQuantity,
    itemCount,
    subtotal,
    discountTotal,
    total,
    stockWarning,
    clearCart,
  } = useMarketplaceCart()

  if (!isOpen) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cart-drawer-title"
      className="fixed inset-0 z-50 overflow-hidden"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      <div className="fixed inset-y-0 right-0 flex max-w-full pl-10">
        <div className="w-screen max-w-md bg-white shadow-2xl flex flex-col">
          {/* Header do Carrinho */}
          <div className="flex items-center justify-between border-b border-gray-200 px-6 py-5">
            <div className="flex items-center gap-2.5">
              <div
                className="flex h-10 w-10 items-center justify-center rounded-xl"
                style={{
                  backgroundColor: `${primaryColor}18`,
                  color: primaryColor,
                }}
              >
                <ShoppingBag className="h-5 w-5" />
              </div>
              <div>
                <h2 id="cart-drawer-title" className="text-lg font-bold text-gray-900">
                  Carrinho de Compras
                </h2>
                <p className="text-xs text-gray-500">
                  {itemCount} {itemCount === 1 ? 'item selecionado' : 'itens selecionados'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar carrinho"
              className="flex h-9 w-9 items-center justify-center rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-700 focus:outline-none"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Aviso de estoque, se houver */}
          {stockWarning && (
            <div className="mx-6 mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
              <span>{stockWarning}</span>
            </div>
          )}

          {/* Lista de Itens */}
          <div className="flex-1 overflow-y-auto px-6 py-4">
            {cart.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-4 text-center text-gray-400">
                <div className="flex h-20 w-20 items-center justify-center rounded-full bg-gray-50 text-gray-300">
                  <ShoppingBag className="h-10 w-10" />
                </div>
                <div>
                  <p className="text-base font-semibold text-gray-700">Seu carrinho está vazio</p>
                  <p className="mt-1 text-xs text-gray-400 max-w-xs">
                    Explore os produtos disponíveis em nosso catálogo e adicione os itens desejados.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="mt-2 rounded-xl bg-purple-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-purple-700 transition"
                >
                  Ver Catálogo de Produtos
                </button>
              </div>
            ) : (
              <ul className="divide-y divide-gray-100">
                {cart.map(({ product, quantity }) => {
                  const available = Number(product.quantityOnHand || 0)
                  const unitPriceNum = Number(product.unitPrice || 0)
                  const origPriceNum = Number(product.originalPrice || product.unitPrice || 0)
                  const hasDiscount = origPriceNum > unitPriceNum
                  const itemSubtotal = quantity * unitPriceNum

                  return (
                    <li key={product.id} className="flex gap-4 py-4">
                      {/* Thumbnail */}
                      <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-gray-100 bg-gray-50 flex items-center justify-center">
                        {product.imagePath ? (
                          <img
                            src={product.imagePath}
                            alt={product.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Package className="h-8 w-8 text-gray-300 stroke-[1.5]" />
                        )}
                      </div>

                      {/* Dados do Item */}
                      <div className="flex flex-1 flex-col justify-between">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="text-sm font-semibold text-gray-900 line-clamp-1">
                              {product.name}
                            </h3>
                            <button
                              type="button"
                              onClick={() => removeFromCart(product.id)}
                              aria-label={`Remover ${product.name} do carrinho`}
                              className="text-gray-400 hover:text-rose-500 transition"
                              title="Remover produto"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                          <div className="flex items-center gap-2 mt-0.5">
                            <p className="text-xs font-semibold text-gray-700">
                              {formatCurrency(unitPriceNum)} /{product.unit || 'un'}
                            </p>
                            {hasDiscount && (
                              <span className="text-[11px] text-gray-400 line-through">
                                {formatCurrency(origPriceNum)}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Controles de Quantidade & Subtotal do item */}
                        <div className="flex items-center justify-between mt-2">
                          <div className="flex items-center rounded-lg border border-gray-200 bg-gray-50/60 p-0.5">
                            <button
                              type="button"
                              onClick={() => updateQuantity(product.id, quantity - 1)}
                              aria-label="Diminuir quantidade"
                              className="flex h-7 w-7 items-center justify-center rounded-md text-gray-600 transition hover:bg-white"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="w-8 text-center text-xs font-bold text-gray-900">
                              {quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateQuantity(product.id, quantity + 1)}
                              disabled={quantity >= available}
                              aria-label="Aumentar quantidade"
                              className="flex h-7 w-7 items-center justify-center rounded-md text-gray-600 transition hover:bg-white disabled:opacity-30"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>

                          <div className="text-right">
                            <span className="text-sm font-bold text-gray-900">
                              {formatCurrency(itemSubtotal)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>

          {/* Footer com Subtotais, Descontos e Botão de Ir para o Checkout */}
          {cart.length > 0 && (
            <div className="border-t border-gray-200 bg-gray-50/80 px-6 py-5 space-y-4">
              <div className="space-y-1.5 text-sm">
                <div className="flex justify-between text-gray-500">
                  <span>Subtotal dos produtos</span>
                  <span>{formatCurrency(subtotal)}</span>
                </div>
                {discountTotal > 0 && (
                  <div className="flex justify-between text-emerald-600 font-medium text-xs">
                    <span>Descontos aplicados</span>
                    <span>- {formatCurrency(discountTotal)}</span>
                  </div>
                )}
                <div className="flex justify-between text-gray-900 font-bold text-base pt-1 border-t border-gray-200">
                  <span>Total da Compra</span>
                  <span
                    className="text-lg font-black"
                    style={{ color: primaryColor }}
                  >
                    {formatCurrency(total)}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200/80 p-2.5 text-[11px] text-emerald-900 leading-tight">
                <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>
                  Checkout seguro com pagamento online via <strong>Pix</strong> ou <strong>Boleto bancário</strong> integrado ao Mercado Pago.
                </span>
              </div>

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={onProceedToCheckout}
                  style={{ backgroundColor: primaryColor }}
                  className="flex w-full items-center justify-center gap-2 rounded-xl py-3.5 px-4 text-sm font-bold text-white shadow-md hover:opacity-95 active:scale-98 transition focus:outline-none cursor-pointer"
                >
                  <span>Finalizar Compra no Checkout</span>
                  <ArrowRight className="h-4 w-4" />
                </button>

                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={clearCart}
                    className="text-xs text-gray-400 hover:text-rose-500 transition cursor-pointer"
                  >
                    Esvaziar carrinho
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="text-xs font-medium text-gray-600 hover:text-gray-900 transition cursor-pointer"
                  >
                    Continuar comprando
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
