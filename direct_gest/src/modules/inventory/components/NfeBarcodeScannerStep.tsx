import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  Barcode,
  CheckCircle2,
  FileText,
  FileUp,
  Loader2,
  RotateCcw,
} from 'lucide-react'
import { Button } from '@shared/components/ui/Button'
import type { UUID } from '@shared/types/common'
import {
  extractNfeAccessKeyDigits,
  normalizeNfeAccessKey,
  validateNfeAccessKey,
} from '../domain/nfe-access-key'
import {
  fiscalInvoiceService,
  type FiscalConsultMetadata,
} from '../services/fiscal-invoice.service'
import type { ParsedInvoiceData } from '../services/nfe-parser.service'

export type BarcodeScannerUiState =
  | 'awaiting'
  | 'key_identified'
  | 'validating'
  | 'consulting'
  | 'found'
  | 'not_found'
  | 'provider_error'
  | 'xml_unavailable'
  | 'already_imported'

interface NfeBarcodeScannerStepProps {
  organizationId?: UUID
  initialKey?: string
  onBack: () => void
  onInvoiceLoaded: (data: ParsedInvoiceData) => void
  onFallbackToManualXml: (preservedAccessKey: string) => void
}

const STATE_LABELS: Record<BarcodeScannerUiState, string> = {
  awaiting: 'Aguardando leitura do código de barras',
  key_identified: 'Chave de 44 dígitos identificada',
  validating: 'Validando chave de acesso...',
  consulting: 'Consultando nota fiscal no provedor...',
  found: 'Nota fiscal localizada',
  not_found: 'Nota fiscal não encontrada',
  provider_error: 'Erro na comunicação com o provedor',
  xml_unavailable: 'XML indisponível para download automático',
  already_imported: 'Nota fiscal já importada',
}

