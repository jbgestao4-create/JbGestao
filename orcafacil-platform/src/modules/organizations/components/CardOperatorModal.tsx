import { useEffect, useState, type FormEvent } from 'react'
import { X } from 'lucide-react'
import { Button } from '@shared/components/ui/Button'
import { Input } from '@shared/components/ui/Input'
import { Switch } from '@shared/components/ui/Switch'
import type { CardOperator } from '../domain/card-fees'

interface CardOperatorModalProps {
  isOpen: boolean
  operator: CardOperator | null
  isSaving: boolean
  error: string | null
  onClose: () => void
  onSubmit: (data: { name: string; description: string; isActive: boolean }) => Promise<void>
}

export function CardOperatorModal({
  isOpen,
  operator,
  isSaving,
  error,
  onClose,
  onSubmit,
}: CardOperatorModalProps) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [isActive, setIsActive] = useState(true)

  useEffect(() => {
    if (!isOpen) return
    setName(operator?.name ?? '')
    setDescription(operator?.description ?? '')
    setIsActive(operator?.isActive ?? true)
  }, [isOpen, operator])

  if (!isOpen) return null

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    await onSubmit({ name, description, isActive })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4 dark:border-slate-800">
          <h3 className="text-base font-bold text-gray-900 dark:text-white">
            {operator ? 'Editar Operadora de Cartão' : 'Nova Operadora de Cartão'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          <Input
            label="Nome da operadora *"
            placeholder="Ex.: Cielo, Stone, Rede, Getnet, PagSeguro, Mercado Pago"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-gray-700 dark:text-slate-300">
              Descrição (opcional)
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex.: Maquininha balcão, link de pagamento ou observações comerciais"
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div className="flex items-center justify-between rounded-lg border border-gray-200 bg-gray-50 px-3.5 py-2.5 dark:border-slate-700 dark:bg-slate-800/60">
            <div>
              <span className="block text-sm font-medium text-gray-900 dark:text-white">
                Operadora ativa
              </span>
              <span className="block text-xs text-gray-500 dark:text-slate-400">
                Operadoras inativas não podem receber novas taxas.
              </span>
            </div>
            <Switch checked={isActive} onCheckedChange={setIsActive} />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={onClose} disabled={isSaving}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? 'Salvando...' : operator ? 'Salvar alterações' : 'Cadastrar operadora'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
