import { supabase } from '@app/config/supabase'
import { logger } from '@shared/lib/logger'
import type { InventoryItem, ServiceResult, UUID } from '@shared/types/common'
import { supplierService } from '@modules/suppliers/services/supplier.service'
import { supplierInvoiceService } from '@modules/suppliers/services/supplier-invoice.service'
import { inventoryService } from './inventory.service'
import { fiscalInvoiceService } from './fiscal-invoice.service'
import type { ParsedInvoiceData, ParsedInvoiceItem } from './nfe-parser.service'

export interface InvoiceImportResult {
  supplierId: string
  supplierName: string
  isNewSupplier: boolean
  invoiceAttached: boolean
  totalItems: number
  completedCount: number
  awaitingCount: number
  createdItemIds: string[]
}

export function areCodesMatching(
  codeA: string | null | undefined,
  codeB: string | null | undefined,
): boolean {
  if (!codeA || !codeB) return false
  const cleanA = codeA.trim().toLowerCase().replace(/^#+/, '')
  const cleanB = codeB.trim().toLowerCase().replace(/^#+/, '')
  if (!cleanA || !cleanB) return false

  // Ignore invalid / placeholder barcodes
  if (
    cleanA === 'sem gtin' ||
    cleanA === 'semgtin' ||
    cleanA === '0' ||
    cleanB === 'sem gtin' ||
    cleanB === 'semgtin' ||
    cleanB === '0'
  ) {
    return false
  }

  // Exact match
  if (cleanA === cleanB) return true

  // Numeric comparison without leading zeros (e.g. 000000000016005166 vs 16005166)
  const noZerosA = cleanA.replace(/^0+/, '')
  const noZerosB = cleanB.replace(/^0+/, '')
  if (noZerosA && noZerosB && noZerosA === noZerosB) return true

  return false
}

export function normalizeProductName(name: string | null | undefined): string {
  if (!name) return ''
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export interface InvoiceItemMatchResult {
  item?: InventoryItem
  confidence:
    | 'manual'
    | 'ean'
    | 'barcode'
    | 'supplier_code'
    | 'internal_code'
    | 'name_suggestion'
    | 'none'
  isAmbiguous: boolean
  candidates: InventoryItem[]
}

export function findInvoiceItemMatch(
  item: Pick<
    ParsedInvoiceItem,
    'existingItemId' | 'invoiceProductCode' | 'barcode' | 'code' | 'name'
  >,
  existingItems: InventoryItem[],
  options?: { supplierId?: string },
): InvoiceItemMatchResult {
  if (item.existingItemId) {
    const byId = existingItems.find((e) => e.id === item.existingItemId)
    if (byId) {
      return { item: byId, confidence: 'manual', isAmbiguous: false, candidates: [byId] }
    }
  }

  const incomingBarcode = item.barcode?.trim() || ''
  const incomingSupplierCode = item.invoiceProductCode?.trim() || ''

  // 1. EAN/GTIN
  if (incomingBarcode) {
    const gtinMatches = existingItems.filter((e) => areCodesMatching(incomingBarcode, e.gtin))
    if (gtinMatches.length === 1) {
      return {
        item: gtinMatches[0],
        confidence: 'ean',
        isAmbiguous: false,
        candidates: gtinMatches,
      }
    }
    if (gtinMatches.length > 1) {
      return { confidence: 'ean', isAmbiguous: true, candidates: gtinMatches }
    }

    // 2. Código de barras cadastrado
    const barcodeMatches = existingItems.filter((e) =>
      areCodesMatching(incomingBarcode, e.barcode),
    )
    if (barcodeMatches.length === 1) {
      return {
        item: barcodeMatches[0],
        confidence: 'barcode',
        isAmbiguous: false,
        candidates: barcodeMatches,
      }
    }
    if (barcodeMatches.length > 1) {
      return { confidence: 'barcode', isAmbiguous: true, candidates: barcodeMatches }
    }
  }

  // 3. Código do produto no fornecedor (priorizando associação prévia do fornecedor)
  if (incomingSupplierCode) {
    if (options?.supplierId) {
      const bySpecificSupplier = existingItems.filter((e) => {
        const linked = (e.suppliers || []).some(
          (s) =>
            s.supplierId === options.supplierId &&
            areCodesMatching(incomingSupplierCode, s.supplierProductCode),
        )
        const primaryMatch =
          e.supplierId === options.supplierId &&
          areCodesMatching(incomingSupplierCode, e.supplierProductCode)
        return linked || primaryMatch
      })
      if (bySpecificSupplier.length === 1) {
        return {
          item: bySpecificSupplier[0],
          confidence: 'supplier_code',
          isAmbiguous: false,
          candidates: bySpecificSupplier,
        }
      }
      if (bySpecificSupplier.length > 1) {
        return {
          confidence: 'supplier_code',
          isAmbiguous: true,
          candidates: bySpecificSupplier,
        }
      }
    }

    const byAnySupplierCode = existingItems.filter((e) => {
      const codes = [
        e.supplierProductCode,
        e.attributes?.nfe_product_code,
        ...(e.suppliers || []).map((s) => s.supplierProductCode),
      ]
      return codes.some((c) => areCodesMatching(incomingSupplierCode, c))
    })
    if (byAnySupplierCode.length === 1) {
      return {
        item: byAnySupplierCode[0],
        confidence: 'supplier_code',
        isAmbiguous: false,
        candidates: byAnySupplierCode,
      }
    }
    if (byAnySupplierCode.length > 1) {
      return {
        confidence: 'supplier_code',
        isAmbiguous: true,
        candidates: byAnySupplierCode,
      }
    }
  }

  // 4. Código interno / SKU / Referência fiscal
  const candidateInternal = [
    incomingSupplierCode,
    item.code && item.code.length > 2 && !/^\d{1,2}$/.test(item.code) ? item.code : undefined,
  ].filter((c): c is string => Boolean(c && c.trim()))

  if (candidateInternal.length > 0) {
    const byInternal = existingItems.filter((e) => {
      const codes = [e.sku, e.fiscalProductCode, e.manufacturerReference]
      return candidateInternal.some((cand) => codes.some((c) => areCodesMatching(cand, c)))
    })
    if (byInternal.length === 1) {
      return {
        item: byInternal[0],
        confidence: 'internal_code',
        isAmbiguous: false,
        candidates: byInternal,
      }
    }
    if (byInternal.length > 1) {
      return { confidence: 'internal_code', isAmbiguous: true, candidates: byInternal }
    }
  }

  // 5. Sugestão por descrição normalizada (não vincula automaticamente se houver dúvida)
  const normItemName = normalizeProductName(item.name)
  if (normItemName.length >= 3) {
    const byName = existingItems.filter(
      (e) => normalizeProductName(e.name) === normItemName,
    )
    if (byName.length > 0) {
      return {
        item: byName.length === 1 ? byName[0] : undefined,
        confidence: 'name_suggestion',
        isAmbiguous: true,
        candidates: byName,
      }
    }
  }

  return { confidence: 'none', isAmbiguous: false, candidates: [] }
}

export function findMatchingInventoryItem(
  item: Pick<
    ParsedInvoiceItem,
    'existingItemId' | 'invoiceProductCode' | 'barcode' | 'code' | 'name'
  >,
  existingItems: InventoryItem[],
): InventoryItem | undefined {
  if (item.existingItemId) {
    const byId = existingItems.find((e) => e.id === item.existingItemId)
    if (byId) return byId
  }

  // Candidate codes from invoice
  const candidateCodes: string[] = [
    item.invoiceProductCode,
    item.barcode,
    item.code && item.code.length > 2 && !/^\d{1,2}$/.test(item.code) ? item.code : undefined,
  ].filter((c): c is string => Boolean(c && c.trim()))

  if (candidateCodes.length > 0) {
    const byCode = existingItems.find((e) => {
      const existingCodes: (string | null | undefined)[] = [
        e.sku,
        e.barcode,
        e.gtin,
        e.supplierProductCode,
        e.fiscalProductCode,
        e.manufacturerReference,
        e.attributes?.nfe_product_code,
        ...(e.suppliers || []).map((s) => s.supplierProductCode),
      ]

      return candidateCodes.some((cand) =>
        existingCodes.some((exist) => areCodesMatching(cand, exist)),
      )
    })

    if (byCode) return byCode
  }

  // Fallback: match by normalized name (ignoring accents, punctuation, extra spaces)
  const normItemName = normalizeProductName(item.name)
  if (normItemName.length >= 3) {
    const byName = existingItems.find(
      (e) => normalizeProductName(e.name) === normItemName,
    )
    if (byName) return byName
  }

  return undefined
}

export const invoiceImportService = {
  async importInvoice(
    organizationId: UUID,
    parsedData: ParsedInvoiceData,
    file?: File,
  ): Promise<ServiceResult<InvoiceImportResult>> {
    const cleanAccessKey = parsedData.accessKey?.replace(/\D/g, '') || ''
    const hasValidAccessKey = /^\d{44}$/.test(cleanAccessKey)

    try {
      if (hasValidAccessKey) {
        const dupRes = await fiscalInvoiceService.checkAlreadyImported(
          organizationId,
          cleanAccessKey,
        )
        if (dupRes.success && dupRes.data) {
          return {
            success: false,
            error: 'Essa nota fiscal já foi utilizada em uma entrada de estoque.',
          }
        }
      }

      // 1. Identificar ou Cadastrar Fornecedor
      const cleanDoc = parsedData.supplier.document.replace(/\D/g, '')
      let supplierId = ''
      let isNewSupplier = false

      if (cleanDoc) {
        const { data: existingByDoc, error: docError } = await supabase
          .from('suppliers')
          .select('id, name')
          .eq('organization_id', organizationId)
          .eq('document', cleanDoc)
          .maybeSingle()

        if (!docError && existingByDoc) {
          supplierId = existingByDoc.id
        }
      }

      if (!supplierId && parsedData.supplier.name) {
        const { data: existingByName, error: nameError } = await supabase
          .from('suppliers')
          .select('id, name')
          .eq('organization_id', organizationId)
          .ilike('name', parsedData.supplier.name)
          .maybeSingle()

        if (!nameError && existingByName) {
          supplierId = existingByName.id
        }
      }

      if (!supplierId) {
        // Cadastrar novo fornecedor
        const createSupplierResult = await supplierService.create(organizationId, {
          name: parsedData.supplier.name || 'Fornecedor da Nota',
          document: cleanDoc,
          contactName: parsedData.supplier.tradeName || '',
          phone: parsedData.supplier.phone || '',
          email: parsedData.supplier.email || '',
          address: parsedData.supplier.address || '',
          notes: `Cadastrado automaticamente via importação de NF-e nº ${parsedData.invoiceNumber} em ${new Date().toLocaleDateString('pt-BR')}`,
        })

        if (!createSupplierResult.success) {
          logger.error('Falha ao cadastrar fornecedor da nota', createSupplierResult.error)
          return {
            success: false,
            error: `Não foi possível cadastrar o fornecedor: ${createSupplierResult.error}`,
          }
        }

        supplierId = createSupplierResult.data.id
        isNewSupplier = true
      }

      // 2. Anexar Nota Fiscal ao Fornecedor
      let invoiceAttached = false
      if (file && supplierId) {
        try {
          const uploadRes = await supplierInvoiceService.upload(organizationId, supplierId, {
            file,
            invoiceNumber: parsedData.invoiceNumber,
            receivedAt: parsedData.issuedAt || new Date().toISOString().slice(0, 10),
          })
          if (uploadRes.success) {
            invoiceAttached = true
          } else {
            logger.warn('Nota fiscal não pôde ser salva no storage, continuando cadastro:', {
              error: uploadRes.error,
            })
          }
        } catch (uploadErr) {
          logger.warn('Exceção ao anexar nota fiscal:', { error: String(uploadErr) })
        }
      }

      // 3. Cadastrar ou Somar os Materiais no Estoque
      const createdItemIds: string[] = []
      let completedCount = 0
      let awaitingCount = 0

      const existingListRes = await inventoryService.list(organizationId)
      const existingItems: InventoryItem[] = existingListRes.success ? [...existingListRes.data] : []

      for (const item of parsedData.items) {
        const existingItem = findMatchingInventoryItem(item, existingItems)

        if (existingItem) {
          const previousQty = Number(existingItem.quantityOnHand) || 0
          const addedQty = Number(item.quantity) || 0
          const newQty = previousQty + addedQty

          const effectiveSalePrice =
            Number(item.salePrice) > 0
              ? Number(item.salePrice)
              : Number(existingItem.unitPrice) || 0
          const isCompleted =
            effectiveSalePrice > 0 &&
            (existingItem.name || item.name).trim().length >= 2 &&
            Boolean(existingItem.unit || item.unit)
          const status = isCompleted ? 'completed' : 'awaiting_information'
          const pendingFields = isCompleted ? [] : ['Preço de venda']

          if (isCompleted) {
            completedCount++
          } else {
            awaitingCount++
          }

          const mergedAttributes: Record<string, string> = {
            ...(existingItem.attributes || {}),
            registration_status: status,
            pending_fields: JSON.stringify(pendingFields),
            imported_from_nfe: 'true',
            nfe_number: parsedData.invoiceNumber,
            nfe_series: parsedData.series,
            nfe_access_key: parsedData.accessKey,
            supplier_name: parsedData.supplier.name,
            ...(item.invoiceProductCode ? { nfe_product_code: item.invoiceProductCode } : {}),
          }

          const { error: updateErr } = await supabase
            .from('inventory_items')
            .update({
              quantity_on_hand: String(newQty),
              purchase_price: String(item.unitCost || existingItem.purchasePrice || '0.00'),
              last_purchase_price: String(item.unitCost || existingItem.purchasePrice || '0.00'),
              last_purchase_at: new Date().toISOString(),
              unit_price: String(effectiveSalePrice || '0.00'),
              can_sell: isCompleted ? true : existingItem.canSell,
              supplier_id: supplierId || existingItem.supplierId || null,
              supplier_product_code:
                item.invoiceProductCode || existingItem.supplierProductCode || null,
              fiscal_product_code:
                item.invoiceProductCode || existingItem.fiscalProductCode || null,
              barcode: existingItem.barcode || item.barcode || null,
              gtin: existingItem.gtin || item.barcode || null,
              fiscal_ncm: existingItem.fiscalNcm || item.ncm || null,
              attributes: mergedAttributes,
              updated_at: new Date().toISOString(),
            })
            .eq('organization_id', organizationId)
            .eq('id', existingItem.id)

          if (!updateErr) {
            createdItemIds.push(existingItem.id)
            existingItem.quantityOnHand = String(newQty)
            existingItem.unitPrice = String(effectiveSalePrice || '0.00')
            if (item.invoiceProductCode) {
              existingItem.supplierProductCode = item.invoiceProductCode
              existingItem.fiscalProductCode = item.invoiceProductCode
            }

            if (addedQty > 0) {
              await supabase.from('inventory_movements').insert({
                organization_id: organizationId,
                inventory_item_id: existingItem.id,
                movement_type: 'entry',
                quantity: String(addedQty),
                unit_price: String(item.unitCost || '0.00'),
                document_reference: `NF-e nº ${parsedData.invoiceNumber}`,
                reason: `Entrada complementar por importação de NF-e (Fornecedor: ${parsedData.supplier.name})`,
                balance_before: String(previousQty),
                balance_after: String(newQty),
                nfe_access_key: hasValidAccessKey ? cleanAccessKey : null,
              })
            }
          } else {
            logger.error(`Erro ao somar estoque do material existente ${item.name}`, updateErr)
          }

          continue
        }

        const hasSalePrice = Number(item.salePrice) > 0
        const isCompleted = hasSalePrice && item.name.trim().length >= 2 && Boolean(item.unit)
        const status = isCompleted ? 'completed' : 'awaiting_information'
        const pendingFields = isCompleted ? [] : ['Preço de venda']

        if (isCompleted) {
          completedCount++
        } else {
          awaitingCount++
        }

        const itemParams = {
          supplierId,
          supplierIds: [supplierId],
          name: item.name,
          unit: item.unit || 'UN',
          quantityOnHand: String(item.quantity || '0'),
          minimumQuantity: '0',
          unitPrice: hasSalePrice ? String(item.salePrice) : '0.00',
          sku: '', // Código do produto gerado automaticamente pelo sistema (1, 2, 3...)
          barcode: item.barcode || '',
          description: `Importado de NF-e nº ${parsedData.invoiceNumber} (Série ${parsedData.series})`,
          category: item.category || '',
          subcategory: '',
          brand: '',
          manufacturer: '',
          model: '',
          manufacturerReference: item.invoiceProductCode || '',
          purchasePrice: String(item.unitCost || '0.00'),
          extraPurchaseCost: '0.00',
          supplierProductCode: item.invoiceProductCode || '',
          leadTimeDays: '',
          promotionalPrice: '',
          targetMarginPercent: '',
          minimumSalePrice: '',
          maximumQuantity: '0',
          idealRestockQuantity: '0',
          location: '',
          warehouse: '',
          allowNegativeStock: false,
          trackExpiry: false,
          trackLot: false,
          trackSerialNumber: false,
          fiscalNcm: item.ncm || '',
          fiscalCest: '',
          fiscalOrigin: '',
          commercialUnit: item.unit || 'UN',
          fiscalProductCode: item.invoiceProductCode || '',
          gtin: item.barcode || '',
          isActive: true,
          canSell: isCompleted,
          canPurchase: true,
          notes: parsedData.accessKey ? `Chave NF-e: ${parsedData.accessKey}` : '',
          purchaseUnit: item.unit || 'UN',
          purchaseUnitFactor: '1',
          attributes: {
            registration_status: status,
            pending_fields: JSON.stringify(pendingFields),
            imported_from_nfe: 'true',
            nfe_number: parsedData.invoiceNumber,
            nfe_series: parsedData.series,
            nfe_access_key: parsedData.accessKey,
            supplier_name: parsedData.supplier.name,
            ...(item.invoiceProductCode ? { nfe_product_code: item.invoiceProductCode } : {}),
          },
          imagePath: '',
        }

        let createItemRes = await inventoryService.create(organizationId, itemParams)
        if (!createItemRes.success && itemParams.barcode) {
          createItemRes = await inventoryService.create(organizationId, {
            ...itemParams,
            barcode: '',
          })
        }

        if (createItemRes.success) {
          createdItemIds.push(createItemRes.data.id)
          existingItems.push(createItemRes.data)

          // Registrar movimentação de entrada no estoque
          if (Number(item.quantity) > 0) {
            await supabase.from('inventory_movements').insert({
              organization_id: organizationId,
              inventory_item_id: createItemRes.data.id,
              movement_type: 'entry',
              quantity: String(item.quantity),
              unit_price: String(item.unitCost || '0.00'),
              document_reference: `NF-e nº ${parsedData.invoiceNumber}`,
              reason: `Entrada por importação de NF-e (Fornecedor: ${parsedData.supplier.name})`,
              balance_before: '0',
              balance_after: String(item.quantity),
              nfe_access_key: hasValidAccessKey ? cleanAccessKey : null,
            })
          }
        } else {
          logger.error(`Erro ao cadastrar material ${item.name} da nota`, createItemRes.error)
        }
      }

      if (hasValidAccessKey) {
        await fiscalInvoiceService.recordHistory(organizationId, {
          accessKey: cleanAccessKey,
          invoiceNumber: parsedData.invoiceNumber,
          series: parsedData.series,
          supplierId: supplierId || null,
          supplierName: parsedData.supplier.name,
          supplierDocument: cleanDoc || null,
          issuedAt: parsedData.issuedAt || null,
          totalAmount: parsedData.invoiceTotal,
          provider: parsedData.rawFileType,
          status: 'imported',
          xmlAvailable: parsedData.rawFileType === 'xml',
        })
      }

      return {
        success: true,
        data: {
          supplierId,
          supplierName: parsedData.supplier.name,
          isNewSupplier,
          invoiceAttached,
          totalItems: parsedData.items.length,
          completedCount,
          awaitingCount,
          createdItemIds,
        },
      }
    } catch (error) {
      if (hasValidAccessKey) {
        await fiscalInvoiceService.recordHistory(organizationId, {
          accessKey: cleanAccessKey,
          invoiceNumber: parsedData.invoiceNumber,
          series: parsedData.series,
          supplierName: parsedData.supplier.name,
          totalAmount: parsedData.invoiceTotal,
          provider: parsedData.rawFileType,
          status: 'error',
          xmlAvailable: parsedData.rawFileType === 'xml',
          errorMessage: error instanceof Error ? error.message : 'Erro inesperado na importação.',
        })
      }
      logger.error('Exceção ao importar nota fiscal', error)
      return { success: false, error: 'Erro inesperado ao importar os dados da nota fiscal.' }
    }
  },
}
