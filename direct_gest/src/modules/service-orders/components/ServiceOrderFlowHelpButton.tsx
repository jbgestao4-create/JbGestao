import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, HelpCircle, ShoppingCart, User, Wrench, X } from 'lucide-react'

export function ServiceOrderFlowHelpButton() {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return

    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        onClick={() => {
          setOpen((prev) => !prev)
        }}
        aria-expanded={open}
        aria-label="Entenda o fluxo da Ordem de Serviço"
        className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800/80 px-2.5 py-1 text-xs font-medium text-gray-500 dark:text-slate-400 hover:border-blue-300 hover:text-blue-600 dark:hover:border-blue-700 dark:hover:text-blue-300 transition-colors cursor-pointer"
      >
        <HelpCircle className="h-3.5 w-3.5" />
        <span>Entenda o fluxo</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Explicação do fluxo da Ordem de Serviço"
          className="absolute left-0 sm:left-auto sm:right-0 z-50 mt-2 w-[min(92vw,420px)] rounded-2xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-xl text-left"
        >
          <div className="flex items-start justify-between gap-2 border-b border-gray-100 dark:border-slate-800 pb-2.5">
            <div>
              <h4 className="text-sm font-bold text-gray-900 dark:text-white">
                Como funciona a Ordem de Serviço
              </h4>
              <p className="text-[11px] text-gray-500 dark:text-slate-400">
                Cada pessoa faz a sua parte até fechar a venda:
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setOpen(false)
              }}
              className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-800 hover:text-gray-700 cursor-pointer"
              aria-label="Fechar explicação"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 space-y-2.5 text-xs">
            <div className="flex items-start gap-2.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 p-2.5 border border-indigo-100 dark:border-indigo-900/50">
              <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white">
                <User className="h-3.5 w-3.5" />
              </div>
              <div>
                <p className="font-bold text-gray-900 dark:text-white">
                  1. Abertura (Atendente)
                </p>
                <p className="text-[11px] text-gray-600 dark:text-slate-300 leading-relaxed">
                  Abre a O.S. com cliente, aparelho e defeito. Ela entra na{' '}
                  <strong>Fila de Atendimento</strong> (ou <strong>Aprovado</strong> se veio de um
                  orçamento).
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 p-2.5 border border-blue-100 dark:border-blue-900/50">
              <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white">
                <Wrench className="h-3.5 w-3.5" />
              </div>
              <div>
                <p className="font-bold text-gray-900 dark:text-white">
                  2. Manutenção (Técnico)
                </p>
                <p className="text-[11px] text-gray-600 dark:text-slate-300 leading-relaxed">
                  Clica em <strong>Iniciar Manutenção</strong>, adiciona peças/serviços e escreve a
                  solução. Se precisar aguardar peça ou cliente, marca como{' '}
                  <strong>Pendente</strong> e depois volta para manutenção.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 p-2.5 border border-emerald-100 dark:border-emerald-900/50">
              <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                <CheckCircle2 className="h-3.5 w-3.5" />
              </div>
              <div>
                <p className="font-bold text-gray-900 dark:text-white">
                  3. O.S. Finalizada (Técnico)
                </p>
                <p className="text-[11px] text-gray-600 dark:text-slate-300 leading-relaxed">
                  Clica em <strong>Finalizar O.S.</strong> para avisar que o aparelho está pronto
                  para entrega e cobrança.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 p-2.5 border border-teal-100 dark:border-teal-900/50">
              <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-600 text-white">
                <ShoppingCart className="h-3.5 w-3.5" />
              </div>
              <div>
                <p className="font-bold text-gray-900 dark:text-white">
                  4. Pagamento / Venda (Atendente ou Caixa)
                </p>
                <p className="text-[11px] text-gray-600 dark:text-slate-300 leading-relaxed">
                  Clica em <strong>Finalizar Venda</strong> para ir direto à tela de venda com tudo
                  preenchido. Ao receber, a O.S. vira <strong>O.S. Encerrada</strong>!
                </p>
              </div>
            </div>
          </div>

          <p className="mt-2.5 text-[11px] text-gray-500 dark:text-slate-400 border-t border-gray-100 dark:border-slate-800 pt-2">
            <strong>Dica:</strong> Se o serviço não tiver cobrança ou o cliente desistir, use{' '}
            <em>Mais ações → Encerrar sem venda</em>.
          </p>
        </div>
      )}
    </div>
  )
}
