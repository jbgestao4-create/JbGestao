import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useOrganization } from '@modules/organizations/context/OrganizationContext'
import { MarketplaceHeader } from '../components/MarketplaceHeader'
import { ProductCard } from '../components/ProductCard'
import { ProductDetailModal } from '../components/ProductDetailModal'
import { MarketplaceCartDrawer } from '../components/MarketplaceCartDrawer'
import { MarketplaceCustomerAuthModal } from '../components/MarketplaceCustomerAuthModal'
import { MarketplaceCartProvider, useMarketplaceCart } from '../context/MarketplaceCartContext'
import { marketplaceService } from '../services/marketplace.service'
import type { MarketplaceProduct, StoreInfo } from '../types/marketplace'
import {
  Store,
  Loader2,
  AlertCircle,
  ShoppingBag,
  Filter,
  Phone,
  Mail,
  Clock,
  MapPin,
  MessageCircle,
} from 'lucide-react'

function MarketplaceStorefrontContent({
  storeInfo,
  products,
  isLoading,
  loadError,
}: {
  storeInfo: StoreInfo | null
  products: MarketplaceProduct[]
  isLoading: boolean
  loadError: string
}) {
  const navigate = useNavigate()
  const { setAuthenticatedCustomer, syncCartWithCatalog } = useMarketplaceCart()

  const [searchTerm, setSearchTerm] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<string>('all')
  const [selectedProduct, setSelectedProduct] = useState<MarketplaceProduct | null>(null)
  const [isCartOpen, setIsCartOpen] = useState(false)
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false)

  useEffect(() => {
    if (products.length > 0) {
      syncCartWithCatalog(products)
    }
  }, [products])

  const categories = useMemo(() => {
    const set = new Set<string>()
    products.forEach((p) => {
      if (p.category && p.category.trim()) {
        set.add(p.category.trim())
      }
    })
    return Array.from(set).sort((a, b) => a.localeCompare(b))
  }, [products])

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchesSearch =
        searchTerm === '' ||
        p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (p.description && p.description.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (p.category && p.category.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (p.sku && p.sku.toLowerCase().includes(searchTerm.toLowerCase()))

      const matchesCategory =
        selectedCategory === 'all' ||
        p.category?.trim().toLowerCase() === selectedCategory.toLowerCase()

      return matchesSearch && matchesCategory
    })
  }, [products, searchTerm, selectedCategory])

  const handleProceedToCheckout = () => {
    setIsCartOpen(false)
    const query = storeInfo?.id ? `?org=${storeInfo.id}` : ''
    void navigate(`/marketplace/checkout${query}`)
  }

  const custom = storeInfo?.customization
  const primaryColor = custom?.primaryColor || '#7c3aed'
  const displayStoreName = custom?.storeDisplayName || storeInfo?.name || 'Loja Virtual'
  const displayLogo = custom?.logoUrl || storeInfo?.logoUrl || null
  const bannerBadge = custom?.bannerBadge || 'Loja Virtual Integrada ao Estoque'
  const bannerTitle =
    custom?.bannerTitle ||
    (storeInfo?.name
      ? `Bem-vindo à loja de ${displayStoreName}`
      : 'Bem-vindo à nossa Loja Virtual')
  const bannerSubtitle =
    custom?.bannerSubtitle ||
    'Compre online com segurança e praticidade. Adicione os produtos ao carrinho, realize o pagamento via Pix ou Boleto bancário pelo Mercado Pago e acompanhe a entrega em tempo real.'
  const bannerImageUrl = custom?.bannerImageUrl || null
  const showStockQuantity =
    custom?.showStockQuantity !== undefined ? Boolean(custom.showStockQuantity) : true
  const whatsappClean = custom?.whatsappNumber
    ? custom.whatsappNumber.replace(/\D/g, '')
    : ''
  const whatsappHref = whatsappClean
    ? `https://wa.me/${whatsappClean.startsWith('55') ? whatsappClean : `55${whatsappClean}`}?text=${encodeURIComponent(`Olá! Estou visitando a loja virtual de ${displayStoreName} e gostaria de tirar uma dúvida.`)}`
    : null

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col text-gray-900 font-sans antialiased">
      <MarketplaceHeader
        storeInfo={storeInfo}
        searchTerm={searchTerm}
        onSearchChange={setSearchTerm}
        onOpenCart={() => setIsCartOpen(true)}
        onOpenAuthModal={() => setIsAuthModalOpen(true)}
      />

      <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {bannerImageUrl ? (
          <div className="overflow-hidden rounded-3xl bg-white border border-gray-200 shadow-lg mb-8">
            <div className="w-full bg-slate-950">
              <img
                src={bannerImageUrl}
                alt={`Banner de ${displayStoreName}`}
                className="w-full max-h-[340px] object-cover object-center block"
              />
            </div>
            <div className="p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="max-w-3xl">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold mb-2.5"
                  style={{
                    backgroundColor: `${primaryColor}18`,
                    color: primaryColor,
                  }}
                >
                  <Store className="h-3.5 w-3.5" />
                  {bannerBadge}
                </span>
                <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900">
                  {bannerTitle}
                </h2>
                <p className="mt-1.5 text-sm sm:text-base text-slate-600 leading-relaxed">
                  {bannerSubtitle}
                </p>
              </div>
              {whatsappHref && (
                <div className="shrink-0">
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow-md transition"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>Atendimento via WhatsApp</span>
                  </a>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div
            className="relative overflow-hidden rounded-3xl p-6 sm:p-10 text-white shadow-xl mb-8 min-h-[200px] sm:min-h-[250px] flex items-center"
            style={{
              background: `linear-gradient(135deg, ${primaryColor} 0%, #0f294a 100%)`,
            }}
          >
            <div className="relative z-10 max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 backdrop-blur-md px-3 py-1 text-xs font-semibold text-white mb-3 border border-white/20">
                <Store className="h-3.5 w-3.5" />
                {bannerBadge}
              </span>
              <h2 className="text-2xl sm:text-4xl font-black tracking-tight">
                {bannerTitle}
              </h2>
              <p className="mt-2 text-sm sm:text-base text-white/90 leading-relaxed">
                {bannerSubtitle}
              </p>
              {whatsappHref && (
                <div className="mt-5">
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow-md transition"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>Atendimento via WhatsApp</span>
                  </a>
                </div>
              )}
            </div>
            <div className="absolute right-0 bottom-0 translate-x-12 translate-y-12 opacity-10 pointer-events-none">
              <ShoppingBag className="w-80 h-80" />
            </div>
          </div>
        )}

        {categories.length > 0 && (
          <div className="mb-6 flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
            <div className="flex items-center gap-1.5 text-xs font-bold text-gray-500 uppercase tracking-wider mr-1">
              <Filter className="h-3.5 w-3.5" />
              <span>Categorias:</span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              style={selectedCategory === 'all' ? { backgroundColor: primaryColor } : undefined}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition shrink-0 cursor-pointer ${
                selectedCategory === 'all'
                  ? 'text-white shadow-xs'
                  : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-100'
              }`}
            >
              Todas ({products.length})
            </button>
            {categories.map((cat) => {
              const count = products.filter((p) => p.category?.trim() === cat).length
              const isSelected = selectedCategory === cat
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  style={isSelected ? { backgroundColor: primaryColor } : undefined}
                  className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition shrink-0 cursor-pointer ${
                    isSelected
                      ? 'text-white shadow-xs'
                      : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-100'
                  }`}
                >
                  {cat} ({count})
                </button>
              )
            })}
          </div>
        )}

        {isLoading && (
          <div className="flex flex-col items-center justify-center py-20 text-center text-gray-400">
            <Loader2
              className="h-10 w-10 animate-spin mb-3"
              style={{ color: primaryColor }}
            />
            <p className="text-sm font-semibold text-gray-600">Carregando catálogo da loja...</p>
          </div>
        )}

        {!isLoading && loadError && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-rose-800 max-w-lg mx-auto my-12">
            <AlertCircle className="h-10 w-10 text-rose-600 mx-auto mb-2" />
            <h3 className="text-base font-bold">Catálogo Indisponível</h3>
            <p className="mt-1 text-xs text-rose-700">{loadError}</p>
          </div>
        )}

        {!isLoading && !loadError && (
          <>
            {filteredProducts.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-gray-300 bg-white p-12 text-center text-gray-500 my-8">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gray-50 text-gray-400 mb-3">
                  <ShoppingBag className="h-8 w-8 stroke-[1.5]" />
                </div>
                <h3 className="text-base font-bold text-gray-800">Nenhum produto encontrado</h3>
                <p className="mt-1 text-xs text-gray-500 max-w-sm mx-auto">
                  {searchTerm || selectedCategory !== 'all'
                    ? 'Nenhum produto corresponde aos filtros aplicados. Tente remover filtros ou buscar por outro termo.'
                    : 'No momento nenhum produto está marcado como "Disponibilizar na loja" com estoque disponível nesta empresa.'}
                </p>
                {(searchTerm || selectedCategory !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchTerm('')
                      setSelectedCategory('all')
                    }}
                    style={{
                      backgroundColor: `${primaryColor}18`,
                      color: primaryColor,
                    }}
                    className="mt-4 rounded-xl px-4 py-2 text-xs font-bold hover:opacity-90 transition cursor-pointer"
                  >
                    Limpar Filtros
                  </button>
                )}
              </div>
            ) : (
              <div>
                <div className="flex items-center justify-between mb-4">
                  <p className="text-xs text-gray-500 font-medium">
                    Exibindo <strong>{filteredProducts.length}</strong>{' '}
                    {filteredProducts.length === 1 ? 'produto disponível' : 'produtos disponíveis'}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 sm:gap-6">
                  {filteredProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      onViewDetails={setSelectedProduct}
                      primaryColor={primaryColor}
                      showStockQuantity={showStockQuantity}
                    />
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </main>

      <footer className="border-t border-gray-200 bg-white py-8 text-xs text-gray-500 mt-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="flex items-center gap-3">
              {displayLogo ? (
                <img
                  src={displayLogo}
                  alt={displayStoreName}
                  className="h-9 w-9 rounded-xl object-contain border border-gray-200 bg-white p-0.5 shrink-0"
                />
              ) : (
                <div
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-white shrink-0"
                  style={{ backgroundColor: primaryColor }}
                >
                  <Store className="h-4 w-4" />
                </div>
              )}
              <div>
                <span className="font-bold text-gray-900 text-sm block">{displayStoreName}</span>
                {custom?.footerText && (
                  <p className="text-xs text-gray-500 mt-0.5">{custom.footerText}</p>
                )}
              </div>
            </div>

            {(custom?.whatsappNumber ||
              custom?.contactEmail ||
              custom?.businessHours ||
              custom?.storeAddress) && (
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-gray-600">
                {custom?.whatsappNumber && (
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-emerald-600" />
                    <span>{custom.whatsappNumber}</span>
                  </span>
                )}
                {custom?.contactEmail && (
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-gray-400" />
                    <span>{custom.contactEmail}</span>
                  </span>
                )}
                {custom?.businessHours && (
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-gray-400" />
                    <span>{custom.businessHours}</span>
                  </span>
                )}
                {custom?.storeAddress && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-gray-400" />
                    <span>{custom.storeAddress}</span>
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="border-t border-gray-100 pt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-[11px] text-gray-400">
            <p>
              © {new Date().getFullYear()} {displayStoreName}. Todos os direitos reservados.
            </p>
            <p>
              Loja virtual integrada ao sistema de gestão Direct Gest • Pagamentos processados via Mercado Pago
            </p>
          </div>
        </div>
      </footer>

      {whatsappHref && (
        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          title={`Falar no WhatsApp com ${displayStoreName}`}
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full bg-emerald-500 hover:bg-emerald-600 px-4 py-3 text-xs font-bold text-white shadow-lg transition hover:scale-105"
        >
          <MessageCircle className="h-5 w-5" />
          <span className="hidden sm:inline">Dúvidas? WhatsApp</span>
        </a>
      )}

      <ProductDetailModal
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
        primaryColor={primaryColor}
        showStockQuantity={showStockQuantity}
      />

      <MarketplaceCartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        onProceedToCheckout={handleProceedToCheckout}
        primaryColor={primaryColor}
      />

      {storeInfo && (
        <MarketplaceCustomerAuthModal
          isOpen={isAuthModalOpen}
          orgId={storeInfo.id}
          onClose={() => setIsAuthModalOpen(false)}
          onAuthenticated={(customer) => {
            setAuthenticatedCustomer(customer)
            setIsAuthModalOpen(false)
          }}
        />
      )}
    </div>
  )
}

export function MarketplacePage() {
  const [searchParams] = useSearchParams()
  const { storeSlug: routeSlugParam } = useParams<{ storeSlug?: string }>()
  const { currentOrganization } = useOrganization()

  const orgParam = searchParams.get('org')
  const slugParam = routeSlugParam || searchParams.get('slug')

  const [storeInfo, setStoreInfo] = useState<StoreInfo | null>(null)
  const [products, setProducts] = useState<MarketplaceProduct[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    let isMounted = true

    async function loadStoreAndCatalog() {
      setIsLoading(true)
      setLoadError('')

      const targetSlug = slugParam || null
      const targetOrgId = targetSlug ? null : orgParam || currentOrganization?.id || null

      const storeResult = await marketplaceService.getStoreInfo(targetOrgId, targetSlug)

      if (!isMounted) return

      if (!storeResult.success) {
        setLoadError(storeResult.error || 'Loja não encontrada ou indisponível.')
        setIsLoading(false)
        return
      }

      setStoreInfo(storeResult.data)

      const productsResult = await marketplaceService.getProducts(storeResult.data.id)

      if (!isMounted) return

      if (!productsResult.success) {
        setLoadError(productsResult.error || 'Não foi possível carregar os produtos.')
      } else {
        setProducts(productsResult.data)
      }

      setIsLoading(false)
    }

    void loadStoreAndCatalog()

    return () => {
      isMounted = false
    }
  }, [orgParam, slugParam, currentOrganization?.id])

  return (
    <MarketplaceCartProvider orgId={storeInfo?.id ?? orgParam ?? currentOrganization?.id ?? null}>
      <MarketplaceStorefrontContent
        storeInfo={storeInfo}
        products={products}
        isLoading={isLoading}
        loadError={loadError}
      />
    </MarketplaceCartProvider>
  )
}
