import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Store,
  Palette,
  Image as ImageIcon,
  Upload,
  Trash2,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Copy,
  Check,
  Phone,
  Mail,
  Clock,
  MapPin,
  FileText,
  ShoppingCart,
  Package,
  RotateCcw,
} from 'lucide-react'
import { Button } from '@shared/components/ui/Button'
import type { Organization } from '@shared/types/common'
import { formatPhoneNumber } from '@shared/utils/phone'
import { marketplaceService } from '@modules/marketplace/services/marketplace.service'
import type { MarketplaceStoreCustomization } from '@modules/marketplace/types/marketplace'

interface OrganizationMarketplaceCustomizationSectionProps {
  organization: Organization
  canEdit: boolean
  onSaved?: () => Promise<void> | void
}

const PRESET_STORE_COLORS: Array<{ label: string; hex: string }> = [
  { label: 'Roxo Clássico', hex: '#7c3aed' },
  { label: 'Azul Corporativo', hex: '#2563eb' },
  { label: 'Verde Esmeralda', hex: '#059669' },
  { label: 'Laranja Vibrante', hex: '#ea580c' },
  { label: 'Vermelho Rubi', hex: '#e11d48' },
  { label: 'Azul Marinho', hex: '#0f172a' },
  { label: 'Ciano Moderno', hex: '#0891b2' },
  { label: 'Dourado Âmbar', hex: '#d97706' },
]

function compressImageToDataUrl(
  file: File,
  maxWidth: number,
  maxHeight: number,
  quality = 0.85,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Erro ao ler arquivo de imagem'))
    reader.onload = (event) => {
      const img = new Image()
      img.onerror = () => reject(new Error('Arquivo de imagem inválido'))
      img.onload = () => {
        const canvas = document.createElement('canvas')
        let { width, height } = img
        if (width > maxWidth || height > maxHeight) {
          const ratio = Math.min(maxWidth / width, maxHeight / height)
          width = Math.round(width * ratio)
          height = Math.round(height * ratio)
        }
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          reject(new Error('Falha ao processar imagem'))
          return
        }
        ctx.drawImage(img, 0, 0, width, height)
        const mimeType = file.type === 'image/png' ? 'image/png' : 'image/jpeg'
        const dataUrl = canvas.toDataURL(mimeType, mimeType === 'image/jpeg' ? quality : undefined)
        resolve(dataUrl)
      }
      img.src = event.target?.result as string
    }
    reader.readAsDataURL(file)
  })
}

