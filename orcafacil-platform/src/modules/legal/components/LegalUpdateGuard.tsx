import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ExternalLink, ShieldCheck } from 'lucide-react'
import { useAuth } from '@modules/auth/context/AuthContext'
import { useOrganization } from '@modules/organizations/context/OrganizationContext'
import { Button } from '@shared/components/ui/Button'
import {
  legalComplianceService,
  type PendingLegalUpdate,
} from '../services/legal-compliance.service'
import { legalConfig } from '@shared/config/legal'

export function LegalUpdateGuard() {
  const { user } = useAuth()
  const { currentOrganization } = useOrganization()

  const [pendingDocs, setPendingDocs] = useState<PendingLegalUpdate[]>([])
  const [isAgreed, setIsAgreed] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    if (!user?.id) {
      setPendingDocs([])
      return
    }

    let isMounted = true
    void legalComplianceService
      .checkPendingLegalUpdates(user.id)
      .then((pending) => {
        if (isMounted) {
          setPendingDocs(pending)
          setIsAgreed(false)
          setErrorMessage(null)
        }
      })
      .catch(() => {
        if (isMounted) {
          setPendingDocs([])
        }
      })

    return () => {
      isMounted = false
    }
  }, [user?.id])

  if (!user?.id || pendingDocs.length === 0) {
    return null
  }

  const handleConfirm = async () => {
    if (!isAgreed || !user?.id) return
    setIsSubmitting(true)
    setErrorMessage(null)

    const result = await legalComplianceService.recordLegalAcceptances({
      userId: user.id,
      organizationId: currentOrganization?.id ?? null,
      slugs: pendingDocs.map((d) => d.slug),
      acceptanceMethod: 'modal_update',
    })

    setIsSubmitting(false)
    if (!result.success) {
      setErrorMessage(
        result.error || 'Não foi possível registrar seu aceite no momento. Tente novamente.',
      )
      return
    }

    setPendingDocs([])
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-update-guard-title"
      className="fixed inset-0 z-[72] flex items-center justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900 space-y-4">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-blue-50 p-2.5 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400 shrink-0">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <h2
              id="legal-update-guard-title"
              className="text-base sm:text-lg font-bold text-slate-900 dark:text-white"
            >
              Atualização dos Documentos Legais — {legalConfig.platformName}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Para continuar acessando o painel com segurança jurídica (LGPD), revise e confirme o
              aceite das versões vigentes abaixo.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-700 dark:bg-slate-800/60 space-y-2">
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            Documentos pendentes de aceite:
          </p>
          <ul className="space-y-1.5 text-xs">
            {pendingDocs.map((doc) => (
              <li key={doc.slug} className="flex items-center justify-between gap-2">
                <span className="text-slate-700 dark:text-slate-300">
                  • <strong>{doc.title}</strong> (v{doc.requiredVersion})
                </span>
                <Link
                  to={doc.route}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline shrink-0"
                >
                  Ler documento
                  <ExternalLink className="h-3 w-3" />
                </Link>
              </li>
            ))}
          </ul>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700"
          >
            {errorMessage}
          </div>
        )}

        <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 p-3 text-xs text-slate-700 dark:border-slate-700 dark:text-slate-200 cursor-pointer">
          <input
            type="checkbox"
            checked={isAgreed}
            onChange={(e) => setIsAgreed(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-blue-600 cursor-pointer"
          />
          <span className="leading-relaxed">
            Li e concordo integralmente com as versões atualizadas dos documentos acima (Termos de
            Uso, Política de Privacidade e Acordo de Processamento de Dados — DPA).
          </span>
        </label>

        <div className="flex justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
          <Button
            type="button"
            onClick={() => void handleConfirm()}
            disabled={!isAgreed || isSubmitting}
            isLoading={isSubmitting}
          >
            Confirmar Aceite e Continuar
          </Button>
        </div>
      </div>
    </div>
  )
}
