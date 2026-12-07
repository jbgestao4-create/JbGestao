import { supabase } from '@app/config/supabase'
import { logger } from '@shared/lib/logger'
import type { ServiceResult, UUID } from '@shared/types/common'
import { validateNfeAccessKey } from '../domain/nfe-access-key'
import { parseNfePdf, parseNfeXml, type ParsedInvoiceData } from './nfe-parser.service'

function decodeBase64ToBytes(rawBase64: string): Uint8Array {
  const cleaned = rawBase64
    .replace(/^data:[^;]+;base64,/i, '')
    .replace(/\s+/g, '')
    .replace(/-/g, '+')
    .replace(/_/g, '/')
  const byteChars = atob(cleaned)
  const byteNumbers = new Uint8Array(byteChars.length)
  for (let i = 0; i < byteChars.length; i++) {
    byteNumbers[i] = byteChars.charCodeAt(i)
  }
  return byteNumbers
}

export type NfeImportStatus =
  | 'consulted'
  | 'awaiting_review'
  | 'imported'
  | 'cancelled'
  | 'error'

export interface NfeImportHistoryRecord {
  id: string
  organizationId: string
  accessKey: string
  invoiceNumber: string | null
  series: string | null
  supplierId: string | null
  supplierName: string | null
  supplierDocument: string | null
  issuedAt: string | null
  totalAmount: number
  provider: string | null
  status: NfeImportStatus
  xmlAvailable: boolean
  errorMessage: string | null
  importedAt: string | null
  createdAt: string
}

export interface FiscalConsultMetadata {
  accessKey: string
  invoiceNumber?: string
  series?: string
  issuedAt?: string
  totalAmount?: number
  status?: string
  protocol?: string
  supplierName?: string
  supplierDocument?: string
}

export type FiscalConsultResponse =
  | {
      outcome: 'found_xml'
      provider: string
      parsedData: ParsedInvoiceData
      xmlContent: string
      metadata: FiscalConsultMetadata
    }
  | {
      outcome: 'xml_unavailable'
      provider: string
      metadata: FiscalConsultMetadata
      message: string
      reason?: string
      pdfBase64?: string
    }
  | {
      outcome: 'already_imported'
      message: string
    }
  | {
      outcome: 'not_found'
      message: string
    }
  | {
      outcome: 'authorization_error'
      message: string
    }
  | {
      outcome: 'provider_not_configured'
      message: string
    }
  | {
      outcome: 'error'
      message: string
    }

interface NfeImportRow {
  id: string
  organization_id: string
  access_key: string
  invoice_number: string | null
  series: string | null
  supplier_id: string | null
  supplier_name: string | null
  supplier_document: string | null
  issued_at: string | null
  total_amount: string | number
  provider: string | null
  status: NfeImportStatus
  xml_available: boolean
  error_message: string | null
  imported_at: string | null
  created_at: string
}

