import { useEffect, useRef, useState } from 'react'
import { HelpCircle, Headphones, ShoppingBag, X } from 'lucide-react'

const WHATSAPP_NUMBER = '5531986848490'

interface WhatsAppOption {
  id: 'duvidas' | 'vendas' | 'suporte'
  label: string
  description: string
  message: string
  icon: typeof HelpCircle
  badgeClass: string
}

const WHATSAPP_OPTIONS: WhatsAppOption[] = [
  {
    id: 'duvidas',
    label: 'Dúvidas',
    description: 'Tire dúvidas sobre módulos e funcionamento',
    message: 'Olá! Tenho algumas dúvidas sobre o Direct Gest — Sistema de Gestão.',
    icon: HelpCircle,
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  {
    id: 'vendas',
    label: 'Vendas',
    description: 'Planos, demonstração e contratação',
    message: 'Olá! Gostaria de falar com o setor de Vendas sobre planos do Direct Gest — Sistema de Gestão.',
    icon: ShoppingBag,
    badgeClass: 'bg-amber-50 text-[#D96B00] border-amber-200',
  },
  {
    id: 'suporte',
    label: 'Suporte',
    description: 'Atendimento técnico e ajuda no sistema',
    message: 'Olá! Preciso de atendimento do Suporte técnico do Direct Gest — Sistema de Gestão.',
    icon: Headphones,
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
]

export function FloatingWhatsAppButton() {
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false)
    }
    document.addEventListener('mousedown', handleOutsideClick)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [])

  return (
    <div ref={containerRef} className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
      {isOpen && (
        <div
          role="dialog"
          aria-label="Opções de atendimento via WhatsApp"
          className="w-72 sm:w-80 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl shadow-[#0F294A]/20 animate-in fade-in slide-in-from-bottom-2 duration-200"
        >
          <div className="flex items-center justify-between bg-[#0F294A] px-4 py-3 text-white">
            <div>
              <p className="text-sm font-extrabold leading-tight">Atendimento WhatsApp</p>
              <p className="text-[11px] text-slate-300">Escolha o setor desejado</p>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Fechar menu do WhatsApp"
              className="rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white transition cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="p-2.5 space-y-1.5 bg-[#F8FAFC]">
            {WHATSAPP_OPTIONS.map((option) => {
              const Icon = option.icon
              const href = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(option.message)}`
              return (
                <a
                  key={option.id}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setIsOpen(false)}
                  className="flex items-center gap-3 rounded-xl border border-[#E2E8F0] bg-white p-3 transition-all hover:border-[#25D366] hover:shadow-sm group"
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${option.badgeClass}`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-[#0F172A] group-hover:text-[#15803D] transition-colors">
                      {option.label}
                    </p>
                    <p className="truncate text-[11px] text-[#475569]">{option.description}</p>
                  </div>
                </a>
              )
            })}
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label="Falar pelo WhatsApp"
        aria-expanded={isOpen}
        title="Falar pelo WhatsApp (Dúvidas, Vendas ou Suporte)"
        className="group relative flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-xl shadow-[#25D366]/35 transition-all hover:scale-105 hover:bg-[#1EBE5D] active:scale-95 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366]"
      >
        {isOpen ? (
          <X className="h-6 w-6" />
        ) : (
          <svg
            viewBox="0 0 32 32"
            fill="currentColor"
            aria-hidden="true"
            className="h-7 w-7"
          >
            <path d="M16.004 2.667c-7.363 0-13.337 5.973-13.337 13.336 0 2.349.615 4.642 1.784 6.663L2.667 29.333l6.842-1.795a13.28 13.28 0 0 0 6.495 1.701h.005c7.363 0 13.324-5.974 13.324-13.336 0-3.562-1.387-6.911-3.906-9.431a13.245 13.245 0 0 0-9.423-3.805zm0 24.312h-.004a11.03 11.03 0 0 1-5.622-1.538l-.403-.24-4.06 1.065 1.084-3.959-.263-.418a10.97 10.97 0 0 1-1.693-5.884c0-6.087 4.953-11.04 11.044-11.04 2.95 0 5.722 1.15 7.807 3.237a10.977 10.977 0 0 1 3.233 7.809c0 6.088-4.954 11.04-11.043 11.04l-.08-.072zm6.056-8.267c-.332-.166-1.963-.969-2.267-1.08-.304-.11-.526-.166-.747.166-.221.332-.858 1.08-1.052 1.302-.194.221-.387.249-.719.083-.332-.166-1.402-.517-2.67-1.648-.987-.88-1.653-1.967-1.847-2.299-.194-.332-.021-.512.145-.677.15-.149.332-.387.498-.581.166-.194.221-.332.332-.554.111-.221.055-.415-.028-.581-.083-.166-.747-1.8-1.024-2.465-.27-.647-.544-.56-.747-.57l-.636-.011c-.221 0-.581.083-.886.415-.304.332-1.162 1.135-1.162 2.769 0 1.633 1.19 3.212 1.356 3.433.166.221 2.342 3.576 5.673 5.014.792.342 1.411.547 1.893.7.795.253 1.519.217 2.091.132.638-.095 1.963-.803 2.24-1.578.277-.775.277-1.44.194-1.578-.083-.138-.304-.221-.636-.387z" />
          </svg>
        )}
      </button>
    </div>
  )
}
