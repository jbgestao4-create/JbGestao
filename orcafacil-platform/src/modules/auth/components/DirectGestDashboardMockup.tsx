import { cn } from '@shared/lib/cn'

interface DirectGestDashboardMockupProps {
  className?: string
}

/**
 * Prévia visual da tela real do sistema Direct Gest (Ponto de Venda / PDV).
 */
export function DirectGestDashboardMockup({ className }: DirectGestDashboardMockupProps) {
  return (
    <div className={cn('relative mx-auto w-full max-w-xl', className)}>
      <div
        aria-hidden="true"
        className="absolute -inset-6 rounded-[2.5rem] bg-gradient-to-tr from-[#0F294A]/20 via-[#F5820D]/15 to-transparent blur-3xl"
      />

      <div className="relative overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl shadow-[#0F294A]/15 ring-1 ring-white/60">
        {/* Barra superior da janela */}
        <div className="flex items-center justify-between bg-[#0F294A] px-4 py-2.5">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-white/30" />
            <span className="h-2.5 w-2.5 rounded-full bg-white/30" />
            <span className="h-2.5 w-2.5 rounded-full bg-white/30" />
          </div>
          <span className="text-[11px] font-semibold tracking-wide text-white/95">
            Direct Gest • Ponto de Venda (PDV)
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#F5820D]/20 px-2 py-0.5 text-[10px] font-semibold text-[#FBB03B]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#F5820D]" />
            Sistema Real
          </span>
        </div>

        <div className="bg-white">
          <img
            src="/showcase-pdv-venda.png"
            alt="Tela real do Ponto de Venda (PDV) do sistema Direct Gest — Sistema de Gestão"
            className="block h-auto w-full object-contain"
          />
        </div>
      </div>
    </div>
  )
}