export function OrganizationMarketplaceCustomizationSection({
  organization,
  canEdit,
  onSaved,
}: OrganizationMarketplaceCustomizationSectionProps) {
  const logoInputRef = useRef<HTMLInputElement>(null)
  const bannerInputRef = useRef<HTMLInputElement>(null)

  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  )
  const [copiedLink, setCopiedLink] = useState(false)

  const [storeDisplayName, setStoreDisplayName] = useState('')
  const [storeTagline, setStoreTagline] = useState('')
  const [badgeText, setBadgeText] = useState('')
  const [primaryColor, setPrimaryColor] = useState('#7c3aed')
  const [logoUrl, setLogoUrl] = useState<string | null>(null)
  const [bannerBadge, setBannerBadge] = useState('')
  const [bannerTitle, setBannerTitle] = useState('')
  const [bannerSubtitle, setBannerSubtitle] = useState('')
  const [bannerImageUrl, setBannerImageUrl] = useState<string | null>(null)
  const [whatsappNumber, setWhatsappNumber] = useState('')
  const [contactEmail, setContactEmail] = useState('')
  const [businessHours, setBusinessHours] = useState('')
  const [storeAddress, setStoreAddress] = useState('')
  const [footerText, setFooterText] = useState('')
  const [showStockQuantity, setShowStockQuantity] = useState(true)

  const publicStorePath = `/marketplace?org=${organization.id}`

  useEffect(() => {
    let active = true
    setIsLoading(true)

    void marketplaceService.getStoreCustomization(organization.id).then((res) => {
      if (!active) return
      setIsLoading(false)
      const data = res.success ? res.data : {}
      setStoreDisplayName(data.storeDisplayName || '')
      setStoreTagline(data.storeTagline || '')
      setBadgeText(data.badgeText || '')
      setPrimaryColor(data.primaryColor || '#7c3aed')
      setLogoUrl(
        data.logoUrl || organization.logoUrl || organization.pdvBackgroundUrl || null,
      )
      setBannerBadge(data.bannerBadge || '')
      setBannerTitle(data.bannerTitle || '')
      setBannerSubtitle(data.bannerSubtitle || '')
      setBannerImageUrl(data.bannerImageUrl || null)
      setWhatsappNumber(data.whatsappNumber ? formatPhoneNumber(data.whatsappNumber) : '')
      setContactEmail(data.contactEmail || '')
      setBusinessHours(data.businessHours || '')
      setStoreAddress(data.storeAddress || '')
      setFooterText(data.footerText || '')
      setShowStockQuantity(
        data.showStockQuantity !== undefined ? Boolean(data.showStockQuantity) : true,
      )
    })

    return () => {
      active = false
    }
  }, [organization.id, organization.logoUrl, organization.pdvBackgroundUrl])

  const showTempFeedback = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message })
    window.setTimeout(() => setFeedback(null), 5000)
  }

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) {
      showTempFeedback('error', 'Selecione um arquivo de imagem válido (PNG, JPG ou WEBP).')
      return
    }
    try {
      const compressed = await compressImageToDataUrl(file, 480, 480, 0.88)
      setLogoUrl(compressed)
    } catch {
      showTempFeedback('error', 'Não foi possível processar a imagem da logomarca.')
    } finally {
      if (logoInputRef.current) logoInputRef.current.value = ''
    }
  }

  const handleUploadBanner = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) {
      showTempFeedback('error', 'Selecione um arquivo de imagem válido (PNG, JPG ou WEBP).')
      return
    }
    try {
      const compressed = await compressImageToDataUrl(file, 1600, 560, 0.84)
      setBannerImageUrl(compressed)
    } catch {
      showTempFeedback('error', 'Não foi possível processar a imagem do banner.')
    } finally {
      if (bannerInputRef.current) bannerInputRef.current.value = ''
    }
  }

  const handleUsePdvLogo = () => {
    const fallbackLogo = organization.pdvBackgroundUrl || organization.logoUrl
    if (fallbackLogo) {
      setLogoUrl(fallbackLogo)
      showTempFeedback('success', 'Logomarca do sistema aplicada na pré-visualização da loja!')
    }
  }

  const handleResetDefaults = () => {
    setStoreDisplayName('')
    setStoreTagline('')
    setBadgeText('')
    setPrimaryColor('#7c3aed')
    setBannerBadge('')
    setBannerTitle('')
    setBannerSubtitle('')
    setBannerImageUrl(null)
    setShowStockQuantity(true)
    showTempFeedback('success', 'Textos e cores restaurados para o padrão. Clique em Salvar para confirmar.')
  }

  const handleCopyStoreUrl = () => {
    const fullUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}${publicStorePath}`
        : publicStorePath
    void navigator.clipboard.writeText(fullUrl)
    setCopiedLink(true)
    setTimeout(() => setCopiedLink(false), 2500)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canEdit) return

    setIsSaving(true)
    setFeedback(null)

    const payload: MarketplaceStoreCustomization = {
      storeDisplayName: storeDisplayName.trim() || null,
      storeTagline: storeTagline.trim() || null,
      badgeText: badgeText.trim() || null,
      primaryColor: primaryColor.trim() || '#7c3aed',
      logoUrl: logoUrl || null,
      bannerBadge: bannerBadge.trim() || null,
      bannerTitle: bannerTitle.trim() || null,
      bannerSubtitle: bannerSubtitle.trim() || null,
      bannerImageUrl: bannerImageUrl || null,
      whatsappNumber: whatsappNumber.trim() || null,
      contactEmail: contactEmail.trim() || null,
      businessHours: businessHours.trim() || null,
      storeAddress: storeAddress.trim() || null,
      footerText: footerText.trim() || null,
      showStockQuantity,
    }

    const res = await marketplaceService.saveStoreCustomization(organization.id, payload)
    setIsSaving(false)

    if (!res.success) {
      showTempFeedback('error', res.error || 'Erro ao salvar personalização do Marketplace.')
      return
    }

    if (onSaved) {
      await onSaved()
    }

    showTempFeedback(
      'success',
      'Customização do Marketplace salva com sucesso! A tela /marketplace já está atualizada com a identidade da sua empresa.',
    )
  }

  const previewName = storeDisplayName.trim() || organization.name || 'Minha Empresa'
  const previewTagline =
    storeTagline.trim() || 'Catálogo online integrado • Compra rápida e segura'
  const previewBadge = badgeText.trim() || 'Loja Oficial'
  const previewBannerBadge = bannerBadge.trim() || 'Loja Virtual Integrada ao Estoque'
  const previewBannerTitle =
    bannerTitle.trim() || `Bem-vindo à loja de ${previewName}`
  const previewBannerSubtitle =
    bannerSubtitle.trim() ||
    'Compre online com segurança e praticidade. Todos os produtos exibidos possuem disponibilidade verificada em tempo real no nosso estoque.'
  const activeColor = primaryColor || '#7c3aed'

  return (
    <div className="bg-white dark:bg-gray-900 rounded-xl shadow-xs border border-gray-200 dark:border-gray-800 overflow-hidden">
      <div className="px-6 py-5 border-b border-gray-200 dark:border-gray-800 bg-gradient-to-r from-purple-50/70 via-white to-indigo-50/50 dark:from-purple-950/20 dark:via-gray-900 dark:to-indigo-950/20 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-3">
          <div
            className="w-11 h-11 rounded-xl flex items-center justify-center text-white shrink-0 shadow-sm"
            style={{ backgroundColor: activeColor }}
          >
            <Store className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                Customizar Marketplace da Empresa
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-purple-100 dark:bg-purple-900/50 px-2.5 py-0.5 text-xs font-semibold text-purple-700 dark:text-purple-300">
                Tela /marketplace
              </span>
            </div>
            <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-0.5">
              Personalize logomarca, cores, banner de boas-vindas, informações de contato e rodapé da loja virtual pública de{' '}
              <strong>{organization.name}</strong>.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyStoreUrl}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-2 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 transition cursor-pointer"
          >
            {copiedLink ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                Link Copiado!
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Copiar Link da Loja
              </>
            )}
          </button>

          <Link
            to={publicStorePath}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:opacity-95"
            style={{ backgroundColor: activeColor }}
          >
            <span>Visualizar /marketplace</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {feedback && (
        <div
          className={`mx-6 mt-5 p-4 rounded-xl border flex items-center gap-3 text-sm ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
          )}
          <span className="font-medium">{feedback.message}</span>
        </div>
      )}

      {isLoading ? (
        <div className="p-10 text-center text-sm text-gray-500">
          Carregando configurações da vitrine da empresa...
        </div>
      ) : (
        <form onSubmit={(e) => void handleSave(e)} className="p-6 space-y-8">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-8">
            {/* COLUNA ESQUERDA: FORMULÁRIO DE CUSTOMIZAÇÃO */}
            <div className="xl:col-span-7 space-y-6">
              {/* 1. IDENTIDADE VISUAL: LOGO E COR PRINCIPAL */}
              <div className="rounded-xl border border-gray-200 dark:border-gray-800 p-5 space-y-5 bg-gray-50/40 dark:bg-gray-800/20">
                <div className="flex items-center gap-2 border-b border-gray-200 dark:border-gray-800 pb-3">
                  <Palette className="w-4 h-4 text-purple-600" />
                  <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                    1. Logomarca e Cor Principal da Loja
                  </h3>
                </div>

                {/* Upload da Logomarca */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                  <div className="w-20 h-20 rounded-2xl border-2 border-dashed border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 flex items-center justify-center overflow-hidden shrink-0 shadow-2xs">
                    {logoUrl ? (
                      <img
                        src={logoUrl}
                        alt="Logo da loja"
                        className="w-full h-full object-contain p-1.5"
                      />
                    ) : (
                      <Store className="w-8 h-8 text-gray-400" />
                    )}
                  </div>

                  <div className="flex-1 space-y-2">
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300">
                      Logomarca Exibida no Cabeçalho e Rodapé do Marketplace
                    </label>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Recomendado: PNG ou JPG quadrado ou horizontal com fundo transparente ou claro.
                    </p>
                    {canEdit && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <input
                          ref={logoInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={(e) => void handleUploadLogo(e)}
                          className="hidden"
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => logoInputRef.current?.click()}
                        >
                          <Upload className="w-3.5 h-3.5 mr-1.5" />
                          {logoUrl ? 'Trocar Logomarca' : 'Enviar Logomarca'}
                        </Button>

                        {(organization.pdvBackgroundUrl || organization.logoUrl) &&
                          logoUrl !== (organization.pdvBackgroundUrl || organization.logoUrl) && (
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={handleUsePdvLogo}
                            >
                              <ImageIcon className="w-3.5 h-3.5 mr-1.5" />
                              Usar Logo do PDV
                            </Button>
                          )}

                        {logoUrl && (
                          <button
                            type="button"
                            onClick={() => setLogoUrl(null)}
                            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Remover
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Seletor de Cor Principal */}
                <div className="space-y-3 pt-2 border-t border-gray-200/70 dark:border-gray-800">
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300">
                    Cor Principal da Loja Virtual (Cabeçalho, Botões, Destaques e Preços)
                  </label>

                  <div className="flex flex-wrap items-center gap-2">
                    {PRESET_STORE_COLORS.map((preset) => {
                      const isSelected =
                        primaryColor.toLowerCase() === preset.hex.toLowerCase()
                      return (
                        <button
                          key={preset.hex}
                          type="button"
                          disabled={!canEdit}
                          onClick={() => setPrimaryColor(preset.hex)}
                          className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                            isSelected
                              ? 'border-gray-900 dark:border-white bg-white dark:bg-gray-800 shadow-xs ring-2 ring-gray-900/10'
                              : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 hover:border-gray-300'
                          }`}
                        >
                          <span
                            className="w-4 h-4 rounded-full border border-black/10 shrink-0"
                            style={{ backgroundColor: preset.hex }}
                          />
                          <span className="text-gray-700 dark:text-gray-200">{preset.label}</span>
                        </button>
                      )
                    })}
                  </div>

                  <div className="flex items-center gap-3 pt-1">
                    <label className="text-xs font-medium text-gray-600 dark:text-gray-400">
                      Ou escolha uma cor personalizada:
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        disabled={!canEdit}
                        value={primaryColor}
                        onChange={(e) => setPrimaryColor(e.target.value)}
                        className="h-9 w-12 rounded-lg border border-gray-300 dark:border-gray-700 cursor-pointer bg-white p-0.5"
                      />
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={primaryColor}
                        onChange={(e) => setPrimaryColor(e.target.value)}
                        maxLength={7}
                        placeholder="#7c3aed"
                        className="w-28 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-1.5 text-xs font-mono text-gray-900 dark:text-white"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* 2. CABEÇALHO E BANNER DA VITRINE */}
              <div className="rounded-xl border border-gray-200 dark:border-gray-800 p-5 space-y-4 bg-gray-50/40 dark:bg-gray-800/20">
                <div className="flex items-center gap-2 border-b border-gray-200 dark:border-gray-800 pb-3">
                  <Store className="w-4 h-4 text-purple-600" />
                  <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                    2. Textos do Cabeçalho e Banner Principal
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                      Nome de Exibição da Loja
                    </label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={storeDisplayName}
                      onChange={(e) => setStoreDisplayName(e.target.value)}
                      placeholder={organization.name}
                      className="w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-2 text-xs text-gray-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                      Selo do Cabeçalho
                    </label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={badgeText}
                      onChange={(e) => setBadgeText(e.target.value)}
                      placeholder="Ex: Loja Oficial, Atacado & Varejo..."
                      className="w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-2 text-xs text-gray-900 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                    Subtítulo / Slogan no Cabeçalho
                  </label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={storeTagline}
                    onChange={(e) => setStoreTagline(e.target.value)}
                    placeholder="Catálogo online integrado • Compra rápida e segura"
                    className="w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-2 text-xs text-gray-900 dark:text-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-gray-200/70 dark:border-gray-800">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                      Destaque Superior do Banner
                    </label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={bannerBadge}
                      onChange={(e) => setBannerBadge(e.target.value)}
                      placeholder="Loja Virtual Integrada ao Estoque"
                      className="w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-2 text-xs text-gray-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                      Título Principal do Banner
                    </label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={bannerTitle}
                      onChange={(e) => setBannerTitle(e.target.value)}
                      placeholder={`Bem-vindo à loja de ${organization.name}`}
                      className="w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-2 text-xs text-gray-900 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                    Descrição de Boas-Vindas do Banner
                  </label>
                  <textarea
                    rows={2}
                    disabled={!canEdit}
                    value={bannerSubtitle}
                    onChange={(e) => setBannerSubtitle(e.target.value)}
                    placeholder="Compre online com segurança e praticidade. Todos os produtos exibidos possuem disponibilidade verificada em tempo real no nosso estoque."
                    className="w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-2 text-xs text-gray-900 dark:text-white"
                  />
                </div>

                {/* Banner de Imagem do Cabeçalho da Loja */}
                <div className="pt-3 border-t border-gray-200/70 dark:border-gray-800 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <label className="block text-xs font-bold text-gray-800 dark:text-gray-200">
                        Banner de Imagem do Cabeçalho da Loja
                      </label>
                      <p className="text-[11px] text-gray-500 dark:text-gray-400">
                        Envie uma imagem de capa (recomendado 1600×560 px, JPG, PNG ou WebP) para dar identidade visual ao topo da sua loja no Marketplace.
                      </p>
                    </div>

                    {canEdit && (
                      <div className="flex items-center gap-2 shrink-0">
                        <input
                          ref={bannerInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={(e) => void handleUploadBanner(e)}
                          className="hidden"
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => bannerInputRef.current?.click()}
                        >
                          <ImageIcon className="w-3.5 h-3.5 mr-1.5" />
                          {bannerImageUrl ? 'Trocar Banner' : 'Enviar Banner do Cabeçalho'}
                        </Button>
                        {bannerImageUrl && (
                          <button
                            type="button"
                            onClick={() => setBannerImageUrl(null)}
                            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Remover Banner
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {bannerImageUrl && (
                    <div className="overflow-hidden rounded-xl border border-gray-200 dark:border-gray-700 bg-slate-950">
                      <img
                        src={bannerImageUrl}
                        alt="Prévia do banner do cabeçalho"
                        className="h-28 sm:h-36 w-full object-cover object-center block"
                      />
                    </div>
                  )}

                  {canEdit && (
                    <div>
                      <label className="block text-[11px] font-semibold text-gray-600 dark:text-gray-400 mb-1">
                        Ou cole a URL pública da imagem do banner (opcional)
                      </label>
                      <input
                        type="url"
                        value={bannerImageUrl && !bannerImageUrl.startsWith('data:') ? bannerImageUrl : ''}
                        onChange={(e) => setBannerImageUrl(e.target.value.trim() || null)}
                        placeholder="https://exemplo.com/banner-da-minha-loja.jpg"
                        className="w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-2 text-xs text-gray-900 dark:text-white"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* 3. ATENDIMENTO, CONTATO E RODAPÉ DA EMPRESA */}
              <div className="rounded-xl border border-gray-200 dark:border-gray-800 p-5 space-y-4 bg-gray-50/40 dark:bg-gray-800/20">
                <div className="flex items-center gap-2 border-b border-gray-200 dark:border-gray-800 pb-3">
                  <Phone className="w-4 h-4 text-purple-600" />
                  <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                    3. Atendimento ao Cliente, Endereço e Rodapé
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                      <span className="inline-flex items-center gap-1">
                        <Phone className="w-3.5 h-3.5 text-emerald-600" />
                        WhatsApp de Atendimento da Loja
                      </span>
                    </label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={whatsappNumber}
                      onChange={(e) => setWhatsappNumber(formatPhoneNumber(e.target.value))}
                      placeholder="(00) 00000-0000"
                      className="w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-2 text-xs text-gray-900 dark:text-white"
                    />
                    <span className="text-[11px] text-gray-400 block mt-0.5">
                      Exibe um botão de contato rápido via WhatsApp na loja para tirar dúvidas.
                    </span>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                      <span className="inline-flex items-center gap-1">
                        <Mail className="w-3.5 h-3.5 text-gray-500" />
                        E-mail de Atendimento
                      </span>
                    </label>
                    <input
                      type="email"
                      disabled={!canEdit}
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      placeholder="contato@suaempresa.com.br"
                      className="w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-2 text-xs text-gray-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-gray-500" />
                        Horário de Funcionamento
                      </span>
                    </label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={businessHours}
                      onChange={(e) => setBusinessHours(e.target.value)}
                      placeholder="Ex: Seg a Sex das 08h às 18h • Sáb das 08h às 12h"
                      className="w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-2 text-xs text-gray-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-gray-500" />
                        Endereço Físico / Local de Retirada
                      </span>
                    </label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={storeAddress}
                      onChange={(e) => setStoreAddress(e.target.value)}
                      placeholder="Ex: Rua Exemplo, 123 - Centro, Cidade/UF"
                      className="w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-2 text-xs text-gray-900 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                    <span className="inline-flex items-center gap-1">
                      <FileText className="w-3.5 h-3.5 text-gray-500" />
                      Mensagem Personalizada do Rodapé
                    </span>
                  </label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={footerText}
                    onChange={(e) => setFooterText(e.target.value)}
                    placeholder={`Ex: ${organization.name} — Qualidade, garantia e entrega rápida para você.`}
                    className="w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-2 text-xs text-gray-900 dark:text-white"
                  />
                </div>

                <div className="pt-2 border-t border-gray-200/70 dark:border-gray-800 flex items-center justify-between gap-4">
                  <div>
                    <span className="block text-xs font-bold text-gray-800 dark:text-gray-200">
                      Exibir quantidade numérica disponível em estoque nos produtos
                    </span>
                    <span className="text-[11px] text-gray-500 dark:text-gray-400">
                      Quando ativado, mostra "X disponíveis" nos cards. Quando desativado, mostra apenas "Em estoque".
                    </span>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      disabled={!canEdit}
                      checked={showStockQuantity}
                      onChange={(e) => setShowStockQuantity(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-10 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600" />
                  </label>
                </div>
              </div>
            </div>

            {/* COLUNA DIREITA: PRÉ-VISUALIZAÇÃO EM TEMPO REAL DA LOJA /marketplace */}
            <div className="xl:col-span-5">
              <div className="sticky top-6 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                    Pré-visualização em Tempo Real (/marketplace)
                  </span>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={handleResetDefaults}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 transition cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Restaurar padrão
                    </button>
                  )}
                </div>

                <div className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-gray-50 overflow-hidden shadow-md">
                  {/* Mock Header da Loja */}
                  <div className="bg-white border-b border-gray-200 px-4 py-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {logoUrl ? (
                        <img
                          src={logoUrl}
                          alt={previewName}
                          className="h-9 w-9 rounded-xl object-contain border border-gray-200 bg-white p-0.5 shrink-0"
                        />
                      ) : (
                        <div
                          className="h-9 w-9 rounded-xl flex items-center justify-center text-white shrink-0 shadow-2xs"
                          style={{ backgroundColor: activeColor }}
                        >
                          <Store className="w-4 h-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-gray-900 text-xs truncate">
                            {previewName}
                          </span>
                          <span
                            className="px-1.5 py-0.5 rounded-full text-[9px] font-bold"
                            style={{
                              backgroundColor: `${activeColor}18`,
                              color: activeColor,
                            }}
                          >
                            {previewBadge}
                          </span>
                        </div>
                        <p className="text-[10px] text-gray-500 truncate">{previewTagline}</p>
                      </div>
                    </div>

                    <div
                      className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-white shrink-0 shadow-2xs"
                      style={{ backgroundColor: activeColor }}
                    >
                      <ShoppingCart className="w-3.5 h-3.5" />
                      <span>Carrinho</span>
                    </div>
                  </div>

                  {/* Mock Banner Principal */}
                  {bannerImageUrl ? (
                    <div className="bg-white border-b border-gray-200">
                      <div className="w-full bg-slate-950 overflow-hidden">
                        <img
                          src={bannerImageUrl}
                          alt="Banner da loja"
                          className="w-full h-32 object-cover object-center block"
                        />
                      </div>
                      <div className="px-5 py-4 space-y-1.5">
                        <span
                          className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold"
                          style={{
                            backgroundColor: `${activeColor}18`,
                            color: activeColor,
                          }}
                        >
                          {previewBannerBadge}
                        </span>
                        <h4 className="text-base font-extrabold leading-snug text-gray-900">
                          {previewBannerTitle}
                        </h4>
                        <p className="text-[11px] text-gray-600 leading-relaxed line-clamp-3">
                          {previewBannerSubtitle}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div
                      className="relative px-5 py-6 text-white overflow-hidden"
                      style={{
                        background: `linear-gradient(135deg, ${activeColor} 0%, #1e1b4b 100%)`,
                      }}
                    >
                      <div className="relative z-10 space-y-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-white/15 backdrop-blur-xs px-2.5 py-0.5 text-[10px] font-semibold text-white">
                          {previewBannerBadge}
                        </span>
                        <h4 className="text-base font-extrabold leading-snug">
                          {previewBannerTitle}
                        </h4>
                        <p className="text-[11px] text-white/85 leading-relaxed line-clamp-3">
                          {previewBannerSubtitle}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Mock Vitrine de Produto */}
                  <div className="p-4 space-y-3">
                    <div className="bg-white rounded-xl border border-gray-200 p-3 flex items-center gap-3 shadow-2xs">
                      <div className="w-16 h-16 rounded-lg bg-gray-100 flex items-center justify-center text-gray-400 shrink-0">
                        <Package className="w-7 h-7" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded"
                            style={{
                              backgroundColor: `${activeColor}15`,
                              color: activeColor,
                            }}
                          >
                            Destaque
                          </span>
                          <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                            {showStockQuantity ? '12 disponíveis' : 'Em estoque'}
                          </span>
                        </div>
                        <p className="text-xs font-bold text-gray-900 truncate mt-1">
                          Produto Exemplo da Sua Empresa
                        </p>
                        <div className="flex items-center justify-between mt-1.5">
                          <span
                            className="text-sm font-black"
                            style={{ color: activeColor }}
                          >
                            R$ 149,90
                          </span>
                          <span
                            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-bold text-white"
                            style={{ backgroundColor: activeColor }}
                          >
                            <ShoppingCart className="w-3 h-3" />
                            Adicionar
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Mock Rodapé */}
                  <div className="bg-white border-t border-gray-200 px-4 py-3 text-[10px] text-gray-500 space-y-1">
                    <div className="font-bold text-gray-800">{previewName}</div>
                    {footerText.trim() && <p>{footerText.trim()}</p>}
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-gray-500">
                      {whatsappNumber.trim() && <span>WhatsApp: {whatsappNumber.trim()}</span>}
                      {businessHours.trim() && <span>• {businessHours.trim()}</span>}
                      {storeAddress.trim() && <span>• {storeAddress.trim()}</span>}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {canEdit && (
            <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-200 dark:border-gray-800">
              <Button type="submit" isLoading={isSaving}>
                Salvar Customização do Marketplace
              </Button>
            </div>
          )}
        </form>
      )}
    </div>
  )
}
