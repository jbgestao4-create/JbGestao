import { useEffect, useRef, useState } from 'react'
import { HelpCircle, X } from 'lucide-react'
import type { FeePassThroughMode } from '../domain/card-fees'

interface CardFeeFormulaHelpButtonProps {
  mode?: FeePassThroughMode
  label?: string
}

/**
 * Botão discreto com balão explicativo sobre a fórmula de cálculo de taxas
 * (absorção pela empresa vs. repasse ao cliente / gross-up).
 */
export function CardFeeFormulaHelpButton({
  mode,
  label = 'Como funciona o cálculo?',
}: CardFeeFormulaHelpButtonProps) {
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!isOpen) return
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [isOpen])

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault()
          e.stopPropagation()
          setIsOpen((prev) => !prev)
        }}
        className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-gray-500 transition hover:bg-gray-200/70 hover:text-gray-800 dark:text-slate-400 dark:hover:bg-slate-700/70 dark:hover:text-slate-200 cursor-pointer"
        aria-expanded={isOpen}
        title="Ver fórmula e explicação do cálculo"
      >
        <HelpCircle className="h-3.5 w-3.5 text-gray-400 dark:text-slate-400" />
        <span>{label}</span>
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label="Explicação do cálculo da taxa"
          className="absolute right-0 top-full z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-gray-200 bg-white p-3.5 text-left shadow-xl dark:border-slate-700 dark:bg-slate-900"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-bold text-gray-900 dark:text-white">
              Entenda o cálculo da taxa
            </span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="rounded p-0.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-slate-800"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-2 space-y-2.5 text-[11px] leading-relaxed text-gray-600 dark:text-slate-300">
            {(!mode || mode === 'pass_to_customer') && (
              <div className="rounded-lg border border-blue-100 bg-blue-50/70 p-2.5 dark:border-blue-900/40 dark:bg-blue-950/30">
                <p className="font-semibold text-blue-900 dark:text-blue-200">
                  Repassar a taxa ao cliente (cálculo &quot;por dentro&quot;)
                </p>
                <p className="mt-1 font-mono text-[10px] text-blue-800 dark:text-blue-300">
                  Valor cobrado = (Venda + Taxa fixa) ÷ (1 - Taxa%)
                </p>
                <p className="mt-1 text-blue-900/90 dark:text-blue-200/90">
                  A operadora cobra a porcentagem sobre o valor total passado na maquininha. Essa
                  fórmula garante que, após o desconto da taxa, a empresa receba exatamente o valor
                  líquido desejado.
                </p>
              </div>
            )}

            {(!mode || mode === 'merchant_absorbs') && (
              <div className="rounded-lg border border-gray-200 bg-gray-50 p-2.5 dark:border-slate-700 dark:bg-slate-800/60">
                <p className="font-semibold text-gray-900 dark:text-white">
                  Empresa absorve a taxa
                </p>
                <p className="mt-1 font-mono text-[10px] text-gray-700 dark:text-slate-300">
                  Líquido = Venda - (Venda × Taxa% + Taxa fixa)
                </p>
                <p className="mt-1 text-gray-600 dark:text-slate-400">
                  O cliente paga o valor normal da venda e a taxa da operadora é descontada do
                  recebimento da empresa.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
