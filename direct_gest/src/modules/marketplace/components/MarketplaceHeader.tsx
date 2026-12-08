import { Link } from 'react-router-dom'
import { ShoppingBag, Search, Store, User, PackageCheck, LogOut } from 'lucide-react'
import { useMarketplaceCart } from '../context/MarketplaceCartContext'
import { formatCurrency } from '@shared/utils/monetary'
import type { StoreInfo } from '../types/marketplace'

interface MarketplaceHeaderProps {
  storeInfo: StoreInfo | null
  searchTerm?: string
  onSearchChange?: (value: string) => void
  onOpenCart?: () => void
  onOpenAuthModal?: () => void
  hideSearch?: boolean
}

export function MarketplaceHeader({
  storeInfo,
  searchTerm = '',
  onSearchChange,
  onOpenCart,
  onOpenAuthModal,
  hideSearch = false,
}: MarketplaceHeaderProps) {
  const { itemCount, total, authenticatedCustomer, logoutCustomer } = useMarketplaceCart()

  const storeHomePath = storeInfo?.slug
    ? `/${storeInfo.slug}`
    : `/marketplace${storeInfo?.id ? `?org=${storeInfo.id}` : ''}`
  const storeQuery = storeInfo?.id ? `?org=${storeInfo.id}` : ''
  const custom = storeInfo?.customization
  const primaryColor = custom?.primaryColor || '#7c3aed'
  const displayLogo = custom?.logoUrl || storeInfo?.logoUrl || null
  const displayName = custom?.storeDisplayName || storeInfo?.name || 'Loja Virtual'
  const displayBadge = custom?.badgeText || 'Loja Oficial'
  const displayTagline = custom?.storeTagline || 'Catálogo online integrado • Compra segura'

  return (
    <header className="sticky top-0 z-30 border-b border-gray-200 bg-white/95 backdrop-blur-md shadow-xs">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 sm:h-20 items-center justify-between gap-3 sm:gap-4">
          {/* Logo / Nome da Loja */}
          <Link to={storeHomePath} className="flex items-center gap-3 min-w-0 group">
            {displayLogo ? (
              <div className="flex h-10 w-10 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-2xl border border-gray-200 bg-white p-1 shadow-xs overflow-hidden group-hover:scale-105 transition">
                <img
                  src={displayLogo}
                  alt={displayName}
                  className="h-full w-full object-contain"
                />
              </div>
            ) : (
              <div
                className="flex h-10 w-10 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-2xl text-white shadow-md group-hover:scale-105 transition"
                style={{ backgroundColor: primaryColor }}
              >
                <Store className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-base sm:text-xl font-bold tracking-tight text-gray-900">
                  {displayName}
                </h1>
                <span
                  className="hidden sm:inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold"
                  style={{
                    backgroundColor: `${primaryColor}15`,
                    color: primaryColor,
                  }}
                >
                  {displayBadge}
                </span>
              </div>
              <p className="hidden xs:block truncate text-xs text-gray-500">
                {displayTagline}
              </p>
            </div>
          </Link>

          {/* Barra de Pesquisa */}
          {!hideSearch && onSearchChange && (
            <div className="flex flex-1 max-w-md mx-2 sm:mx-4">
              <div className="relative w-full">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
                  <Search className="h-4 w-4 text-gray-400" aria-hidden="true" />
                </div>
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder={`Buscar produtos em ${displayName}...`}
                  aria-label="Buscar produtos no Marketplace"
                  className="w-full rounded-xl border border-gray-300 bg-gray-50/50 py-2 pl-9 pr-4 text-sm text-gray-900 placeholder-gray-400 transition focus:border-purple-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-purple-500/20"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => onSearchChange('')}
                    className="absolute inset-y-0 right-0 flex items-center pr-3 text-xs text-gray-400 hover:text-gray-600"
                    aria-label="Limpar busca"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Ações do Cliente: Minha Conta, Meus Pedidos e Carrinho */}
          <div className="flex items-center gap-2 sm:gap-2.5">
            {authenticatedCustomer ? (
              <div className="flex items-center gap-1.5">
                <Link
                  to={`/marketplace/orders${storeQuery}`}
                  className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition hover:opacity-90"
                  style={{
                    borderColor: `${primaryColor}35`,
                    backgroundColor: `${primaryColor}10`,
                    color: primaryColor,
                  }}
                  title="Acompanhar minhas compras e orçamentos"
                >
                  <PackageCheck className="h-4 w-4" style={{ color: primaryColor }} />
                  <span className="hidden md:inline">Compras e Orçamentos</span>
                </Link>

                <div className="hidden lg:flex items-center gap-1.5 rounded-xl border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs">
                  <User className="h-3.5 w-3.5" style={{ color: primaryColor }} />
                  <span className="font-bold text-gray-800 max-w-28 truncate">
                    {authenticatedCustomer.name.split(' ')[0]}
                  </span>
                  <button
                    type="button"
                    onClick={logoutCustomer}
                    title="Sair da conta"
                    className="ml-1 text-gray-400 hover:text-rose-600 cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ) : (
              <>
                <Link
                  to={`/marketplace/orders${storeQuery}`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 transition"
                  title="Acompanhar minhas compras e orçamentos"
                >
                  <PackageCheck className="h-4 w-4" style={{ color: primaryColor }} />
                  <span className="hidden md:inline">Compras e Orçamentos</span>
                </Link>

                {onOpenAuthModal && (
                  <button
                    type="button"
                    onClick={onOpenAuthModal}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-bold text-gray-700 hover:bg-gray-50 transition cursor-pointer"
                  >
                    <User className="h-4 w-4" style={{ color: primaryColor }} />
                    <span className="hidden sm:inline">Entrar / Cadastrar</span>
                  </button>
                )}
              </>
            )}

            {onOpenCart && (
              <button
                type="button"
                onClick={onOpenCart}
                aria-label={`Abrir carrinho com ${itemCount} itens`}
                style={{ backgroundColor: primaryColor }}
                className="relative flex items-center gap-2 rounded-xl px-3.5 py-2 sm:px-4 sm:py-2.5 text-sm font-semibold text-white shadow-sm transition hover:opacity-95 active:scale-95 focus:outline-none cursor-pointer"
              >
                <div className="relative">
                  <ShoppingBag className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
                  {itemCount > 0 && (
                    <span className="absolute -top-2 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white shadow-xs">
                      {itemCount}
                    </span>
                  )}
                </div>
                <span className="hidden sm:inline">Carrinho</span>
                {itemCount > 0 && (
                  <span className="hidden md:inline font-mono font-medium text-white/90 text-xs">
                    • {formatCurrency(total)}
                  </span>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}