export const fiscalInvoiceService = {
  async checkAlreadyImported(
    organizationId: UUID,
    rawAccessKey: string,
  ): Promise<ServiceResult<boolean>> {
    try {
      const normalizedKey = rawAccessKey.replace(/\D/g, '')
      if (!/^\d{44}$/.test(normalizedKey)) {
        return { success: true, data: false }
      }

      const { data, error } = await supabase
        .from('nfe_invoice_imports')
        .select('id')
        .eq('organization_id', organizationId)
        .eq('access_key', normalizedKey)
        .eq('status', 'imported')
        .limit(1)

      if (error) {
        logger.warn('Não foi possível verificar histórico de NF-e importadas', {
          error: error.message,
        })
        return { success: true, data: false }
      }

      return { success: true, data: data.length > 0 }
    } catch (error) {
      logger.error('Erro ao checar duplicidade de NF-e', error)
      return { success: true, data: false }
    }
  },

  async recordHistory(
    organizationId: UUID,
    params: {
      accessKey: string
      invoiceNumber?: string | null
      series?: string | null
      supplierId?: string | null
      supplierName?: string | null
      supplierDocument?: string | null
      issuedAt?: string | null
      totalAmount?: number
      provider?: string | null
      status: NfeImportStatus
      xmlAvailable: boolean
      errorMessage?: string | null
    },
  ): Promise<void> {
    try {
      const normalizedKey = params.accessKey.replace(/\D/g, '')
      if (!/^\d{44}$/.test(normalizedKey)) return

      const { data: authData } = await supabase.auth.getUser()
      const userId = authData.user?.id ?? null

      await supabase.from('nfe_invoice_imports').insert({
        organization_id: organizationId,
        access_key: normalizedKey,
        invoice_number: params.invoiceNumber || null,
        series: params.series || null,
        supplier_id: params.supplierId || null,
        supplier_name: params.supplierName || null,
        supplier_document: params.supplierDocument || null,
        issued_at: params.issuedAt || null,
        total_amount: params.totalAmount ?? 0,
        provider: params.provider || null,
        status: params.status,
        xml_available: params.xmlAvailable,
        error_message: params.errorMessage || null,
        imported_by: userId,
        imported_at: params.status === 'imported' ? new Date().toISOString() : null,
      })
    } catch (error) {
      logger.warn('Falha ao registrar histórico de NF-e', {
        error: error instanceof Error ? error.message : String(error),
      })
    }
  },

  async listImportHistory(
    organizationId: UUID,
    limit = 25,
  ): Promise<ServiceResult<NfeImportHistoryRecord[]>> {
    try {
      const { data, error } = await supabase
        .from('nfe_invoice_imports')
        .select('*')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false })
        .limit(limit)
        // eslint-disable-next-line @typescript-eslint/no-deprecated
        .returns<NfeImportRow[]>()

      if (error) {
        return { success: false, error: 'Não foi possível carregar o histórico de notas importadas.' }
      }

      return {
        success: true,
        data: data.map((row) => ({
          id: row.id,
          organizationId: row.organization_id,
          accessKey: row.access_key,
          invoiceNumber: row.invoice_number,
          series: row.series,
          supplierId: row.supplier_id,
          supplierName: row.supplier_name,
          supplierDocument: row.supplier_document,
          issuedAt: row.issued_at,
          totalAmount: Number(row.total_amount) || 0,
          provider: row.provider,
          status: row.status,
          xmlAvailable: row.xml_available,
          errorMessage: row.error_message,
          importedAt: row.imported_at,
          createdAt: row.created_at,
        })),
      }
    } catch (error) {
      logger.error('Erro ao listar histórico de importações NF-e', error)
      return { success: false, error: 'Erro inesperado ao carregar histórico de NF-e.' }
    }
  },

  async consultByAccessKey(
    organizationId: UUID,
    rawAccessKey: string,
  ): Promise<ServiceResult<FiscalConsultResponse>> {
    const validation = validateNfeAccessKey(rawAccessKey)
    if (!validation.valid) {
      return {
        success: false,
        error:
          validation.error ||
          'Chave de acesso inválida. Verifique o código de barras da nota fiscal e tente novamente.',
      }
    }

    const accessKey = validation.normalizedKey

    const dupCheck = await this.checkAlreadyImported(organizationId, accessKey)
    if (dupCheck.success && dupCheck.data) {
      return {
        success: true,
        data: {
          outcome: 'already_imported',
          message: 'Essa nota fiscal já foi utilizada em uma entrada de estoque.',
        },
      }
    }

    try {
      const { data: sessionData } = await supabase.auth.getSession()
      const jwt = sessionData.session?.access_token
      if (!jwt) {
        return {
          success: false,
          error: 'Sessão expirada. Faça login novamente para consultar a nota fiscal.',
        }
      }

      const response = await fetch('/api/nfe/consult', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${jwt}`,
        },
        body: JSON.stringify({
          organizationId,
          accessKey,
        }),
      })

      const payload = (await response.json().catch(() => ({}))) as {
        status?: string
        code?: string
        provider?: string
        xmlContent?: string
        pdfBase64?: string
        metadata?: FiscalConsultMetadata
        message?: string
        reason?: string
      }

      if (response.status === 409 || payload.code === 'ALREADY_IMPORTED') {
        return {
          success: true,
          data: {
            outcome: 'already_imported',
            message:
              payload.message || 'Essa nota fiscal já foi utilizada em uma entrada de estoque.',
          },
        }
      }

      if (response.status === 404 || payload.code === 'NOT_FOUND') {
        await this.recordHistory(organizationId, {
          accessKey,
          invoiceNumber: validation.invoiceNumber,
          series: validation.series,
          supplierDocument: validation.cnpj,
          provider: payload.provider || null,
          status: 'error',
          xmlAvailable: false,
          errorMessage: 'Nota fiscal não encontrada na consulta.',
        })
        return {
          success: true,
          data: {
            outcome: 'not_found',
            message:
              payload.message || 'Não encontramos uma nota fiscal para essa chave de acesso.',
          },
        }
      }

      if (response.status === 403 || payload.code === 'AUTHORIZATION_ERROR') {
        return {
          success: true,
          data: {
            outcome: 'authorization_error',
            message:
              payload.message ||
              'Não foi possível acessar o documento fiscal. Verifique as permissões e autorizações necessárias para consultar essa NF-e.',
          },
        }
      }

      if (response.status === 503 || payload.code === 'PROVIDER_NOT_CONFIGURED') {
        return {
          success: true,
          data: {
            outcome: 'provider_not_configured',
            message:
              payload.message ||
              'Provedor fiscal não configurado no servidor. Você pode importar o arquivo XML manualmente.',
          },
        }
      }

      if (!response.ok) {
        return {
          success: true,
          data: {
            outcome: 'error',
            message:
              payload.message ||
              'Não foi possível consultar a nota fiscal neste momento. Tente novamente mais tarde.',
          },
        }
      }

      if (payload.status === 'xml_unavailable' && payload.metadata) {
        if (payload.pdfBase64) {
          try {
            const pdfBytes = decodeBase64ToBytes(payload.pdfBase64)
            const pdfFile = new File(
              [pdfBytes.buffer as ArrayBuffer],
              `DANFE-${accessKey}.pdf`,
              { type: 'application/pdf' },
            )
            const parsedPdf = await parseNfePdf(pdfFile)
            if (parsedPdf.items.length > 0) {
              const normalizedParsed: ParsedInvoiceData = {
                ...parsedPdf,
                accessKey: parsedPdf.accessKey || accessKey,
                invoiceNumber:
                  parsedPdf.invoiceNumber && parsedPdf.invoiceNumber !== '0'
                    ? parsedPdf.invoiceNumber
                    : payload.metadata.invoiceNumber || validation.invoiceNumber,
                series:
                  parsedPdf.series || payload.metadata.series || validation.series,
                supplier: {
                  ...parsedPdf.supplier,
                  document:
                    parsedPdf.supplier.document ||
                    payload.metadata.supplierDocument ||
                    validation.cnpj,
                },
              }

              await this.recordHistory(organizationId, {
                accessKey,
                invoiceNumber: normalizedParsed.invoiceNumber,
                series: normalizedParsed.series,
                supplierName: normalizedParsed.supplier.name || null,
                supplierDocument: normalizedParsed.supplier.document || validation.cnpj,
                issuedAt: normalizedParsed.issuedAt || payload.metadata.issuedAt || null,
                totalAmount: normalizedParsed.invoiceTotal ?? payload.metadata.totalAmount ?? 0,
                provider: payload.provider || 'consulta_danfe',
                status: 'consulted',
                xmlAvailable: false,
              })

              return {
                success: true,
                data: {
                  outcome: 'found_xml',
                  provider: payload.provider || 'consulta_danfe',
                  parsedData: normalizedParsed,
                  xmlContent: '',
                  metadata: {
                    ...payload.metadata,
                    invoiceNumber: normalizedParsed.invoiceNumber,
                    series: normalizedParsed.series,
                    supplierName: normalizedParsed.supplier.name,
                    supplierDocument: normalizedParsed.supplier.document,
                    totalAmount: normalizedParsed.invoiceTotal,
                  },
                },
              }
            }
          } catch (pdfParseErr) {
            logger.warn('Falha ao extrair itens do DANFE em PDF, exibindo opção manual', {
              error: String(pdfParseErr),
            })
          }
        }

        await this.recordHistory(organizationId, {
          accessKey,
          invoiceNumber: payload.metadata.invoiceNumber || validation.invoiceNumber,
          series: payload.metadata.series || validation.series,
          supplierName: payload.metadata.supplierName || null,
          supplierDocument: payload.metadata.supplierDocument || validation.cnpj,
          issuedAt: payload.metadata.issuedAt || null,
          totalAmount: payload.metadata.totalAmount ?? 0,
          provider: payload.provider || null,
          status: 'consulted',
          xmlAvailable: false,
          errorMessage: payload.reason || null,
        })
        return {
          success: true,
          data: {
            outcome: 'xml_unavailable',
            provider: payload.provider || 'focus_nfe',
            metadata: payload.metadata,
            pdfBase64: payload.pdfBase64,
            message:
              payload.message ||
              'A nota foi identificada, mas o XML completo não está disponível para consulta. Você pode importar o arquivo XML manualmente.',
            reason: payload.reason,
          },
        }
      }

      if (payload.status === 'found_xml' && payload.xmlContent) {
        const parsedData = await parseNfeXml(payload.xmlContent)
        const normalizedParsed: ParsedInvoiceData = {
          ...parsedData,
          accessKey: parsedData.accessKey || accessKey,
        }

        await this.recordHistory(organizationId, {
          accessKey,
          invoiceNumber: normalizedParsed.invoiceNumber,
          series: normalizedParsed.series,
          supplierName: normalizedParsed.supplier.name,
          supplierDocument: normalizedParsed.supplier.document,
          issuedAt: normalizedParsed.issuedAt,
          totalAmount: normalizedParsed.invoiceTotal,
          provider: payload.provider || null,
          status: 'awaiting_review',
          xmlAvailable: true,
        })

        return {
          success: true,
          data: {
            outcome: 'found_xml',
            provider: payload.provider || 'focus_nfe',
            parsedData: normalizedParsed,
            xmlContent: payload.xmlContent,
            metadata: payload.metadata || { accessKey },
          },
        }
      }

      return {
        success: true,
        data: {
          outcome: 'error',
          message: 'Não foi possível consultar a nota fiscal neste momento. Tente novamente mais tarde.',
        },
      }
    } catch (error) {
      logger.error('Erro ao consultar NF-e por chave de acesso', error)
      return {
        success: true,
        data: {
          outcome: 'error',
          message: 'Não foi possível consultar a nota fiscal neste momento. Tente novamente mais tarde.',
        },
      }
    }
  },
}
