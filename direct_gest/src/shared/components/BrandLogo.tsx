import { cn } from '@shared/lib/cn'

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg'
  showName?: boolean
  showSubtitle?: boolean
  dark?: boolean
  className?: string
}

const markSizes = {
  sm: 'h-9 w-9 rounded-lg p-1',
  md: 'h-11 w-11 rounded-xl p-1',
  lg: 'h-12 w-12 rounded-xl p-1',
}

const titleSizes = {
  sm: 'text-base',
  md: 'text-lg',
  lg: 'text-xl',
}

export function BrandLogo({
  size = 'md',
  showName = true,
  showSubtitle = false,
  dark = false,
  className,
}: BrandLogoProps) {
  return (
    <div className={cn('inline-flex min-w-0 max-w-full items-center', className)}>
      <span
        className={cn(
          'inline-flex shrink-0 items-center justify-center overflow-hidden bg-white shadow-xs ring-1',
          dark ? 'ring-white/20' : 'ring-[#E2E8F0] dark:ring-slate-700',
          markSizes[size],
        )}
      >
        <img
          src="/directgest-mark.png"
          alt="Direct Gest — Sistema de Gestão"
          className="h-full w-full object-contain"
        />
      </span>
      <div
        aria-hidden={!showName}
        className={cn(
          'min-w-0 overflow-hidden text-left transition-all duration-300 ease-out',
          showName ? 'ml-2.5 max-w-[240px] opacity-100' : 'ml-0 max-w-0 opacity-0',
        )}
      >
        <div
          className={cn(
            'truncate tracking-tight leading-none',
            titleSizes[size],
            dark ? 'text-white' : 'text-[#0F294A] dark:text-white',
          )}
        >
          <span className="font-extrabold">Direct</span>{' '}
          <span className={cn('font-extrabold', dark ? 'text-[#FBB03B]' : 'text-[#0F294A] dark:text-slate-200')}>
            Gest
          </span>
        </div>
        <div
          className={cn(
            'mt-1 truncate text-[9px] font-semibold uppercase tracking-[0.22em]',
            dark ? 'text-slate-300' : 'text-[#475569] dark:text-slate-400',
          )}
        >
          Sistema de Gestão
        </div>
        {showSubtitle && (
          <div
            className={cn(
              'mt-0.5 truncate text-[9px] font-medium tracking-wide',
              dark ? 'text-[#F5820D]' : 'text-[#F5820D]',
            )}
          >
            Gestão comercial inteligente
          </div>
        )}
      </div>
    </div>
  )
}
