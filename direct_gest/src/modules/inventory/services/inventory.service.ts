import { supabase } from '@app/config/supabase'
import { logger } from '@shared/lib/logger'
import { crossTabSync } from '@shared/lib/cross-tab-sync'
import { runIdempotentOperation } from '@shared/lib/idempotency'
import { emitAuditLog } from '@shared/services/audit-logger.service'
import type {
  InventoryItem,
  InventoryMovement,
  InventoryItemSupplier,
  ServiceResult,
  UUID,
} from '@shared/types/common'
import { generateInternalBarcode } from '../domain/barcode'
import {
  areCodesMatching,
  getBarcodeValidationError,
  getInventoryUniqueConstraintError,
} from '../domain/product-identification'

interface InventorySupplierRow {
  id: string
  supplier_id: string
  supplier_product_code: string | null
  purchase_price: string
  lead_time_days: number | null
  notes: string | null
  suppliers: { name: string } | { name: string }[] | null
}

interface InventoryItemRow {
  id: string
  organization_id: string
  supplier_id: string | null
  name: string
  unit: string
  quantity_on_hand: string
  minimum_quantity: string
  unit_price: string
  sku: string | null
  barcode: string | null
  description: string | null
  category: string | null
  subcategory: string | null
  brand: string | null
  manufacturer: string | null
  model: string | null
  manufacturer_reference: string | null
  attributes: Record<string, string> | null
  purchase_price: string
  last_purchase_price: string
  average_cost: string
  extra_purchase_cost: string
  supplier_product_code: string | null
  lead_time_days: number | null
  last_purchase_at: string | null
  promotional_price: string | null
  target_margin_percent: string | null
  minimum_sale_price: string | null
  maximum_quantity: string
  ideal_restock_quantity: string
  location: string | null
  warehouse: string | null
  allow_negative_stock: boolean
  track_expiry: boolean
  track_lot: boolean
  track_serial_number: boolean
  fiscal_ncm: string | null
  fiscal_cest: string | null
  fiscal_origin: string | null
  commercial_unit: string | null
  fiscal_product_code: string | null
  gtin: string | null
  is_active: boolean
  can_sell: boolean
  can_purchase: boolean
  available_in_store?: boolean | null
  notes: string | null
  parent_item_id: string | null
  purchase_unit: string | null
  purchase_unit_factor: string
  image_path: string | null
  deleted_at?: string | null
  delete_reason?: string | null
  version?: number
  created_at: string
  updated_at: string
  suppliers?: { name: string } | { name: string }[] | null
  inventory_item_suppliers?: InventorySupplierRow[] | null
}

export interface InventoryItemParams {
  supplierId: string
  supplierIds: string[]
  name: string
  unit: string
  quantityOnHand: string
  minimumQuantity: string
  unitPrice: string
  sku: string
  barcode: string
  description: string
  category: string
  subcategory: string
  brand: string
  manufacturer: string
  model: string
  manufacturerReference: string
  purchasePrice: string
  extraPurchaseCost: string
  supplierProductCode: string
  leadTimeDays: string
  promotionalPrice: string
  targetMarginPercent: string
  minimumSalePrice: string
  maximumQuantity: string
  idealRestockQuantity: string
  location: string
  warehouse: string
  allowNegativeStock: boolean
  trackExpiry: boolean
  trackLot: boolean
  trackSerialNumber: boolean
  fiscalNcm: string
  expectedVersion?: number
  fiscalCest: string
  fiscalOrigin: string
  commercialUnit: string
  fiscalProductCode: string
  gtin: string
  isActive: boolean
  canSell: boolean
  canPurchase: boolean
  availableInStore?: boolean
  notes: string
  purchaseUnit: string
  purchaseUnitFactor: string
  attributes: Record<string, string>
  imagePath: string
}