export function NfeBarcodeScannerStep({
  organizationId,
  initialKey = '',
  onBack,
  onInvoiceLoaded,
  onFallbackToManualXml,
}: NfeBarcodeScannerStepProps) {
  const [accessKey, setAccessKey] = useState(() => normalizeNfeAccessKey(initialKey).slice(0, 44))
  const [uiState, setUiState] = useState<BarcodeScannerUiState>(() =>
    normalizeNfeAccessKey(initialKey).length === 44 ? 'key_identified' : 'awaiting',
  )
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null)
  const [partialMetadata, setPartialMetadata] = useState<FiscalConsultMetadata | null>(null)
  const [danfePdfBase64, setDanfePdfBase64] = useState<string | null>(null)

  const inputRef = useRef<HTMLInputElement | null>(null)
  const inFlightRef = useRef(false)
  const lastConsultedKeyRef = useRef<string | null>(null)
  const accessKeyRef = useRef(accessKey)

  useEffect(() => {
    accessKeyRef.current = accessKey
  }, [accessKey])

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  const runConsultation = async (rawKey: string) => {
    const cleanKey = normalizeNfeAccessKey(rawKey).slice(0, 44)
    if (inFlightRef.current) return
    if (!organizationId) {
      setUiState('provider_error')
      setFeedbackMessage('Selecione uma empresa antes de consultar a nota fiscal.')
      return
    }

    inFlightRef.current = true
    setUiState('validating')
    setFeedbackMessage(null)
    setPartialMetadata(null)
    setDanfePdfBase64(null)

    const validation = validateNfeAccessKey(cleanKey)
    if (!validation.valid) {
      inFlightRef.current = false
      setUiState('awaiting')
      setFeedbackMessage(
        validation.error ||
          'Chave de acesso inválida. Verifique o código de barras da nota fiscal e tente novamente.',
      )
      return
    }

    lastConsultedKeyRef.current = cleanKey
    setUiState('consulting')

    try {
      const result = await fiscalInvoiceService.consultByAccessKey(organizationId, cleanKey)
      if (!result.success) {
        setUiState('provider_error')
        setFeedbackMessage(result.error)
        return
      }

      const data = result.data
      if (data.outcome === 'found_xml') {
        setUiState('found')
        onInvoiceLoaded(data.parsedData)
        return
      }

      if (data.outcome === 'already_imported') {
        setUiState('already_imported')
        setFeedbackMessage(data.message)
        return
      }

      if (data.outcome === 'not_found') {
        setUiState('not_found')
        setFeedbackMessage(data.message)
        return
      }

      if (data.outcome === 'xml_unavailable') {
        setUiState('xml_unavailable')
        setPartialMetadata(data.metadata)
        setDanfePdfBase64(data.pdfBase64 || null)
        setFeedbackMessage(data.message)
        return
      }

      if (data.outcome === 'authorization_error' || data.outcome === 'provider_not_configured') {
        setUiState('provider_error')
        setFeedbackMessage(data.message)
        return
      }

      setUiState('provider_error')
      setFeedbackMessage(data.message)
    } finally {
      inFlightRef.current = false
      requestAnimationFrame(() => {
        inputRef.current?.focus()
      })
    }
  }

  const handleChange = (rawValue: string) => {
    const rawDigits = normalizeNfeAccessKey(rawValue)
    const isStartingNewScanAfterFullKey =
      accessKey.length === 44 &&
      rawDigits.length === 45 &&
      rawDigits.startsWith(accessKey) &&
      (lastConsultedKeyRef.current === accessKey ||
        feedbackMessage !== null ||
        uiState !== 'awaiting')

    const digitsOnly = isStartingNewScanAfterFullKey
      ? rawDigits.slice(44)
      : extractNfeAccessKeyDigits(rawValue)

    setAccessKey(digitsOnly)
    setFeedbackMessage(null)
    setPartialMetadata(null)
    setDanfePdfBase64(null)

    if (digitsOnly.length < 44) {
      lastConsultedKeyRef.current = null
      setUiState('awaiting')
      return
    }

    setUiState('key_identified')
    if (!inFlightRef.current && lastConsultedKeyRef.current !== digitsOnly) {
      void runConsultation(digitsOnly)
    }
  }

  const handlePaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const pastedText = event.clipboardData.getData('text')
    if (!pastedText) return

    const extracted = extractNfeAccessKeyDigits(pastedText)
    if (extracted.length === 44) {
      event.preventDefault()
      handleChange(extracted)
    }
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter' && event.key !== 'Tab') return
    if (event.key === 'Tab' && accessKey.length < 44) return

    event.preventDefault()
    event.stopPropagation()

    if (inFlightRef.current) return
    // Prevent duplicate consultation when the USB scanner sends ENTER/TAB right after 44 digits
    if (accessKey.length === 44 && lastConsultedKeyRef.current === accessKey) {
      return
    }
    void runConsultation(accessKey)
  }

  const handleClearForNextScan = () => {
    setAccessKey('')
    setUiState('awaiting')
    setFeedbackMessage(null)
    setPartialMetadata(null)
    setDanfePdfBase64(null)
    lastConsultedKeyRef.current = null
    inputRef.current?.focus()
  }

  const isBusy = uiState === 'validating' || uiState === 'consulting'

  const handleChangeRef = useRef(handleChange)

  useEffect(() => {
    handleChangeRef.current = handleChange
  })

  useEffect(() => {
    const handleWindowKeyDown = (event: globalThis.KeyboardEvent) => {
      if (isBusy || inFlightRef.current) return
      if (event.ctrlKey || event.metaKey || event.altKey) return
      if (!/^\d$/.test(event.key)) return

      const active = document.activeElement as HTMLElement | null
      if (active === inputRef.current) return
      if (
        active &&
        (active.tagName === 'INPUT' ||
          active.tagName === 'TEXTAREA' ||
          active.tagName === 'SELECT' ||
          active.isContentEditable)
      ) {
        return
      }

      event.preventDefault()
      inputRef.current?.focus()
      const base = accessKeyRef.current.length === 44 ? '' : accessKeyRef.current
      handleChangeRef.current(`${base}${event.key}`)
    }

    window.addEventListener('keydown', handleWindowKeyDown)
    return () => {
      window.removeEventListener('keydown', handleWindowKeyDown)
    }
  }, [isBusy])

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-gray-900">Importar Nota Fiscal</h3>
          <p className="mt-1 text-xs text-gray-600">
            Leia o código de barras localizado no DANFE para buscar automaticamente os dados da nota fiscal.
          </p>
        </div>
        <button
          type="button"
          onClick={onBack}
          disabled={isBusy}
          className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Voltar
        </button>
      </div>

      <div className="rounded-2xl border border-gray-200 bg-gray-50/75 p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="nfe-barcode-access-key"
            className="text-sm font-semibold text-gray-900"
          >
            Leia ou digite a chave de acesso da NF-e
          </label>
          <span className="rounded-md bg-white px-2 py-0.5 font-mono text-xs font-semibold text-gray-600 border border-gray-200">
            {accessKey.length}/44 dígitos
          </span>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Barcode
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              id="nfe-barcode-access-key"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={accessKey}
              onChange={(event) => {
                handleChange(event.target.value)
              }}
              onPaste={handlePaste}
              onKeyDown={handleKeyDown}
              disabled={isBusy}
              placeholder="Aguardando leitura do código de barras..."
              className="w-full rounded-xl border border-gray-300 bg-white py-2.5 pl-9 pr-3 font-mono text-sm tracking-wider text-gray-900 placeholder:font-sans placeholder:tracking-normal placeholder:text-gray-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:bg-gray-100"
            />
          </div>
          <Button
            type="button"
            onClick={() => {
              void runConsultation(accessKey)
            }}
            disabled={isBusy || accessKey.length === 0}
            className="shrink-0 gap-1.5"
          >
            {isBusy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Consultando...
              </>
            ) : (
              'Consultar Nota Fiscal'
            )}
          </Button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-gray-600">
            {isBusy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" aria-hidden="true" />
            ) : uiState === 'found' || uiState === 'key_identified' ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
            ) : (
              <span className="h-2 w-2 rounded-full bg-blue-500" aria-hidden="true" />
            )}
            <span>{STATE_LABELS[uiState]}</span>
          </div>

          {accessKey.length > 0 && !isBusy && (
            <button
              type="button"
              onClick={handleClearForNextScan}
              className="inline-flex items-center gap-1 text-xs font-medium text-gray-600 hover:text-gray-900 underline"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Limpar para nova leitura
            </button>
          )}
        </div>
      </div>

      {feedbackMessage && (
        <div
          role="alert"
          className={`rounded-xl border p-4 text-xs space-y-3 ${
            uiState === 'xml_unavailable'
              ? 'border-amber-200 bg-amber-50 text-amber-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold">{feedbackMessage}</p>
              {partialMetadata && (
                <p className="text-[11px] opacity-90">
                  {partialMetadata.invoiceNumber ? `NF-e nº ${partialMetadata.invoiceNumber}` : ''}
                  {partialMetadata.supplierName ? ` · Emitente: ${partialMetadata.supplierName}` : ''}
                </p>
              )}
            </div>
          </div>

          {(uiState === 'xml_unavailable' || uiState === 'provider_error') && (
            <div className="flex flex-wrap items-center gap-2 pl-6">
              {danfePdfBase64 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    try {
                      const cleaned = danfePdfBase64
                        .replace(/^data:[^;]+;base64,/i, '')
                        .replace(/\s+/g, '')
                        .replace(/-/g, '+')
                        .replace(/_/g, '/')
                      const byteChars = atob(cleaned)
                      const byteNumbers = new Uint8Array(byteChars.length)
                      for (let i = 0; i < byteChars.length; i++) {
                        byteNumbers[i] = byteChars.charCodeAt(i)
                      }
                      const blob = new Blob([byteNumbers.buffer as ArrayBuffer], {
                        type: 'application/pdf',
                      })
                      const url = URL.createObjectURL(blob)
                      const link = document.createElement('a')
                      link.href = url
                      link.download = `DANFE-${partialMetadata?.invoiceNumber || accessKey}.pdf`
                      document.body.appendChild(link)
                      link.click()
                      link.remove()
                      setTimeout(() => URL.revokeObjectURL(url), 10000)
                    } catch (err) {
                      console.error('Erro ao baixar DANFE PDF:', err)
                      alert('Não foi possível decodificar o PDF retornado pelo provedor.')
                    }
                  }}
                  className="gap-1.5 bg-white"
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  Baixar DANFE (PDF)
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  onFallbackToManualXml(accessKey)
                }}
                className="gap-1.5 bg-white"
              >
                <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
                Importar XML manualmente
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
