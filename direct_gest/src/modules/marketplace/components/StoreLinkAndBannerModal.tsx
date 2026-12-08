import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Link2,
  Loader2,
  Palette,
  Store,
  X,
} from 'lucide-react'
import {
  marketplaceService,
  normalizeStoreSlug,
} from '../services/marketplace.service'
import { useAuth } from '@modules/auth/context/AuthContext'
import { isSystemOwner } from '@shared/utils/system-owner'

const STORE_PUBLIC_BASE_URL = 'https://directgest.vercel.app'

interface StoreLinkAndBannerModalProps {
  isOpen: boolean
  organizationId: string
  organizationName: string
  currentSlug: string
  onClose: () => void
  onSlugSaved: (newSlug: string) => void
}

export function StoreLinkAndBannerModal({
  isOpen,
  organizationId,
  organizationName,
  currentSlug,
  onClose,
  onSlugSaved,
}: StoreLinkAndBannerModalProps) {
  const { user } = useAuth()
  const isDeveloperOwner = isSystemOwner(user)
  const [slugInput, setSlugInput] = useState(currentSlug)
  const [isValidatingSlug, setIsValidatingSlug] = useState(false)
  const [slugStatus, setSlugStatus] = useState<{
    checked: boolean
    available: boolean
    normalized: string
    message: string
  } | null>(null)
  const [isSavingSlug, setIsSavingSlug] = useState(false)
  const [slugSavedFeedback, setSlugSavedFeedback] = useState(false)
  const [copiedUrl, setCopiedUrl] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    setSlugInput(currentSlug || normalizeStoreSlug(organizationName))
    setSlugStatus(null)
    setSlugSavedFeedback(false)
  }, [isOpen, organizationName, currentSlug])

  // Validação automática com debounce ao digitar o nome da loja
  useEffect(() => {
    if (!isOpen) return
    const raw = slugInput.trim()
    if (!raw) {
      setSlugStatus(null)
      return
    }
    const timer = window.setTimeout(async () => {
      setIsValidatingSlug(true)
      const res = await marketplaceService.checkStoreSlugAvailability(organizationId, raw)
      setIsValidatingSlug(false)
      if (res.success) {
        setSlugStatus({
          checked: true,
          available: res.data.available,
          normalized: res.data.normalized,
          message: res.data.message,
        })
      } else {
        setSlugStatus({
          checked: true,
          available: false,
          normalized: normalizeStoreSlug(raw),
          message: res.error,
        })
      }
    }, 350)

    return () => window.clearTimeout(timer)
  }, [isOpen, organizationId, slugInput])

  if (!isOpen) return null

  const normalizedPreview = normalizeStoreSlug(slugInput) || currentSlug || 'sua-loja'
  const activeSlug = currentSlug || normalizedPreview
  const currentOrigin =
    typeof window !== 'undefined' ? window.location.origin : STORE_PUBLIC_BASE_URL
  const isLocalhost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  const canUseLocalStore = isLocalhost && isDeveloperOwner
  const productionStoreUrl = `${STORE_PUBLIC_BASE_URL}/${normalizedPreview}`
  const productionActiveUrl = `${STORE_PUBLIC_BASE_URL}/${activeSlug}`
  const localTestUrl = `${currentOrigin}/${activeSlug}`
  const localOpenPath = `/${activeSlug}`
  const openStoreHref = canUseLocalStore ? localOpenPath : productionActiveUrl

  const handleValidateNow = async () => {
    setIsValidatingSlug(true)
    const res = await marketplaceService.checkStoreSlugAvailability(organizationId, slugInput)
    setIsValidatingSlug(false)
    if (res.success) {
      setSlugInput(res.data.normalized || slugInput)
      setSlugStatus({
        checked: true,
        available: res.data.available,
        normalized: res.data.normalized,
        message: res.data.message,
      })
    } else {
      setSlugStatus({
        checked: true,
        available: false,
        normalized: normalizeStoreSlug(slugInput),
        message: res.error,
      })
    }
  }

  const handleSaveSlug = async () => {
    setIsSavingSlug(true)
    setSlugSavedFeedback(false)
    const res = await marketplaceService.saveStoreSlug(organizationId, slugInput)
    setIsSavingSlug(false)
    if (res.success) {
      setSlugInput(res.data.slug)
      setSlugStatus({
        checked: true,
        available: true,
        normalized: res.data.slug,
        message: 'Link da loja salvo e ativo!',
      })
      setSlugSavedFeedback(true)
      onSlugSaved(res.data.slug)
    } else {
      setSlugStatus({
        checked: true,
        available: false,
        normalized: normalizeStoreSlug(slugInput),
        message: res.error,
      })
    }
  }

  const handleCopyFullUrl = () => {
    const urlToCopy = canUseLocalStore
      ? `${currentOrigin}/${currentSlug || normalizedPreview}`
      : `${STORE_PUBLIC_BASE_URL}/${currentSlug || normalizedPreview}`
    void navigator.clipboard.writeText(urlToCopy)
    setCopiedUrl(true)
    setTimeout(() => setCopiedUrl(false), 2200)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs overflow-y-auto">
      <div className="my-6 w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between bg-[#0F294A] px-6 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F5820D] text-white shadow-sm">
              <Link2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold tracking-tight">Link da Loja</h2>
              <p className="text-xs text-slate-300">
                Defina e valide o endereço personalizado da sua loja no Marketplace
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white transition cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* NOME / LINK PERSONALIZADO DA LOJA */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-950/60 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Store className="h-4 w-4 text-[#F5820D]" />
                  Endereço Personalizado da Loja
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Escolha o nome que aparecerá no link público da sua loja.
                </p>
              </div>
              {currentSlug && (
                <a
                  href={openStoreHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-[11px] font-bold text-[#0F294A] dark:text-slate-200 hover:border-[#F5820D] transition"
                >
                  <span>Abrir Loja</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="flex flex-1 items-center overflow-hidden rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 focus-within:border-[#F5820D] focus-within:ring-2 focus-within:ring-[#F5820D]/20">
                <span className="shrink-0 bg-slate-100 dark:bg-slate-800 px-3 py-2.5 text-xs font-bold text-slate-500 dark:text-slate-400 border-r border-slate-200 dark:border-slate-700">
                  directgest.vercel.app/
                </span>
                <input
                  type="text"
                  value={slugInput}
                  onChange={(e) => {
                    setSlugInput(e.target.value)
                    setSlugSavedFeedback(false)
                  }}
                  placeholder="nome-da-sua-loja"
                  className="w-full bg-transparent px-3 py-2.5 text-sm font-semibold text-slate-900 dark:text-white outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => void handleValidateNow()}
                disabled={isValidatingSlug}
                className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 transition cursor-pointer disabled:opacity-50"
              >
                {isValidatingSlug ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#F5820D]" />
                )}
                <span>Validar Nome</span>
              </button>
            </div>

            {/* Resultado do Validador */}
            {isValidatingSlug ? (
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#F5820D]" />
                <span>Validando disponibilidade do nome da loja...</span>
              </div>
            ) : slugStatus ? (
              <div
                className={`flex items-start gap-2 rounded-xl border p-3 text-xs font-semibold ${
                  slugStatus.available
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300'
                    : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300'
                }`}
              >
                {slugStatus.available ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
                ) : (
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
                )}
                <div className="min-w-0">
                  <p>{slugStatus.message}</p>
                  {slugStatus.available && slugStatus.normalized && (
                    <div className="mt-1 space-y-0.5 font-mono text-[11px] opacity-90 break-all">
                      <p>Produção: {STORE_PUBLIC_BASE_URL}/{slugStatus.normalized}</p>
                      {canUseLocalStore && (
                        <p>Local (teste): {currentOrigin}/{slugStatus.normalized}</p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ) : null}

            {canUseLocalStore && currentSlug && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/80 dark:border-amber-900/50 dark:bg-amber-950/20 px-3 py-2 text-[11px] text-amber-900 dark:text-amber-200">
                <span className="font-semibold break-all">
                  Teste local ativo (Proprietário): <strong className="font-mono">{localTestUrl}</strong>
                </span>
                <a
                  href={localOpenPath}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg bg-[#0F294A] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#193b68] transition"
                >
                  <span>Abrir Loja Local</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={handleCopyFullUrl}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 transition cursor-pointer"
              >
                {copiedUrl ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Link Copiado!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>
                      {canUseLocalStore
                        ? `Copiar ${localTestUrl.replace(/^https?:\/\//, '')}`
                        : `Copiar ${productionStoreUrl.replace('https://', '')}`}
                    </span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={isSavingSlug || isValidatingSlug || !slugStatus?.available}
                onClick={() => void handleSaveSlug()}
                className="inline-flex items-center gap-2 rounded-xl bg-[#F5820D] hover:bg-[#D96B00] px-4 py-2 text-xs font-extrabold text-white shadow-sm transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {isSavingSlug ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : slugSavedFeedback ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Link2 className="h-3.5 w-3.5" />
                )}
                <span>{slugSavedFeedback ? 'Link Salvo!' : 'Salvar Link da Loja'}</span>
              </button>
            </div>
          </section>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
            <span>Quer alterar o banner do cabeçalho, cores ou logotipo da loja?</span>
            <Link
              to="/settings/organization?tab=marketplace-customization"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 font-bold text-[#F5820D] hover:underline"
            >
              <Palette className="h-3.5 w-3.5" />
              <span>Ir para Customizar Marketplace</span>
            </Link>
          </div>
        </div>

        {/* Rodapé */}
        <div className="flex items-center justify-end border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 transition cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  )
}