function mapInventoryItem(row: InventoryItemRow): InventoryItem {
  const supplier = Array.isArray(row.suppliers) ? row.suppliers[0] : row.suppliers
  const itemSuppliers: InventoryItemSupplier[] = (row.inventory_item_suppliers ?? []).map(
    (itemSupplier) => {
      const itemSupplierDetail = Array.isArray(itemSupplier.suppliers)
        ? itemSupplier.suppliers[0]
        : itemSupplier.suppliers
      return {
        id: itemSupplier.id,
        supplierId: itemSupplier.supplier_id,
        supplierName: itemSupplierDetail?.name ?? '',
        supplierProductCode: itemSupplier.supplier_product_code,
        purchasePrice: itemSupplier.purchase_price,
        leadTimeDays: itemSupplier.lead_time_days,
        notes: itemSupplier.notes,
      }
    },
  )
  return {
    id: row.id,
    organizationId: row.organization_id,
    supplierId: row.supplier_id,
    supplierName: supplier?.name ?? null,
    name: row.name,
    unit: row.unit,
    quantityOnHand: row.quantity_on_hand,
    minimumQuantity: row.minimum_quantity,
    unitPrice: row.unit_price,
    sku: row.sku ?? '',
    barcode: row.barcode,
    description: row.description,
    category: row.category,
    subcategory: row.subcategory,
    brand: row.brand,
    manufacturer: row.manufacturer,
    model: row.model,
    manufacturerReference: row.manufacturer_reference,
    attributes: row.attributes ?? {},
    purchasePrice: row.purchase_price,
    lastPurchasePrice: row.last_purchase_price,
    averageCost: row.average_cost,
    extraPurchaseCost: row.extra_purchase_cost,
    supplierProductCode: row.supplier_product_code,
    leadTimeDays: row.lead_time_days,
    lastPurchaseAt: row.last_purchase_at,
    promotionalPrice: row.promotional_price,
    targetMarginPercent: row.target_margin_percent,
    minimumSalePrice: row.minimum_sale_price,
    maximumQuantity: row.maximum_quantity,
    idealRestockQuantity: row.ideal_restock_quantity,
    location: row.location,
    warehouse: row.warehouse,
    allowNegativeStock: row.allow_negative_stock,
    trackExpiry: row.track_expiry,
    trackLot: row.track_lot,
    trackSerialNumber: row.track_serial_number,
    fiscalNcm: row.fiscal_ncm,
    fiscalCest: row.fiscal_cest,
    fiscalOrigin: row.fiscal_origin,
    commercialUnit: row.commercial_unit,
    fiscalProductCode: row.fiscal_product_code,
    gtin: row.gtin,
    isActive: row.is_active,
    canSell: row.can_sell,
    canPurchase: row.can_purchase,
    availableInStore: Boolean(row.available_in_store),
    notes: row.notes,
    parentItemId: row.parent_item_id,
    purchaseUnit: row.purchase_unit,
    purchaseUnitFactor: row.purchase_unit_factor,
    imagePath: row.image_path,
    deletedAt: row.deleted_at ?? null,
    deleteReason: row.delete_reason ?? null,
    suppliers: itemSuppliers,
    registrationStatus:
      (row.attributes?.registration_status as 'completed' | 'awaiting_information') ||
      (Number(row.unit_price) <= 0 || !row.can_sell ? 'awaiting_information' : 'completed'),
    pendingFields: (() => {
      if (row.attributes?.pending_fields) {
        try {
          const parsed = JSON.parse(row.attributes.pending_fields)
          if (Array.isArray(parsed)) return parsed
        } catch {
          // ignore
        }
      }
      return Number(row.unit_price) <= 0 ? ['Preço de venda'] : []
    })(),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function getInventoryError(
  error: { code?: string; message?: string } | null,
  operation: string,
): string {
  const uniqueConstraintError = getInventoryUniqueConstraintError(error?.code, error?.message)
  if (uniqueConstraintError) return uniqueConstraintError
  if (error?.code === '23503') {
    return 'Não foi possível salvar este vínculo do material. Confira se o fornecedor selecionado pertence à organização atual.'
  }
  if (error?.code === '23514') {
    return 'Algum valor informado não atende às regras do estoque. Revise quantidades, preços e unidade.'
  }
  if (error?.code === '22003') {
    return 'Um dos valores informados excede o limite aceito. Revise os números e tente novamente.'
  }
  if (error?.code === '22P02') {
    return 'Um dos valores numéricos está em formato inválido. Revise os campos de quantidade e preço.'
  }
  if (error?.code === '42501') {
    return 'Seu usuário não tem acesso ao estoque desta organização.'
  }
  if (error?.code === 'PGRST204' || error?.code === 'PGRST205' || error?.code === '42P01') {
    return 'O estoque ainda não está disponível no banco. Aplique as migrações do Supabase.'
  }
  return `Não foi possível ${operation} o material. Verifique sua conexão e tente novamente.`
}

export const inventoryService = {
  async list(organizationId: UUID): Promise<ServiceResult<InventoryItem[]>> {
    try {
      const { data, error } = await supabase
        .from('inventory_items')
        .select('*, suppliers(name), inventory_item_suppliers(*, suppliers(name))')
        .eq('organization_id', organizationId)
        .order('name', { ascending: true })
        // The shared Supabase client is untyped; this keeps the response typed locally.
        // eslint-disable-next-line @typescript-eslint/no-deprecated
        .returns<InventoryItemRow[]>()

      if (error) {
        logger.error('Erro ao listar materiais do estoque', error)
        return { success: false, error: getInventoryError(error, 'consultar') }
      }

      const activeItems = data
        .filter((row) => !row.deleted_at)
        .map(mapInventoryItem)

      // Identifica se há produtos duplicados com o mesmo código no estoque para consolidação automática
      let hasDuplicates = false
      const seenSku = new Set<string>()
      const seenBarcode = new Set<string>()
      const seenSupplierCode = new Set<string>()
      const seenName = new Set<string>()

      for (const item of activeItems) {
        const cleanSku = (item.sku || '').trim().toLowerCase().replace(/^#+/, '').replace(/^0+/, '')
        const cleanBarcode = (item.barcode || '').trim().toLowerCase()
        const isValidBarcode = cleanBarcode && !cleanBarcode.includes('sem gtin') && cleanBarcode !== '0'
        const cleanSupplierCode = (item.supplierProductCode || '').trim().toLowerCase().replace(/^0+/, '')
        const cleanName = (item.name || '').trim().toLowerCase()

        if (cleanSku) {
          if (seenSku.has(cleanSku) || (cleanSupplierCode && seenSku.has(cleanSupplierCode))) {
            hasDuplicates = true
            break
          }
          seenSku.add(cleanSku)
        }
        if (isValidBarcode) {
          if (seenBarcode.has(cleanBarcode)) {
            hasDuplicates = true
            break
          }
          seenBarcode.add(cleanBarcode)
        }
        if (cleanSupplierCode) {
          if (seenSupplierCode.has(cleanSupplierCode) || seenSku.has(cleanSupplierCode)) {
            hasDuplicates = true
            break
          }
          seenSupplierCode.add(cleanSupplierCode)
        }
        if (cleanName) {
          const nameKey = `${cleanName}::${(item.unit || '').trim().toLowerCase()}`
          if (seenName.has(nameKey)) {
            hasDuplicates = true
            break
          }
          seenName.add(nameKey)
        }
      }

      if (hasDuplicates) {
        await this.consolidateDuplicates(organizationId)
        const recheck = await supabase
          .from('inventory_items')
          .select('*, suppliers(name), inventory_item_suppliers(*, suppliers(name))')
          .eq('organization_id', organizationId)
          .order('name', { ascending: true })
          .returns<InventoryItemRow[]>()

        if (!recheck.error && recheck.data) {
          return {
            success: true,
            data: recheck.data.filter((row) => !row.deleted_at).map(mapInventoryItem),
          }
        }
      }

      return { success: true, data: activeItems }
    } catch (error) {
      logger.error('Exceção ao listar materiais do estoque', error)
      return { success: false, error: 'Erro inesperado ao consultar o estoque.' }
    }
  },

  async consolidateDuplicates(
    organizationId: UUID,
  ): Promise<ServiceResult<{ groupsMerged: number; itemsMerged: number }>> {
    try {
      // 1. Tenta executar via RPC no Supabase (garante atomicidade)
      try {
        const { data: rpcData, error: rpcError } = await supabase
          .rpc('consolidate_duplicate_inventory_items', {
            p_organization_id: organizationId,
          })

        if (!rpcError && rpcData) {
          const parsed = rpcData as { groupsMerged?: number; itemsMerged?: number }
          return {
            success: true,
            data: {
              groupsMerged: Number(parsed.groupsMerged) || 0,
              itemsMerged: Number(parsed.itemsMerged) || 0,
            },
          }
        }
      } catch {
        // Fallback para consolidação direta via client caso a RPC não tenha sido executada
      }

      // 2. Fallback direto via Supabase Client
      const { data: rawItems, error: listErr } = await supabase
        .from('inventory_items')
        .select('*')
        .eq('organization_id', organizationId)
        .is('deleted_at', null)
        .returns<InventoryItemRow[]>()

      if (listErr || !rawItems || rawItems.length === 0) {
        return { success: true, data: { groupsMerged: 0, itemsMerged: 0 } }
      }

      // Agrupa itens que compartilham o mesmo código (SKU, Fornecedor, Código de barras ou Nome normalizado)
      const groups: InventoryItemRow[][] = []

      for (const item of rawItems) {
        const cleanSku = (item.sku || '').trim().toLowerCase().replace(/^#+/, '').replace(/^0+/, '')
        const cleanSupplierCode = (item.supplier_product_code || '').trim().toLowerCase().replace(/^0+/, '')
        const cleanBarcode = (item.barcode || '').trim().toLowerCase()
        const isValidBarcode = cleanBarcode && !cleanBarcode.includes('sem gtin') && cleanBarcode !== '0'
        const cleanName = (item.name || '').trim().toLowerCase()

        const matchingGroup = groups.find((group) =>
          group.some((other) => {
            const otherSku = (other.sku || '').trim().toLowerCase().replace(/^#+/, '').replace(/^0+/, '')
            const otherSupplier = (other.supplier_product_code || '').trim().toLowerCase().replace(/^0+/, '')
            const otherBarcode = (other.barcode || '').trim().toLowerCase()
            const otherValidBarcode = otherBarcode && !otherBarcode.includes('sem gtin') && otherBarcode !== '0'
            const otherName = (other.name || '').trim().toLowerCase()

            if (cleanSku && otherSku && cleanSku === otherSku) return true
            if (isValidBarcode && otherValidBarcode && cleanBarcode === otherBarcode) return true
            if (cleanSupplierCode && otherSupplier && cleanSupplierCode === otherSupplier) return true
            if (cleanSupplierCode && otherSku && cleanSupplierCode === otherSku) return true
            if (cleanSku && otherSupplier && cleanSku === otherSupplier) return true
            if (
              cleanName &&
              otherName &&
              cleanName === otherName &&
              (item.unit || '').trim().toUpperCase() === (other.unit || '').trim().toUpperCase()
            ) {
              return true
            }

            return false
          }),
        )

        if (matchingGroup) {
          matchingGroup.push(item)
        } else {
          groups.push([item])
        }
      }

      let groupsMerged = 0
      let itemsMerged = 0

      for (const items of groups) {
        if (items.length <= 1) continue

        // Ordenar: preferir item com maior saldo, ou com preço de venda preenchido, ou mais antigo
        items.sort((a, b) => {
          const qtyA = Number(a.quantity_on_hand) || 0
          const qtyB = Number(b.quantity_on_hand) || 0
          if (qtyB !== qtyA) return qtyB - qtyA
          const priceA = Number(a.unit_price) || 0
          const priceB = Number(b.unit_price) || 0
          if (priceB !== priceA) return priceB - priceA
          return a.created_at.localeCompare(b.created_at)
        })

        const master = items[0]
        const duplicates = items.slice(1)

        let totalQty = Number(master.quantity_on_hand) || 0
        let bestPurchasePrice = Number(master.purchase_price) || 0
        let bestUnitPrice = Number(master.unit_price) || 0
        let mergedFromDup = 0

        for (const dup of duplicates) {
          const dupQty = Number(dup.quantity_on_hand) || 0
          totalQty += dupQty
          mergedFromDup += dupQty
          const dupCost = Number(dup.purchase_price) || 0
          if (dupCost > bestPurchasePrice) bestPurchasePrice = dupCost
          const dupPrice = Number(dup.unit_price) || 0
          if (bestUnitPrice <= 0 && dupPrice > 0) bestUnitPrice = dupPrice

          // Reatribuir chaves estrangeiras com segurança
          try {
            await Promise.all([
              supabase.from('inventory_movements').update({ inventory_item_id: master.id }).eq('inventory_item_id', dup.id),
              supabase.from('quote_items').update({ inventory_item_id: master.id }).eq('inventory_item_id', dup.id),
              supabase.from('service_materials').update({ material_id: master.id }).eq('material_id', dup.id),
              supabase.from('service_order_items').update({ inventory_item_id: master.id }).eq('inventory_item_id', dup.id),
            ])
          } catch {
            // ignore foreign update issues if tables not present
          }

          // Soft delete do item duplicado
          await supabase
            .from('inventory_items')
            .update({
              is_active: false,
              deleted_at: new Date().toISOString(),
              delete_reason: `Unificado automaticamente no produto principal #${master.sku || master.id}`,
              updated_at: new Date().toISOString(),
            })
            .eq('id', dup.id)

          itemsMerged++
        }

        // Atualizar master com o saldo e valores consolidados
        await supabase
          .from('inventory_items')
          .update({
            quantity_on_hand: String(totalQty),
            purchase_price: String(bestPurchasePrice),
            last_purchase_price: String(bestPurchasePrice),
            unit_price: String(bestUnitPrice),
            updated_at: new Date().toISOString(),
          })
          .eq('id', master.id)

        if (mergedFromDup > 0) {
          await supabase.from('inventory_movements').insert({
            organization_id: organizationId,
            inventory_item_id: master.id,
            movement_type: 'entry',
            quantity: String(mergedFromDup),
            unit_price: String(bestPurchasePrice),
            reason: `Unificação e junção de produtos com o mesmo código`,
            balance_before: String(master.quantity_on_hand),
            balance_after: String(totalQty),
          })
        }

        groupsMerged++
      }

      return { success: true, data: { groupsMerged, itemsMerged } }
    } catch (err) {
      logger.error('Erro ao consolidar produtos duplicados', err)
      return { success: false, error: 'Erro inesperado ao unificar produtos duplicados.' }
    }
  },

  async getById(
    organizationId: UUID,
    inventoryItemId: UUID,
  ): Promise<ServiceResult<InventoryItem>> {
    try {
      const { data, error } = await supabase
        .from('inventory_items')
        .select('*, suppliers(name), inventory_item_suppliers(*, suppliers(name))')
        .eq('organization_id', organizationId)
        .eq('id', inventoryItemId)
        // The shared Supabase client is untyped; this keeps the response typed locally.
        // eslint-disable-next-line @typescript-eslint/no-deprecated
        .returns<InventoryItemRow[]>()
        .maybeSingle()

      if (error) {
        logger.error('Erro ao consultar material do estoque', error)
        return { success: false, error: 'Não foi possível carregar o material.' }
      }
      if (!data) return { success: false, error: 'Material não encontrado.' }
      return { success: true, data: mapInventoryItem(data) }
    } catch (error) {
      logger.error('Exceção ao consultar material do estoque', error)
      return { success: false, error: 'Erro inesperado ao consultar material.' }
    }
  },

  async getNextCode(organizationId: UUID): Promise<ServiceResult<string>> {
    try {
      try {
        const response = await supabase
          .from('inventory_item_code_counters' as never)
          .select('last_code' as never)
          .eq('organization_id', organizationId)
          .maybeSingle()

        const counter = response.data as { last_code?: number | null } | null
        if (typeof counter?.last_code === 'number') {
          const next = counter.last_code + 1
          return { success: true, data: String(next) }
        }
      } catch {
        // Fallback para consulta direta aos itens existentes
      }

      const { data, error } = await supabase
        .from('inventory_items')
        .select('sku')
        .eq('organization_id', organizationId)
        // eslint-disable-next-line @typescript-eslint/no-deprecated
        .returns<{ sku: string | null }[]>()

      if (error) {
        return { success: true, data: '1' }
      }

      let max = 0
      for (const row of data) {
        const rawSku = row.sku?.trim()
        if (rawSku && /^\d+$/.test(rawSku)) {
          const num = parseInt(rawSku, 10)
          if (!isNaN(num) && num > max) {
            max = num
          }
        }
      }

      return { success: true, data: String(max + 1) }
    } catch (error) {
      logger.error('Erro ao calcular próximo código do produto', error)
      return { success: true, data: '1' }
    }
  },

  async isBarcodeAvailable(
    organizationId: UUID,
    barcode: string,
    excludeItemId?: UUID,
  ): Promise<ServiceResult<boolean>> {
    try {
      const normalized = barcode.trim()
      if (!normalized) return { success: true, data: true }

      let query = supabase
        .from('inventory_items')
        .select('id')
        .eq('organization_id', organizationId)
        .ilike('barcode', normalized)
        .is('deleted_at', null)
        .limit(1)

      if (excludeItemId) {
        query = query.neq('id', excludeItemId)
      }

      const { data, error } = await query
      if (error) {
        logger.error('Erro ao verificar disponibilidade do código de barras', error)
        return { success: false, error: getInventoryError(error, 'consultar') }
      }

      return { success: true, data: (data?.length ?? 0) === 0 }
    } catch (error) {
      logger.error('Exceção ao verificar disponibilidade do código de barras', error)
      return { success: false, error: 'Erro inesperado ao verificar código de barras.' }
    }
  },

  async generateUniqueBarcode(organizationId: UUID): Promise<ServiceResult<string>> {
    try {
      const maxAttempts = 10
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const candidate = generateInternalBarcode()
        const availability = await this.isBarcodeAvailable(organizationId, candidate)
        if (!availability.success) return availability
        if (availability.data) {
          return { success: true, data: candidate }
        }
      }
      return {
        success: false,
        error: 'Não foi possível gerar um código de barras exclusivo. Tente novamente.',
      }
    } catch (error) {
      logger.error('Exceção ao gerar código de barras exclusivo', error)
      return { success: false, error: 'Erro inesperado ao gerar código de barras.' }
    }
  },

  async findByBarcode(
    organizationId: UUID,
    barcode: string,
  ): Promise<ServiceResult<InventoryItem | null>> {
    try {
      const normalized = barcode.trim()
      if (!normalized) return { success: true, data: null }

      const { data, error } = await supabase
        .from('inventory_items')
        .select('*, suppliers(name), inventory_item_suppliers(*, suppliers(name))')
        .eq('organization_id', organizationId)
        .ilike('barcode', normalized)
        .is('deleted_at', null)
        .limit(1)
        // eslint-disable-next-line @typescript-eslint/no-deprecated
        .returns<InventoryItemRow[]>()
        .maybeSingle()

      if (error) {
        logger.error('Erro ao buscar produto por código de barras', error)
        return { success: false, error: getInventoryError(error, 'consultar') }
      }

      return { success: true, data: data ? mapInventoryItem(data) : null }
    } catch (error) {
      logger.error('Exceção ao buscar produto por código de barras', error)
      return { success: false, error: 'Erro inesperado ao buscar produto por código de barras.' }
    }
  },

  async create(
    organizationId: UUID,
    params: InventoryItemParams,
    options?: { allowMergeExisting?: boolean },
  ): Promise<ServiceResult<InventoryItem>> {
    try {
      const incomingSku = params.sku.trim()
      const incomingBarcode = params.barcode?.trim() || ''
      const incomingSupplierCode = params.supplierProductCode?.trim() || ''
      const allowMergeExisting = options?.allowMergeExisting ?? true

      if (incomingBarcode) {
        const barcodeError = getBarcodeValidationError(incomingBarcode)
        if (barcodeError) {
          return { success: false, error: barcodeError }
        }
      }

      if (!allowMergeExisting && incomingBarcode) {
        const availability = await this.isBarcodeAvailable(organizationId, incomingBarcode)
        if (!availability.success) return availability
        if (!availability.data) {
          return {
            success: false,
            error: 'Já existe um produto com esse código de barras cadastrado.',
          }
        }
      }

      // 1. REGRA ESSENCIAL (importação): Se já existir um produto com o mesmo código (SKU, Código de Barras ou Fornecedor),
      // o sistema não cadastra um novo produto duplicado, mas atualiza o já cadastrado, somando quantidade.
      let existingMatch: InventoryItemRow | null = null

      if (allowMergeExisting && incomingSku) {
        const { data: bySku } = await supabase
          .from('inventory_items')
          .select('*, suppliers(name), inventory_item_suppliers(*, suppliers(name))')
          .eq('organization_id', organizationId)
          .ilike('sku', incomingSku)
          .is('deleted_at', null)
          .maybeSingle()
        if (bySku) existingMatch = bySku as unknown as InventoryItemRow
      }

      if (allowMergeExisting && !existingMatch && incomingBarcode && !incomingBarcode.toUpperCase().includes('SEM GTIN')) {
        const { data: byBarcode } = await supabase
          .from('inventory_items')
          .select('*, suppliers(name), inventory_item_suppliers(*, suppliers(name))')
          .eq('organization_id', organizationId)
          .eq('barcode', incomingBarcode)
          .is('deleted_at', null)
          .maybeSingle()
        if (byBarcode) existingMatch = byBarcode as unknown as InventoryItemRow
      }

      if (allowMergeExisting && !existingMatch && incomingSupplierCode) {
        const { data: bySupplierCode } = await supabase
          .from('inventory_items')
          .select('*, suppliers(name), inventory_item_suppliers(*, suppliers(name))')
          .eq('organization_id', organizationId)
          .ilike('supplier_product_code', incomingSupplierCode)
          .is('deleted_at', null)
          .maybeSingle()
        if (bySupplierCode) existingMatch = bySupplierCode as unknown as InventoryItemRow
      }

      if (allowMergeExisting && !existingMatch && (incomingSku || incomingBarcode || incomingSupplierCode)) {
        const { data: allActive } = await supabase
          .from('inventory_items')
          .select('*, suppliers(name), inventory_item_suppliers(*, suppliers(name))')
          .eq('organization_id', organizationId)
          .is('deleted_at', null)

        if (allActive) {
          const match = allActive.find((row) => {
            const rowCodes = [
              row.sku,
              row.supplier_product_code,
              row.barcode,
              row.gtin,
              row.fiscal_product_code,
              (row.attributes as Record<string, string> | null)?.nfe_product_code,
            ]
            const candidates = [incomingSku, incomingBarcode, incomingSupplierCode].filter(Boolean)
            return candidates.some((cand) =>
              rowCodes.some((rc) => areCodesMatching(cand, rc)),
            )
          })
          if (match) existingMatch = match as unknown as InventoryItemRow
        }
      }

      if (existingMatch) {
        const previousQty = Number(existingMatch.quantity_on_hand) || 0
        const incomingQty = Number(params.quantityOnHand) || 0
        const newQty = previousQty + incomingQty

        const hasSalePrice = Number(params.unitPrice) > 0
        const effectiveUnitPrice = hasSalePrice ? params.unitPrice.trim() : existingMatch.unit_price
        const effectivePurchasePrice =
          Number(params.purchasePrice) > 0 ? params.purchasePrice.trim() : existingMatch.purchase_price

        const updatedAttrs = {
          ...(existingMatch.attributes || {}),
          ...(params.attributes || {}),
        }

        const { data: updatedRow, error: updateErr } = await supabase
          .from('inventory_items')
          .update({
            quantity_on_hand: String(newQty),
            unit_price: String(effectiveUnitPrice || '0'),
            purchase_price: String(effectivePurchasePrice || '0'),
            last_purchase_price: String(effectivePurchasePrice || '0'),
            last_purchase_at: new Date().toISOString(),
            name: params.name.trim() || existingMatch.name,
            unit: params.unit.trim() || existingMatch.unit,
            category: params.category.trim() || existingMatch.category,
            subcategory: params.subcategory.trim() || existingMatch.subcategory,
            brand: params.brand.trim() || existingMatch.brand,
            manufacturer: params.manufacturer.trim() || existingMatch.manufacturer,
            model: params.model.trim() || existingMatch.model,
            supplier_id: params.supplierId || existingMatch.supplier_id,
            barcode: incomingBarcode || existingMatch.barcode,
            location: params.location.trim() || existingMatch.location,
            warehouse: params.warehouse.trim() || existingMatch.warehouse,
            fiscal_ncm: params.fiscalNcm.trim() || existingMatch.fiscal_ncm,
            can_sell: hasSalePrice ? true : existingMatch.can_sell,
            attributes: updatedAttrs,
            updated_at: new Date().toISOString(),
          })
          .eq('organization_id', organizationId)
          .eq('id', existingMatch.id)
          .select('*, suppliers(name), inventory_item_suppliers(*, suppliers(name))')
          .returns<InventoryItemRow[]>()
          .single()

        if (updateErr) {
          logger.error('Erro ao atualizar produto existente por código já cadastrado', updateErr)
          return { success: false, error: getInventoryError(updateErr, 'atualizar') }
        }

        if (incomingQty > 0) {
          await supabase.from('inventory_movements').insert({
            organization_id: organizationId,
            inventory_item_id: existingMatch.id,
            movement_type: 'entry',
            quantity: String(incomingQty),
            unit_price: String(effectivePurchasePrice || '0'),
            reason: `Entrada complementar / Atualização por código já cadastrado (#${incomingSku || incomingBarcode})`,
            balance_before: String(previousQty),
            balance_after: String(newQty),
          })
        }

        await this.saveSuppliers(organizationId, existingMatch.id, params.supplierIds, params)

        return { success: true, data: mapInventoryItem(updatedRow) }
      }

      let assignedSku = incomingSku
      if (!assignedSku) {
        const nextCodeResult = await this.getNextCode(organizationId)
        assignedSku = nextCodeResult.success ? nextCodeResult.data : '1'
      }

      const hasSalePrice = Number(params.unitPrice) > 0
      const currentRegStatus = params.attributes?.registration_status || (hasSalePrice ? 'completed' : 'awaiting_information')
      const mergedAttributes = {
        ...(params.attributes || {}),
        registration_status: currentRegStatus,
        pending_fields: currentRegStatus === 'completed' ? JSON.stringify([]) : (params.attributes?.pending_fields || JSON.stringify(['Preço de venda'])),
      }
      const effectiveCanSell = currentRegStatus === 'completed' ? params.canSell : false

      const { data, error } = await supabase
        .from('inventory_items')
        .insert({
          organization_id: organizationId,
          supplier_id: params.supplierId || null,
          name: params.name.trim(),
          unit: params.unit.trim(),
          quantity_on_hand: params.quantityOnHand.trim() || '0',
          minimum_quantity: params.minimumQuantity.trim() || '0',
          unit_price: params.unitPrice.trim() || '0',
          sku: assignedSku,
          barcode: params.barcode.trim() || null,
          description: params.description.trim() || null,
          category: params.category.trim() || null,
          subcategory: params.subcategory.trim() || null,
          brand: params.brand.trim() || null,
          manufacturer: params.manufacturer.trim() || null,
          model: params.model.trim() || null,
          manufacturer_reference: params.manufacturerReference.trim() || null,
          purchase_price: params.purchasePrice.trim() || '0',
          extra_purchase_cost: params.extraPurchaseCost.trim() || '0',
          supplier_product_code: params.supplierProductCode.trim() || null,
          lead_time_days: params.leadTimeDays ? Number(params.leadTimeDays) : null,
          promotional_price: params.promotionalPrice || null,
          target_margin_percent: params.targetMarginPercent || null,
          minimum_sale_price: params.minimumSalePrice || null,
          maximum_quantity: params.maximumQuantity.trim() || '0',
          ideal_restock_quantity: params.idealRestockQuantity.trim() || '0',
          location: params.location.trim() || null,
          warehouse: params.warehouse.trim() || null,
          allow_negative_stock: params.allowNegativeStock,
          track_expiry: params.trackExpiry,
          track_lot: params.trackLot,
          track_serial_number: params.trackSerialNumber,
          fiscal_ncm: params.fiscalNcm.trim() || null,
          fiscal_cest: params.fiscalCest.trim() || null,
          fiscal_origin: params.fiscalOrigin || null,
          commercial_unit: params.commercialUnit.trim() || null,
          fiscal_product_code: params.fiscalProductCode.trim() || null,
          gtin: params.gtin.trim() || null,
          is_active: params.isActive,
          can_sell: effectiveCanSell,
          can_purchase: params.canPurchase,
          available_in_store: params.availableInStore ?? false,
          notes: params.notes.trim() || null,
          purchase_unit: params.purchaseUnit.trim() || null,
          purchase_unit_factor: params.purchaseUnitFactor.trim() || '1',
          attributes: mergedAttributes,
          image_path: params.imagePath.trim() || null,
        })
        .select('*, suppliers(name), inventory_item_suppliers(*, suppliers(name))')
        // The shared Supabase client is untyped; this keeps the response typed locally.
        // eslint-disable-next-line @typescript-eslint/no-deprecated
        .returns<InventoryItemRow[]>()
        .single()

      if (error) {
        logger.error('Erro ao cadastrar material no estoque', error)
        return { success: false, error: getInventoryError(error, 'cadastrar') }
      }
      const supplierResult = await this.saveSuppliers(
        organizationId,
        data.id,
        params.supplierIds,
        params,
      )
      if (!supplierResult.success) return supplierResult
      void emitAuditLog({
        empresaId: organizationId,
        modulo: 'ESTOQUE',
        acao: 'CRIACAO',
        descricao: `Cadastrou o produto "${params.name.trim()}"`,
        entidade: 'inventory_items',
        entidadeId: data.id,
        dadosNovos: {
          name: params.name.trim(),
          unit_price: params.unitPrice.trim() || '0',
          quantity_on_hand: params.quantityOnHand.trim() || '0',
          category: params.category.trim() || null,
        },
      })
      return { success: true, data: mapInventoryItem(data) }
    } catch (error) {
      logger.error('Exceção ao cadastrar material no estoque', error)
      return { success: false, error: 'Erro inesperado ao cadastrar material.' }
    }
  },

  async update(
    organizationId: UUID,
    inventoryItemId: UUID,
    params: InventoryItemParams,
  ): Promise<ServiceResult<void>> {
    try {
      const incomingBarcode = params.barcode.trim()
      if (incomingBarcode) {
        const barcodeError = getBarcodeValidationError(incomingBarcode)
        if (barcodeError) {
          return { success: false, error: barcodeError }
        }
        const availability = await this.isBarcodeAvailable(
          organizationId,
          incomingBarcode,
          inventoryItemId,
        )
        if (!availability.success) return availability
        if (!availability.data) {
          return {
            success: false,
            error: 'Já existe um produto com esse código de barras cadastrado.',
          }
        }
      }

      const hasSalePrice = Number(params.unitPrice) > 0
      const currentRegStatus = params.attributes?.registration_status || (hasSalePrice ? 'completed' : 'awaiting_information')
      const mergedAttributes = {
        ...(params.attributes || {}),
        registration_status: hasSalePrice ? 'completed' : currentRegStatus,
        pending_fields: hasSalePrice ? JSON.stringify([]) : (params.attributes?.pending_fields || JSON.stringify(['Preço de venda'])),
      }
      const effectiveCanSell = hasSalePrice ? params.canSell : false

      let updateQuery = supabase
        .from('inventory_items')
        .update({
          supplier_id: params.supplierId || null,
          name: params.name.trim(),
          unit: params.unit.trim(),
          minimum_quantity: params.minimumQuantity.trim() || '0',
          unit_price: params.unitPrice.trim() || '0',
          sku: params.sku.trim(),
          barcode: params.barcode.trim() || null,
          description: params.description.trim() || null,
          category: params.category.trim() || null,
          subcategory: params.subcategory.trim() || null,
          brand: params.brand.trim() || null,
          manufacturer: params.manufacturer.trim() || null,
          model: params.model.trim() || null,
          manufacturer_reference: params.manufacturerReference.trim() || null,
          purchase_price: params.purchasePrice.trim() || '0',
          extra_purchase_cost: params.extraPurchaseCost.trim() || '0',
          supplier_product_code: params.supplierProductCode.trim() || null,
          lead_time_days: params.leadTimeDays ? Number(params.leadTimeDays) : null,
          promotional_price: params.promotionalPrice || null,
          target_margin_percent: params.targetMarginPercent || null,
          minimum_sale_price: params.minimumSalePrice || null,
          maximum_quantity: params.maximumQuantity.trim() || '0',
          ideal_restock_quantity: params.idealRestockQuantity.trim() || '0',
          location: params.location.trim() || null,
          warehouse: params.warehouse.trim() || null,
          allow_negative_stock: params.allowNegativeStock,
          track_expiry: params.trackExpiry,
          track_lot: params.trackLot,
          track_serial_number: params.trackSerialNumber,
          fiscal_ncm: params.fiscalNcm.trim() || null,
          fiscal_cest: params.fiscalCest.trim() || null,
          fiscal_origin: params.fiscalOrigin || null,
          commercial_unit: params.commercialUnit.trim() || null,
          fiscal_product_code: params.fiscalProductCode.trim() || null,
          gtin: params.gtin.trim() || null,
          is_active: params.isActive,
          can_sell: effectiveCanSell,
          can_purchase: params.canPurchase,
          available_in_store: params.availableInStore ?? false,
          notes: params.notes.trim() || null,
          purchase_unit: params.purchaseUnit.trim() || null,
          purchase_unit_factor: params.purchaseUnitFactor.trim() || '1',
          attributes: mergedAttributes,
          image_path: params.imagePath.trim() || null,
        })
        .eq('organization_id', organizationId)
        .eq('id', inventoryItemId)

      if (typeof params.expectedVersion === 'number') {
        updateQuery = updateQuery.eq('version', params.expectedVersion)
      }

      const { data, error } = await updateQuery
        .select('id')
        // The shared Supabase client is untyped; this keeps the response typed locally.
        // eslint-disable-next-line @typescript-eslint/no-deprecated
        .returns<{ id: string }[]>()
        .maybeSingle()

      if (error) {
        logger.error('Erro ao atualizar material do estoque', error)
        if (error.code === 'P0001') {
          return {
            success: false,
            error: 'A unidade não pode ser alterada enquanto o material estiver em orçamentos.',
          }
        }
        return { success: false, error: getInventoryError(error, 'atualizar') }
      }
      if (!data) {
        return {
          success: false,
          error:
            typeof params.expectedVersion === 'number'
              ? 'Este registro foi alterado em outra aba. Atualize os dados antes de continuar.'
              : 'Material não encontrado ou usuário sem acesso ao estoque.',
        }
      }
      const supplierResult = await this.saveSuppliers(
        organizationId,
        inventoryItemId,
        params.supplierIds,
        params,
      )
      if (!supplierResult.success) return supplierResult
      void emitAuditLog({
        empresaId: organizationId,
        modulo: 'ESTOQUE',
        acao: 'EDICAO',
        descricao: `Editou o produto "${params.name.trim()}"`,
        entidade: 'inventory_items',
        entidadeId: inventoryItemId,
        dadosNovos: {
          name: params.name.trim(),
          unit_price: params.unitPrice.trim() || '0',
          quantity_on_hand: params.quantityOnHand.trim() || '0',
          category: params.category.trim() || null,
        },
      })
      crossTabSync.publishDataChanged('inventory', organizationId, 'updated', inventoryItemId)
      return { success: true, data: undefined }
    } catch (error) {
      logger.error('Exceção ao atualizar material do estoque', error)
      return { success: false, error: 'Erro inesperado ao atualizar material.' }
    }
  },

  async setActive(
    organizationId: UUID,
    inventoryItemId: UUID,
    isActive: boolean,
  ): Promise<ServiceResult<void>> {
    try {
      const { data, error } = await supabase
        .from('inventory_items')
        .update({ is_active: isActive })
        .eq('organization_id', organizationId)
        .eq('id', inventoryItemId)
        .select('id')
        // The shared Supabase client is untyped; this keeps the response typed locally.
        // eslint-disable-next-line @typescript-eslint/no-deprecated
        .returns<{ id: string }[]>()
        .maybeSingle()

      if (error) {
        logger.error(`Erro ao ${isActive ? 'reativar' : 'desativar'} material do estoque`, error)
        return { success: false, error: getInventoryError(error, isActive ? 'reativar' : 'desativar') }
      }
      if (!data) {
        return {
          success: false,
          error: 'Material não encontrado ou usuário sem acesso ao estoque.',
        }
      }
      crossTabSync.publishDataChanged('inventory', organizationId, 'updated', inventoryItemId)
      return { success: true, data: undefined }
    } catch (error) {
      logger.error(`Exceção ao ${isActive ? 'reativar' : 'desativar'} material do estoque`, error)
      return { success: false, error: `Erro inesperado ao ${isActive ? 'reativar' : 'desativar'} material.` }
    }
  },

  async delete(
    organizationId: UUID,
    inventoryItemId: UUID,
    reason: string,
  ): Promise<ServiceResult<void>> {
    const trimmedReason = reason.trim()
    if (!trimmedReason) {
      return { success: false, error: 'O motivo da exclusão é obrigatório.' }
    }

    try {
      // 1. Tenta chamar RPC se existir
      try {
        const { error: rpcError } = await supabase.rpc('soft_delete_inventory_item', {
          p_organization_id: organizationId,
          p_inventory_item_id: inventoryItemId,
          p_reason: trimmedReason,
        })
        if (!rpcError) {
          void emitAuditLog({
            empresaId: organizationId,
            modulo: 'ESTOQUE',
            acao: 'EXCLUSAO',
            descricao: `Excluiu produto do estoque (Motivo: ${trimmedReason})`,
            entidade: 'inventory_items',
            entidadeId: inventoryItemId,
          })
          crossTabSync.publishDataChanged('inventory', organizationId, 'updated', inventoryItemId)
      return { success: true, data: undefined }
        }
      } catch {
        // Fallback para update direto
      }

      // 2. Tenta update com deleted_at
      const { error: updateError } = await supabase
        .from('inventory_items')
        .update({
          is_active: false,
          deleted_at: new Date().toISOString(),
          delete_reason: trimmedReason,
          notes: `[EXCLUÍDO]: ${trimmedReason}`,
        } as never)
        .eq('organization_id', organizationId)
        .eq('id', inventoryItemId)

      if (!updateError) {
        crossTabSync.publishDataChanged('inventory', organizationId, 'updated', inventoryItemId)
      return { success: true, data: undefined }
      }

      // 3. Fallback se coluna deleted_at ainda não existir
      const { error: fallbackError } = await supabase
        .from('inventory_items')
        .update({
          is_active: false,
          notes: `[EXCLUÍDO]: ${trimmedReason}`,
        })
        .eq('organization_id', organizationId)
        .eq('id', inventoryItemId)

      if (fallbackError) {
        logger.error('Erro ao excluir produto do estoque', fallbackError)
        return { success: false, error: 'Não foi possível excluir o produto do estoque.' }
      }

      crossTabSync.publishDataChanged('inventory', organizationId, 'updated', inventoryItemId)
      return { success: true, data: undefined }
    } catch (error) {
      logger.error('Exceção ao excluir produto do estoque', error)
      return { success: false, error: 'Erro inesperado ao excluir o produto.' }
    }
  },

  async updatePrices(
    organizationId: UUID,
    inventoryItemId: UUID,
    prices: { purchasePrice?: string; salePrice?: string },
  ): Promise<ServiceResult<void>> {
    try {
      const updates: {
        purchase_price?: string
        last_purchase_price?: string
        unit_price?: string
        updated_at: string
      } = {
        updated_at: new Date().toISOString(),
      }

      if (prices.purchasePrice !== undefined && prices.purchasePrice.trim() !== '') {
        const pNum = Number(prices.purchasePrice)
        if (!Number.isFinite(pNum) || pNum < 0) {
          return { success: false, error: 'Informe um valor de custo válido.' }
        }
        updates.purchase_price = pNum.toFixed(2)
        updates.last_purchase_price = pNum.toFixed(2)
      }

      if (prices.salePrice !== undefined && prices.salePrice.trim() !== '') {
        const sNum = Number(prices.salePrice)
        if (!Number.isFinite(sNum) || sNum < 0) {
          return { success: false, error: 'Informe um valor de venda válido.' }
        }
        updates.unit_price = sNum.toFixed(2)
      }

      const { data, error } = await supabase
        .from('inventory_items')
        .update(updates)
        .eq('organization_id', organizationId)
        .eq('id', inventoryItemId)
        .select('id')
        // The shared Supabase client is untyped; this keeps the response typed locally.
        // eslint-disable-next-line @typescript-eslint/no-deprecated
        .returns<{ id: string }[]>()
        .maybeSingle()

      if (error) {
        logger.error('Erro ao atualizar preços do material', error)
        return { success: false, error: getInventoryError(error, 'atualizar preços') }
      }
      if (!data) {
        return {
          success: false,
          error: 'Material não encontrado ou usuário sem acesso ao estoque.',
        }
      }
      crossTabSync.publishDataChanged('inventory', organizationId, 'updated', inventoryItemId)
      return { success: true, data: undefined }
    } catch (error) {
      logger.error('Exceção ao atualizar preços do material', error)
      return { success: false, error: 'Erro inesperado ao atualizar os preços.' }
    }
  },

  async updatePurchasePrice(
    organizationId: UUID,
    inventoryItemId: UUID,
    purchasePrice: string,
  ): Promise<ServiceResult<void>> {
    return this.updatePrices(organizationId, inventoryItemId, { purchasePrice })
  },

  async deactivate(organizationId: UUID, inventoryItemId: UUID): Promise<ServiceResult<void>> {
    try {
      const { data, error } = await supabase
        .from('inventory_items')
        .update({ is_active: false })
        .eq('organization_id', organizationId)
        .eq('id', inventoryItemId)
        .select('id')
        // The shared Supabase client is untyped; this keeps the response typed locally.
        // eslint-disable-next-line @typescript-eslint/no-deprecated
        .returns<{ id: string }[]>()
        .maybeSingle()

      if (error) {
        logger.error('Erro ao desativar material do estoque', error)
        return { success: false, error: getInventoryError(error, 'desativar') }
      }
      if (!data) {
        return {
          success: false,
          error: 'Material não encontrado ou usuário sem acesso ao estoque.',
        }
      }
      crossTabSync.publishDataChanged('inventory', organizationId, 'updated', inventoryItemId)
      return { success: true, data: undefined }
    } catch (error) {
      logger.error('Exceção ao desativar material do estoque', error)
      return { success: false, error: 'Erro inesperado ao desativar material.' }
    }
  },

  async listMovements(
    organizationId: UUID,
    inventoryItemId?: UUID,
  ): Promise<ServiceResult<InventoryMovement[]>> {
    try {
      let query = supabase
        .from('inventory_movements')
        .select('*')
        .eq('organization_id', organizationId)

      if (inventoryItemId) {
        query = query.eq('inventory_item_id', inventoryItemId)
      } else {
        query = query.limit(500)
      }

      const { data, error } = await query
        .order('moved_at', { ascending: false })
        // The shared Supabase client is untyped; this keeps the response typed locally.
        // eslint-disable-next-line @typescript-eslint/no-deprecated
        .returns<
          {
            id: string
            organization_id: string
            inventory_item_id: string
            movement_type: string
            quantity: string
            balance_before: string
            balance_after: string
            unit_price: string | null
            reason: string
            document_reference: string | null
            supplier_id: string | null
            quote_id: string | null
            user_id: string | null
            moved_at: string
          }[]
        >()

      if (error) {
        logger.error('Erro ao consultar movimentações do estoque', error)
        return { success: false, error: 'Não foi possível carregar o histórico de movimentações.' }
      }
      return {
        success: true,
        data: (data ?? []).map((movement) => ({
          id: movement.id,
          organizationId: movement.organization_id,
          inventoryItemId: movement.inventory_item_id,
          movementType: movement.movement_type,
          quantity: movement.quantity,
          balanceBefore: movement.balance_before,
          balanceAfter: movement.balance_after,
          unitPrice: movement.unit_price,
          reason: movement.reason,
          documentReference: movement.document_reference,
          supplierId: movement.supplier_id,
          quoteId: movement.quote_id,
          userId: movement.user_id,
          movedAt: movement.moved_at,
        })),
      }
    } catch (error) {
      logger.error('Exceção ao consultar movimentações do estoque', error)
      return { success: false, error: 'Erro inesperado ao consultar o histórico de movimentações.' }
    }
  },

  async recordMovement(
    organizationId: UUID,
    inventoryItemId: UUID,
    movement: {
      type: string
      direction: 'in' | 'out'
      quantity: string
      reason: string
      unitPrice: string
      documentReference: string
      supplierId: string
      movedAt: string
      idempotencyKey?: string
    },
  ): Promise<ServiceResult<void>> {
    return runIdempotentOperation(
      `inventory:movement:${inventoryItemId}:${movement.direction}`,
      async (idempotencyKey) => {
        try {
          const { error } = await supabase.rpc('record_inventory_movement', {
            p_organization_id: organizationId,
            p_inventory_item_id: inventoryItemId,
            p_movement_type: movement.type,
            p_direction: movement.direction,
            p_quantity: movement.quantity,
            p_reason: movement.reason.trim(),
            p_unit_price: movement.unitPrice || null,
            p_document_reference: movement.documentReference.trim() || null,
            p_supplier_id: movement.supplierId || null,
            p_moved_at: movement.movedAt || new Date().toISOString(),
            p_idempotency_key: idempotencyKey,
          })
          if (error) {
            logger.error('Erro ao registrar movimentação do estoque', error)
            if (error.code === 'P0001' && error.message.includes('INSUFFICIENT_STOCK')) {
              return {
                success: false,
                error: 'Seu estoque foi atualizado em outra operação. A quantidade informada é maior que o saldo disponível.',
              }
            }
            if (error.code === '42501') {
              return {
                success: false,
                error: 'Seu usuário não tem permissão para movimentar o estoque.',
              }
            }
            return { success: false, error: 'Não foi possível registrar a movimentação.' }
          }
          crossTabSync.publishDataChanged('inventory', organizationId, 'updated', inventoryItemId)
          crossTabSync.publishDataChanged('inventory', organizationId, 'updated', inventoryItemId)
      return { success: true, data: undefined }
        } catch (error) {
          logger.error('Exceção ao registrar movimentação do estoque', error)
          return { success: false, error: 'Erro inesperado ao registrar movimentação.' }
        }
      },
      { explicitKey: movement.idempotencyKey, preserveKeyOnError: true },
    )
  },

  async saveSuppliers(
    organizationId: UUID,
    inventoryItemId: UUID,
    supplierIds: string[],
    params: InventoryItemParams,
  ): Promise<ServiceResult<void>> {
    try {
      const { error: deleteError } = await supabase
        .from('inventory_item_suppliers')
        .delete()
        .eq('organization_id', organizationId)
        .eq('inventory_item_id', inventoryItemId)
      if (deleteError) {
        logger.error('Erro ao atualizar fornecedores do material', deleteError)
        return {
          success: false,
          error: 'O material foi salvo, mas não foi possível atualizar os fornecedores.',
        }
      }

      const uniqueSupplierIds = [...new Set([params.supplierId, ...supplierIds].filter(Boolean))]
      if (uniqueSupplierIds.length === 0) return { success: true, data: undefined }

      const { error } = await supabase.from('inventory_item_suppliers').insert(
        uniqueSupplierIds.map((supplierId) => ({
          organization_id: organizationId,
          inventory_item_id: inventoryItemId,
          supplier_id: supplierId,
          supplier_product_code: params.supplierProductCode.trim() || null,
          purchase_price: params.purchasePrice || '0',
          lead_time_days: params.leadTimeDays ? Number(params.leadTimeDays) : null,
        })),
      )
      if (error) {
        logger.error('Erro ao salvar fornecedores do material', error)
        return {
          success: false,
          error: 'O material foi salvo, mas não foi possível vincular os fornecedores.',
        }
      }
      crossTabSync.publishDataChanged('inventory', organizationId, 'updated', inventoryItemId)
      return { success: true, data: undefined }
    } catch (error) {
      logger.error('Exceção ao salvar fornecedores do material', error)
      return { success: false, error: 'Erro inesperado ao salvar fornecedores do material.' }
    }
  },
}
