import { useEffect, useMemo, useRef, useState, type SyntheticEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '@modules/auth/context/AuthContext'
import { useOrganization } from '@modules/organizations/context/OrganizationContext'
import { useModuleAccess } from '@modules/access-control/context/ModuleAccessContext'
import { supplierService } from '@modules/suppliers/services/supplier.service'
import { Button } from '@shared/components/ui/Button'
import { Card, CardContent, CardHeader } from '@shared/components/ui/Card'
import { ConfirmActionDialog } from '@shared/components/ConfirmActionDialog'
import { Input } from '@shared/components/ui/Input'
import { ListBox } from '@shared/components/ui/ListBox'
import { Switch } from '@shared/components/ui/Switch'
import { ImagePreviewModal } from '@shared/components/ui/ImagePreviewModal'
import type { InventoryItem, Supplier } from '@shared/types/common'
import { logger } from '@shared/lib/logger'
import { toMoneyInput } from '@shared/utils/monetary'
import {
  AlertTriangle,
  ArrowLeft,
  Barcode,
  Check,
  CheckCircle2,
  Copy,
  Image as ImageIcon,
  Package,
  Plus,
  Printer,
  ShoppingBag,
  ShoppingCart,
  Store,
  Tag,
  Trash2,
  Upload,
  Warehouse,
  ZoomIn,
} from 'lucide-react'
import { inventoryService, type InventoryItemParams } from '../services/inventory.service'
import { warehouseService, type Warehouse as WarehouseOption } from '../services/warehouse.service'
import {
  getBarcodeValidationError,
  getSalesIndicators,
} from '../domain/product-identification'
import { isCode128Encodable } from '../domain/barcode'
import { BarcodeSvg } from '../components/BarcodeSvg'
import { BarcodePrintLabelModal } from '../components/BarcodePrintLabelModal'
import { calculateMarginPercent, calculateSalePrice } from '../domain/pricing'
import {
  clearInventoryDraft,
  getInventoryDraftKey,
  normalizeInventoryItemParams,
  readInventoryDraft,
  writeInventoryDraft,
} from '../domain/inventory-draft'

function compressImage(
  file: File,
  maxWidth = 800,
  maxHeight = 800,
  quality = 0.85,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.readAsDataURL(file)
    reader.onload = (event) => {
      const img = new window.Image()
      img.src = event.target?.result as string
      img.onload = () => {
        let width = img.width
        let height = img.height

        if (width > height) {
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width)
            width = maxWidth
          }
        } else {
          if (height > maxHeight) {
            width = Math.round((width * maxHeight) / height)
            height = maxHeight
          }
        }

        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(event.target?.result as string)
          return
        }
        ctx.drawImage(img, 0, 0, width, height)
        resolve(canvas.toDataURL('image/jpeg', quality))
      }
      img.onerror = () => {
        reject(new Error('Falha ao carregar imagem'))
      }
    }
    reader.onerror = () => {
      reject(new Error('Falha ao ler arquivo'))
    }
  })
}

const EMPTY_FORM: InventoryItemParams = {
  supplierId: '',
  supplierIds: [],
  name: '',
  unit: '',
  quantityOnHand: '',
  minimumQuantity: '',
  unitPrice: '',
  sku: '',
  barcode: '',
  description: '',
  category: '',
  subcategory: '',
  brand: '',
  manufacturer: '',
  model: '',
  manufacturerReference: '',
  purchasePrice: '',
  extraPurchaseCost: '',
  supplierProductCode: '',
  leadTimeDays: '',
  promotionalPrice: '',
  targetMarginPercent: '',
  minimumSalePrice: '',
  maximumQuantity: '',
  idealRestockQuantity: '',
  location: '',
  warehouse: '',
  allowNegativeStock: false,
  trackExpiry: false,
  trackLot: false,
  trackSerialNumber: false,
  fiscalNcm: '',
  fiscalCest: '',
  fiscalOrigin: '',
  commercialUnit: '',
  fiscalProductCode: '',
  gtin: '',
  isActive: true,
  canSell: true,
  canPurchase: true,
  availableInStore: false,
  notes: '',
  purchaseUnit: '',
  purchaseUnitFactor: '',
  attributes: {},
  imagePath: '',
}

const STANDARD_UNITS = [
  ['UN', 'Unidade (UN)'],
  ['KG', 'Quilograma (KG)'],
  ['G', 'Grama (G)'],
  ['L', 'Litro (L)'],
  ['ML', 'Mililitro (ML)'],
  ['M', 'Metro (M)'],
  ['CM', 'Centímetro (CM)'],
  ['M2', 'Metro quadrado (M²)'],
  ['M3', 'Metro cúbico (M³)'],
  ['CX', 'Caixa (CX)'],
  ['PCT', 'Pacote (PCT)'],
  ['FD', 'Fardo (FD)'],
  ['DZ', 'Dúzia (DZ)'],
]

function getFormFromItem(item: InventoryItem): InventoryItemParams {
  const supplierId = item.supplierId || item.suppliers[0]?.supplierId || ''
  return {
    supplierId,
    supplierIds: supplierId ? [supplierId] : [],
    name: item.name,
    unit: item.unit,
    quantityOnHand: item.quantityOnHand,
    minimumQuantity: item.minimumQuantity,
    unitPrice: toMoneyInput(item.unitPrice),
    sku: item.sku,
    barcode: item.barcode ?? '',
    description: item.description ?? '',
    category: item.category ?? '',
    subcategory: item.subcategory ?? '',
    brand: item.brand ?? '',
    manufacturer: item.manufacturer ?? '',
    model: item.model ?? '',
    manufacturerReference: item.manufacturerReference ?? '',
    purchasePrice: toMoneyInput(item.purchasePrice),
    extraPurchaseCost: toMoneyInput(item.extraPurchaseCost),
    supplierProductCode: item.supplierProductCode ?? '',
    leadTimeDays: item.leadTimeDays?.toString() ?? '',
    promotionalPrice: toMoneyInput(item.promotionalPrice),
    targetMarginPercent: item.targetMarginPercent ?? '',
    minimumSalePrice: toMoneyInput(item.minimumSalePrice),
    maximumQuantity: item.maximumQuantity,
    idealRestockQuantity: item.idealRestockQuantity,
    location: item.location ?? '',
    warehouse: item.warehouse ?? '',
    allowNegativeStock: item.allowNegativeStock,
    trackExpiry: item.trackExpiry,
    trackLot: item.trackLot,
    trackSerialNumber: item.trackSerialNumber,
    fiscalNcm: item.fiscalNcm ?? '',
    fiscalCest: item.fiscalCest ?? '',
    fiscalOrigin: item.fiscalOrigin ?? '',
    commercialUnit: item.commercialUnit ?? '',
    fiscalProductCode: item.fiscalProductCode ?? '',
    gtin: item.gtin ?? '',
    isActive: item.isActive,
    canSell: item.canSell,
    canPurchase: item.canPurchase,
    availableInStore: item.availableInStore ?? false,
    notes: item.notes ?? '',
    purchaseUnit: item.purchaseUnit ?? '',
    purchaseUnitFactor: item.purchaseUnitFactor,
    attributes: item.attributes,
    imagePath: item.imagePath ?? '',
  }
}

export function InventoryFormPage() {
  const { user } = useAuth()
  const { currentOrganization } = useOrganization()
  const navigate = useNavigate()
  const {
    canCreateInventoryProduct,
    canEditInventoryProduct,
    inventoryAccessLevel,
    canAccessDashboardModule,
    canAccessSubFeature,
  } = useModuleAccess()
  const canUseMarketplaceStore =
    canAccessDashboardModule('MOD-13') && canAccessSubFeature('MOD-13_STORE')
  const { inventoryItemId } = useParams()
  const isEditing = inventoryItemId !== undefined
  const organizationId = currentOrganization?.id
  const userId = user?.id
  const draftKey =
    organizationId && userId && isEditing
      ? getInventoryDraftKey(userId, organizationId, inventoryItemId)
      : null
  const resourceKey =
    organizationId && inventoryItemId ? `${organizationId}:${inventoryItemId}` : null
  const [form, setForm] = useState<InventoryItemParams>(() => ({
    ...EMPTY_FORM,
  }))
  const [barcodeUnavailable, setBarcodeUnavailable] = useState(false)
  const [isGeneratingBarcode, setIsGeneratingBarcode] = useState(false)
  const [barcodeCopied, setBarcodeCopied] = useState(false)
  const [isBarcodePrintOpen, setIsBarcodePrintOpen] = useState(false)
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [availableCategories, setAvailableCategories] = useState<string[]>([])
  const [isAddCategoryOpen, setIsAddCategoryOpen] = useState(false)
  const [newCategoryName, setNewCategoryName] = useState('')

  useEffect(() => {
    if (!organizationId) return
    let active = true
    const storageKey = `inventory_custom_categories_${organizationId}`

    const loadCategories = async () => {
      const catSet = new Set<string>()
      try {
        const raw = localStorage.getItem(storageKey)
        if (raw) {
          const parsed = JSON.parse(raw)
          if (Array.isArray(parsed)) {
            for (const c of parsed) {
              if (typeof c === 'string' && c.trim()) catSet.add(c.trim())
            }
          }
        }
      } catch {
        // ignore
      }

      const res = await inventoryService.list(organizationId)
      if (active && res.success && res.data) {
        for (const item of res.data) {
          if (item.category?.trim()) catSet.add(item.category.trim())
        }
      }

      if (active) {
        setAvailableCategories(Array.from(catSet).sort((a, b) => a.localeCompare(b)))
      }
    }

    void loadCategories()
    return () => {
      active = false
    }
  }, [organizationId])

  const categoryOptions = useMemo(() => {
    const set = new Set(availableCategories)
    if (form.category?.trim()) {
      set.add(form.category.trim())
    }
    return Array.from(set)
      .sort((a, b) => a.localeCompare(b))
      .map((cat) => ({ value: cat, label: cat }))
  }, [availableCategories, form.category])

  const handleSaveNewCategory = () => {
    const trimmed = newCategoryName.trim()
    if (!trimmed) return
    if (organizationId) {
      const storageKey = `inventory_custom_categories_${organizationId}`
      try {
        const raw = localStorage.getItem(storageKey)
        const existing: string[] = raw ? JSON.parse(raw) : []
        if (!existing.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
          localStorage.setItem(storageKey, JSON.stringify([...existing, trimmed]))
        }
      } catch {
        // ignore
      }
    }
    setAvailableCategories((prev) =>
      prev.some((c) => c.toLowerCase() === trimmed.toLowerCase())
        ? prev
        : [...prev, trimmed].sort((a, b) => a.localeCompare(b)),
    )
    updateForm('category', trimmed)
    setNewCategoryName('')
    setIsAddCategoryOpen(false)
  }
  const [currentQuantity, setCurrentQuantity] = useState('0')
  const [formError, setFormError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [missingFields, setMissingFields] = useState<
    Array<{ label: string; message: string; fieldId?: string }>
  >([])
  const formErrorRef = useRef<HTMLDivElement>(null)
  const [supplierError, setSupplierError] = useState('')
  const [draftStorageWarning, setDraftStorageWarning] = useState('')
  const [draftHydratedKey, setDraftHydratedKey] = useState<string | null>(null)
  const [loadedKey, setLoadedKey] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const isSubmittingRef = useRef(false)
  const hasLoggedStorageError = useRef(false)
  const [warehouses, setWarehouses] = useState<WarehouseOption[]>([])
  const [isCreatingWarehouse, setIsCreatingWarehouse] = useState(false)
  const [newWarehouseName, setNewWarehouseName] = useState('')
  const [warehouseError, setWarehouseError] = useState('')
  const [isSavingWarehouse, setIsSavingWarehouse] = useState(false)
  const [pendingFlagChange, setPendingFlagChange] = useState<{
    field: 'allowNegativeStock' | 'canSell' | 'canPurchase' | 'isActive' | 'availableInStore'
    nextValue: boolean
  } | null>(null)
  const [previewImage, setPreviewImage] = useState<string | null>(null)
  const [generatedNextCode, setGeneratedNextCode] = useState('')

  const handleFlagToggle = (
    field: 'allowNegativeStock' | 'canSell' | 'canPurchase' | 'isActive' | 'availableInStore',
    nextValue: boolean,
  ) => {
    setPendingFlagChange({ field, nextValue })
  }

  const getFlagConfirmDetails = (
    field: 'allowNegativeStock' | 'canSell' | 'canPurchase' | 'isActive' | 'availableInStore',
    nextValue: boolean,
  ) => {
    switch (field) {
      case 'availableInStore':
        return {
          title: nextValue ? 'Disponibilizar na loja virtual?' : 'Remover da loja virtual?',
          description: nextValue
            ? 'Ao disponibilizar na loja, o produto aparecerá no Marketplace caso possua estoque disponível. Deseja confirmar?'
            : 'Ao desativar, o produto não deverá mais aparecer no Marketplace. Deseja confirmar?',
          confirmLabel: nextValue ? 'Sim, disponibilizar' : 'Sim, remover',
        }
      case 'allowNegativeStock':
        return {
          title: nextValue ? 'Permitir saldo negativo?' : 'Bloquear saldo negativo?',
          description: nextValue
            ? 'Ao habilitar o saldo negativo, o sistema permitirá realizar vendas e saídas deste produto mesmo quando o estoque atual estiver zerado ou insuficiente. Deseja confirmar a habilitação?'
            : 'Ao desabilitar o saldo negativo, o sistema impedirá vendas e saídas se a quantidade em estoque for insuficiente. Deseja confirmar o bloqueio de saldo negativo?',
          confirmLabel: nextValue ? 'Sim, habilitar' : 'Sim, desabilitar',
        }
      case 'canSell':
        return {
          title: nextValue ? 'Habilitar venda do material?' : 'Desabilitar venda do material?',
          description: nextValue
            ? 'Ao habilitar a venda, o material ficará disponível para seleção no catálogo, PDV e pedidos de venda. Deseja confirmar?'
            : 'Ao desabilitar a venda, o material não poderá mais ser vendido ou selecionado em novos pedidos de venda. Deseja confirmar?',
          confirmLabel: nextValue ? 'Sim, habilitar venda' : 'Sim, desabilitar venda',
        }
      case 'canPurchase':
        return {
          title: nextValue ? 'Habilitar compra do material?' : 'Desabilitar compra do material?',
          description: nextValue
            ? 'Ao habilitar a compra, o material poderá receber ordens de compra e novas entradas de estoque. Deseja confirmar?'
            : 'Ao desabilitar a compra, o sistema não permitirá emitir novas ordens de compra ou dar entrada deste material por compras. Deseja confirmar?',
          confirmLabel: nextValue ? 'Sim, habilitar compra' : 'Sim, desabilitar compra',
        }
      case 'isActive':
        return {
          title: nextValue ? 'Reativar material?' : 'Desativar material?',
          description: nextValue
            ? 'Ao reativar este material, ele voltará a ficar disponível para movimentações de estoque e inclusão em novos orçamentos. Deseja confirmar a reativação?'
            : 'Ao desativar este material, ele não poderá mais receber movimentações de estoque nem ser incluído em novos orçamentos. O histórico de movimentações é preservado e você poderá reativá-lo a qualquer momento. Deseja confirmar a desativação?',
          confirmLabel: nextValue ? 'Sim, reativar' : 'Sim, desativar',
        }
    }
  }

  useEffect(() => {
    if (!organizationId) return
    let active = true
    void warehouseService.list(organizationId).then((result) => {
      if (!active) return
      if (result.success) {
        setWarehouses(result.data)
        setWarehouseError('')
      } else {
        setWarehouseError(result.error)
      }
    })
    return () => {
      active = false
    }
  }, [organizationId])

  useEffect(() => {
    if (!organizationId || !userId) return
    const active = { current: true }
    const isActive = () => active.current
    const activeDraftKey = getInventoryDraftKey(userId, organizationId, inventoryItemId)

    const loadForm = async () => {
      setFormError('')

      try {
        if (inventoryItemId === undefined) {
          clearInventoryDraft(activeDraftKey)
          setForm({ ...EMPTY_FORM })
          setBarcodeUnavailable(false)
          setCurrentQuantity('0')
          setDraftHydratedKey(null)
          setDraftStorageWarning('')

          const suppliersResult = await supplierService.list(organizationId)
          if (!isActive()) return
          if (suppliersResult.success) {
            setSuppliers(suppliersResult.data)
            setSupplierError('')
          } else {
            setSupplierError(suppliersResult.error)
          }

          const nextCodeResult = await inventoryService.getNextCode(organizationId)
          if (!isActive()) return
          if (nextCodeResult.success) {
            setGeneratedNextCode(nextCodeResult.data)
          }
          return
        }

        const savedDraft = readInventoryDraft(activeDraftKey)
        if (savedDraft.status === 'unavailable') {
          setDraftStorageWarning(
            'O armazenamento desta aba está indisponível; o rascunho não poderá ser preservado.',
          )
        } else if (savedDraft.status === 'invalid' || savedDraft.status === 'expired') {
          setDraftStorageWarning('O rascunho anterior expirou ou estava inválido e foi descartado.')
        } else {
          setDraftStorageWarning('')
        }

        const [suppliersResult, result] = await Promise.all([
          supplierService.list(organizationId),
          inventoryService.getById(organizationId, inventoryItemId),
        ])
        if (!isActive()) return
        if (suppliersResult.success) {
          setSuppliers(suppliersResult.data)
          setSupplierError('')
        } else {
          setSupplierError(suppliersResult.error)
        }

        if (result.success) {
          setCurrentQuantity(result.data.quantityOnHand)
          const loadedForm =
            savedDraft.status === 'draft' ? savedDraft.form : getFormFromItem(result.data)
          setForm(loadedForm)
          setBarcodeUnavailable(!loadedForm.barcode.trim())
        } else {
          setCurrentQuantity('0')
          const loadedForm =
            savedDraft.status === 'draft' ? savedDraft.form : { ...EMPTY_FORM }
          setForm(loadedForm)
          setBarcodeUnavailable(false)
          setFormError(result.error)
        }
        setDraftHydratedKey(activeDraftKey)
        setLoadedKey(`${organizationId}:${inventoryItemId}`)
      } catch (error) {
        if (!isActive()) return
        logger.error('Falha ao carregar o formulário do estoque', error)
        setFormError('Não foi possível carregar os dados do formulário. Tente novamente.')
        setDraftHydratedKey(activeDraftKey)
        if (inventoryItemId) setLoadedKey(`${organizationId}:${inventoryItemId}`)
      }
    }
    void loadForm()
    return () => {
      active.current = false
    }
  }, [organizationId, userId, inventoryItemId])

  const persistDraft = (nextForm: InventoryItemParams) => {
    if (!isEditing || !draftKey || draftHydratedKey !== draftKey) return
    if (!writeInventoryDraft(draftKey, nextForm)) {
      setDraftStorageWarning(
        'O salvamento automático do rascunho nesta aba falhou. Isso não impede salvar o material; clique em “Salvar alterações” para enviar.',
      )
      if (!hasLoggedStorageError.current) {
        logger.warn('Não foi possível preservar o rascunho do estoque nesta sessão.')
        hasLoggedStorageError.current = true
      }
      return
    }
    hasLoggedStorageError.current = false
    setDraftStorageWarning('')
  }

  const isLoading =
    isEditing && !!draftKey && (draftHydratedKey !== draftKey || loadedKey !== resourceKey)
  const salesIndicators = useMemo(
    () => getSalesIndicators(form.purchasePrice, form.unitPrice),
    [form.purchasePrice, form.unitPrice],
  )

  const expirationWarning = useMemo(() => {
    const hasNoExp = form.attributes?.has_no_expiration === 'true'
    const expDate = form.attributes?.expiration_date ?? ''
    if (hasNoExp || !expDate) return null

    const [y, m, d] = expDate.slice(0, 10).split('-').map(Number)
    if (!y || !m || !d) return null
    const target = new Date(y, m - 1, d)
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    target.setHours(0, 0, 0, 0)
    const diff = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))
    if (diff > 5) return null

    const formattedDate = expDate.slice(0, 10).split('-').reverse().join('/')
    if (diff < 0) {
      return `Este produto encontra-se vencido desde ${formattedDate}.`
    }
    if (diff === 0) {
      return `Este produto encontra-se prestes a vencer (vence hoje, ${formattedDate}).`
    }
    return `Este produto encontra-se prestes a vencer (validade ${formattedDate} — faltam ${diff} ${diff === 1 ? 'dia' : 'dias'}).`
  }, [form.attributes?.expiration_date, form.attributes?.has_no_expiration])

  const updateFormFields = (changes: Partial<InventoryItemParams>) => {
    const updatedForm = { ...form, ...changes }
    setForm(updatedForm)
    persistDraft(updatedForm)
    const changedKeys = Object.keys(changes)
    if (changedKeys.length > 0) {
      setFieldErrors((prev) => {
        const hasAny = changedKeys.some((key) => key in prev)
        if (!hasAny) return prev
        const next = { ...prev }
        for (const key of changedKeys) {
          delete next[key]
        }
        return next
      })
    }
  }

  const updateForm = <K extends keyof InventoryItemParams>(
    field: K,
    value: InventoryItemParams[K],
  ) => {
    updateFormFields({ [field]: value })
  }

  const handleImageFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setFormError('Por favor, selecione um arquivo de imagem válido (JPG, PNG ou WebP).')
      return
    }
    try {
      const compressedDataUrl = await compressImage(file, 800, 800, 0.85)
      updateForm('imagePath', compressedDataUrl)
      setFormError('')
    } catch {
      setFormError('Não foi possível carregar a imagem selecionada.')
    }
  }

  const handleCreateWarehouse = async () => {
    if (!organizationId) return
    const name = newWarehouseName.trim()
    if (!name) {
      setWarehouseError('Informe o nome do depósito.')
      return
    }
    const existing = warehouses.find((w) => w.name.toLowerCase() === name.toLowerCase())
    if (existing) {
      updateForm('warehouse', existing.name)
      setIsCreatingWarehouse(false)
      setNewWarehouseName('')
      setWarehouseError('')
      return
    }
    setIsSavingWarehouse(true)
    const result = await warehouseService.create(organizationId, name)
    setIsSavingWarehouse(false)
    if (!result.success) {
      setWarehouseError(result.error)
      return
    }
    setWarehouses((current) =>
      [...current, result.data].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    )
    updateForm('warehouse', result.data.name)
    setIsCreatingWarehouse(false)
    setNewWarehouseName('')
    setWarehouseError('')
  }

  const handleGenerateBarcode = async () => {
    if (!currentOrganization) return
    setIsGeneratingBarcode(true)
    try {
      const result = await inventoryService.generateUniqueBarcode(currentOrganization.id)
      if (!result.success) {
        setFieldErrors((prev) => ({ ...prev, barcode: result.error }))
        return
      }
      setBarcodeUnavailable(false)
      setFieldErrors((prev) => {
        const next = { ...prev }
        delete next.barcode
        return next
      })
      updateForm('barcode', result.data)
    } finally {
      setIsGeneratingBarcode(false)
    }
  }

  const handleCopyBarcode = async () => {
    const code = form.barcode.trim()
    if (!code) return
    try {
      await navigator.clipboard.writeText(code)
      setBarcodeCopied(true)
      window.setTimeout(() => {
        setBarcodeCopied(false)
      }, 2000)
    } catch (error) {
      logger.warn(
        'Não foi possível copiar o código de barras para a área de transferência.',
        error instanceof Error ? { error: error.message } : undefined,
      )
    }
  }

  const handleSubmit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isSubmittingRef.current) return
    if (!currentOrganization) {
      setFormError('Selecione uma organização antes de salvar o material.')
      return
    }

    if (isEditing && !canEditInventoryProduct) {
      setFormError('Seu nível de acesso não permite editar produtos existentes.')
      return
    }
    if (!isEditing && !canCreateInventoryProduct) {
      setFormError('Seu nível de acesso não permite cadastrar novos produtos.')
      return
    }

    const submittedForm = normalizeInventoryItemParams(form)
    if (!submittedForm) {
      setMissingFields([])
      setFormError('Os dados do formulário estão inválidos. Revise os campos e tente novamente.')
      return
    }

    const nextFieldErrors: Record<string, string> = {}
    const issues: Array<{ label: string; message: string; fieldId?: string }> = []

    if (submittedForm.name.trim().length < 2) {
      const msg = 'Informe o nome do produto (mínimo de 2 caracteres).'
      nextFieldErrors.name = msg
      issues.push({ label: 'Nome do produto', message: msg, fieldId: 'inventory-name' })
    }
    if (!submittedForm.unit.trim()) {
      const msg = 'Selecione a unidade usada no saldo.'
      nextFieldErrors.unit = msg
      issues.push({ label: 'Unidade usada no saldo', message: msg, fieldId: 'inventory-unit' })
    }
    const salePriceNum = Number(submittedForm.unitPrice)
    if (!submittedForm.unitPrice.trim() || !Number.isFinite(salePriceNum) || salePriceNum <= 0) {
      const msg = 'O preço de venda é obrigatório e deve ser maior que zero.'
      nextFieldErrors.unitPrice = msg
      issues.push({ label: 'Preço de venda', message: msg, fieldId: 'inventory-sale-price' })
    }
    const barcodeValidationError = getBarcodeValidationError(submittedForm.barcode)
    if (barcodeValidationError) {
      nextFieldErrors.barcode = barcodeValidationError
      issues.push({
        label: 'Código de barras',
        message: barcodeValidationError,
        fieldId: 'inventory-barcode',
      })
    }

    const nonNegativeChecks: Array<{
      key: keyof InventoryItemParams
      label: string
      value: string
      fieldId?: string
    }> = [
      { key: 'quantityOnHand', label: 'Saldo atual', value: submittedForm.quantityOnHand },
      { key: 'minimumQuantity', label: 'Estoque mínimo', value: submittedForm.minimumQuantity, fieldId: 'inventory-min-qty' },
      { key: 'maximumQuantity', label: 'Estoque máximo', value: submittedForm.maximumQuantity, fieldId: 'inventory-max-qty' },
      { key: 'idealRestockQuantity', label: 'Quantidade ideal para reposição', value: submittedForm.idealRestockQuantity },
      { key: 'purchasePrice', label: 'Preço de compra', value: submittedForm.purchasePrice },
      { key: 'extraPurchaseCost', label: 'Custo adicional de compra', value: submittedForm.extraPurchaseCost },
      { key: 'promotionalPrice', label: 'Preço promocional', value: submittedForm.promotionalPrice },
      { key: 'targetMarginPercent', label: 'Margem alvo (%)', value: submittedForm.targetMarginPercent },
      { key: 'minimumSalePrice', label: 'Preço mínimo de venda', value: submittedForm.minimumSalePrice },
      { key: 'leadTimeDays', label: 'Prazo médio de reposição (dias)', value: submittedForm.leadTimeDays, fieldId: 'inventory-lead-time' },
    ]
    for (const check of nonNegativeChecks) {
      if (check.value.trim() !== '' && (!Number.isFinite(Number(check.value)) || Number(check.value) < 0)) {
        const msg = 'Deve ser um número igual ou maior que zero.'
        nextFieldErrors[check.key] = msg
        issues.push({ label: check.label, message: msg, fieldId: check.fieldId })
      }
    }

    if (
      Number(submittedForm.maximumQuantity) > 0 &&
      Number(submittedForm.minimumQuantity) > Number(submittedForm.maximumQuantity)
    ) {
      const msg = 'O estoque máximo não pode ser menor que o estoque mínimo.'
      nextFieldErrors.maximumQuantity = msg
      issues.push({ label: 'Estoque máximo', message: msg, fieldId: 'inventory-max-qty' })
    }
    if (Number(currentQuantity) < 0 && !form.allowNegativeStock) {
      const msg =
        'Ajuste o saldo para zero ou positivo antes de desativar a permissão de estoque negativo.'
      nextFieldErrors.quantityOnHand = msg
      issues.push({ label: 'Saldo atual', message: msg })
    }
    const purchaseUnitFactor = submittedForm.purchaseUnitFactor.trim() || '1'
    if (
      !Number.isFinite(Number(purchaseUnitFactor)) ||
      Number(purchaseUnitFactor) <= 0
    ) {
      const msg = 'O fator da unidade de compra deve ser maior que zero.'
      nextFieldErrors.purchaseUnitFactor = msg
      issues.push({
        label: 'Unidades de estoque na compra',
        message: msg,
        fieldId: 'inventory-purchase-factor',
      })
    }
    if (submittedForm.leadTimeDays && !Number.isInteger(Number(submittedForm.leadTimeDays))) {
      const msg = 'O prazo de reposição deve ser informado em dias inteiros.'
      nextFieldErrors.leadTimeDays = msg
      issues.push({
        label: 'Prazo médio de reposição (dias)',
        message: msg,
        fieldId: 'inventory-lead-time',
      })
    }

    if (issues.length > 0) {
      setFieldErrors(nextFieldErrors)
      setMissingFields(issues)
      setFormError('Para concluir o cadastro, preencha ou corrija o que está faltando:')
      const firstFieldId = issues.find((item) => item.fieldId)?.fieldId
      requestAnimationFrame(() => {
        const target = firstFieldId ? document.getElementById(firstFieldId) : null
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'center' })
          if (typeof (target as HTMLElement).focus === 'function') {
            ;(target as HTMLElement).focus({ preventScroll: true })
          }
        } else {
          formErrorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        }
      })
      return
    }

    isSubmittingRef.current = true
    setIsSaving(true)
    setFormError('')
    setFieldErrors({})
    setMissingFields([])
    try {
      const normalizedBarcode = submittedForm.barcode.trim()
      if (normalizedBarcode) {
        const availability = await inventoryService.isBarcodeAvailable(
          currentOrganization.id,
          normalizedBarcode,
          isEditing ? inventoryItemId : undefined,
        )
        if (!availability.success) {
          setFormError(availability.error)
          return
        }
        if (!availability.data) {
          const duplicateMsg = 'Já existe um produto com esse código de barras cadastrado.'
          setFieldErrors({ barcode: duplicateMsg })
          setMissingFields([
            { label: 'Código de barras', message: duplicateMsg, fieldId: 'inventory-barcode' },
          ])
          setFormError('Para concluir o cadastro, corrija o código de barras duplicado:')
          requestAnimationFrame(() => {
            const target = document.getElementById('inventory-barcode')
            if (target) {
              target.scrollIntoView({ behavior: 'smooth', block: 'center' })
              target.focus({ preventScroll: true })
            }
          })
          return
        }
      }

      const params = {
        ...submittedForm,
        sku: isEditing ? submittedForm.sku : generatedNextCode,
        quantityOnHand: submittedForm.quantityOnHand.trim() || '0',
        minimumQuantity: submittedForm.minimumQuantity.trim() || '0',
        unitPrice: submittedForm.unitPrice.trim() || '0.00',
        purchasePrice: submittedForm.purchasePrice.trim() || '0.00',
        extraPurchaseCost: submittedForm.extraPurchaseCost.trim() || '0.00',
        maximumQuantity: submittedForm.maximumQuantity.trim() || '0',
        idealRestockQuantity: submittedForm.idealRestockQuantity.trim() || '0',
        purchaseUnitFactor,
        supplierId: submittedForm.supplierIds[0] ?? submittedForm.supplierId,
      }
      const result =
        isEditing && inventoryItemId
          ? await inventoryService.update(currentOrganization.id, inventoryItemId, params)
          : await inventoryService.create(currentOrganization.id, params, {
              allowMergeExisting: false,
            })

      if (!result.success) {
        if (result.error.toLowerCase().includes('código de barras')) {
          setFieldErrors({ barcode: result.error })
        }
        setFormError(result.error)
        return
      }
      if (draftKey) {
        if (!clearInventoryDraft(draftKey)) {
          logger.warn('O produto foi salvo, mas o rascunho da sessão não pôde ser removido.')
          setDraftStorageWarning(
            'O material foi salvo, mas não foi possível limpar o rascunho automático desta aba.',
          )
        }
        setDraftHydratedKey(null)
      }
      void navigate('/orcafacil/inventory/search')
    } catch (error) {
      logger.error('Falha inesperada ao salvar material do estoque', error)
      setFormError('Não foi possível salvar o material. Tente novamente.')
    } finally {
      isSubmittingRef.current = false
      setIsSaving(false)
    }
  }

  if (isEditing && !canEditInventoryProduct) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center gap-3">
          <Link
            to="/orcafacil/inventory/search"
            className="rounded-lg p-2 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700"
            aria-label="Voltar ao estoque"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">Estoque</h1>
        </div>
        <Card className="rounded-2xl border-amber-200 bg-amber-50/50 p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
            <AlertTriangle className="h-7 w-7" aria-hidden="true" />
          </div>
          <h3 className="text-lg font-bold text-gray-900">Acesso Restrito ao Estoque</h3>
          <p className="mt-2 text-sm text-gray-600 max-w-md mx-auto">
            Seu nível de acesso atual ({inventoryAccessLevel === 1 ? 'Nível 1 — Apenas Consulta' : 'Nível 2 — Consulta e Cadastro'}) não permite editar produtos existentes.
            A edição de produtos é permitida exclusivamente para o <strong>Nível 3 (Acesso Geral)</strong>.
          </p>
          <div className="mt-6">
            <Button onClick={() => void navigate('/orcafacil/inventory/search')}>
              Voltar à consulta de estoque
            </Button>
          </div>
        </Card>
      </div>
    )
  }

  if (!isEditing && !canCreateInventoryProduct) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center gap-3">
          <Link
            to="/orcafacil/inventory/search"
            className="rounded-lg p-2 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700"
            aria-label="Voltar ao estoque"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">Estoque</h1>
        </div>
        <Card className="rounded-2xl border-amber-200 bg-amber-50/50 p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
            <AlertTriangle className="h-7 w-7" aria-hidden="true" />
          </div>
          <h3 className="text-lg font-bold text-gray-900">Acesso Restrito ao Estoque</h3>
          <p className="mt-2 text-sm text-gray-600 max-w-md mx-auto">
            Seu nível de acesso atual (<strong>Nível 1 — Apenas Consulta</strong>) não permite cadastrar novos produtos.
            Para cadastrar produtos, solicite ao administrador a liberação do <strong>Nível 2</strong> ou <strong>Nível 3</strong>.
          </p>
          <div className="mt-6">
            <Button onClick={() => void navigate('/orcafacil/inventory/search')}>
              Voltar à consulta de estoque
            </Button>
          </div>
        </Card>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center gap-3">
        <Link
          to="/orcafacil/inventory/search"
          className="rounded-lg p-2 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700"
          aria-label="Voltar ao estoque"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </Link>
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-gray-900">
              {isEditing ? 'Editar Produto' : 'Cadastrar Produto'}
            </h1>
            {isEditing && form.sku ? (
              <span className="rounded-md border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-700">
                Cód. #{form.sku}
              </span>
            ) : generatedNextCode ? (
              <span className="rounded-md border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-700">
                Próximo Cód. #{generatedNextCode}
              </span>
            ) : null}
          </div>
          <p className="text-sm text-gray-500">
            Informe a unidade usada para controlar o saldo, como metro, quilo ou litro.
          </p>
        </div>
      </div>

      {isLoading ? (
        <Card>
          <CardContent className="p-8 text-center text-sm text-gray-500">
            Carregando material...
          </CardContent>
        </Card>
      ) : (
        <form noValidate onSubmit={(event) => void handleSubmit(event)} className="space-y-6">
          {expirationWarning && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-red-300 bg-red-50 p-4 text-sm font-medium text-red-800 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
              <span>
                <strong>Alerta de validade:</strong> {expirationWarning}
              </span>
            </div>
          )}
          {formError && (
            <div
              ref={formErrorRef}
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
            >
              <p className="font-medium">{formError}</p>
              {missingFields.length > 0 && (
                <ul className="mt-2 list-disc space-y-1 pl-5 text-xs sm:text-sm">
                  {missingFields.map((item, idx) => (
                    <li key={`${item.label}-${idx}`}>
                      {item.fieldId ? (
                        <button
                          type="button"
                          onClick={() => {
                            const el = document.getElementById(item.fieldId!)
                            el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
                            if (el && typeof el.focus === 'function') {
                              el.focus({ preventScroll: true })
                            }
                          }}
                          className="font-semibold underline hover:text-red-900"
                        >
                          {item.label}
                        </button>
                      ) : (
                        <span className="font-semibold">{item.label}</span>
                      )}
                      : {item.message}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {supplierError && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
              Não foi possível carregar os fornecedores: {supplierError}
            </div>
          )}
          {draftStorageWarning && (
            <div
              role="status"
              className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"
            >
              {draftStorageWarning}
            </div>
          )}

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Package className="h-4 w-4 text-blue-600" aria-hidden="true" />
                <div>
                  <h2 className="text-sm font-semibold text-gray-900">Informações básicas</h2>
                  <p className="text-xs text-gray-500">Comece pelo que identifica o produto.</p>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Foto do produto */}
              <div
                className={`flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6 rounded-2xl border-2 border-gray-200/90 bg-gray-50/70 p-4 transition-all ${
                  form.imagePath ? 'sm:p-6 shadow-sm' : 'sm:p-4'
                }`}
              >
                {form.imagePath ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (form.imagePath) {
                        setPreviewImage(form.imagePath)
                      }
                    }}
                    className="group relative flex h-36 w-36 sm:h-44 sm:w-44 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-2xl border-2 border-gray-200 bg-white shadow-md transition hover:border-blue-400 hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    title="Clique para ampliar a foto"
                    aria-label="Ampliar foto do produto"
                  >
                    <img
                      src={form.imagePath}
                      alt={form.name || 'Foto do produto'}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 transition group-hover:opacity-100">
                      <ZoomIn className="h-8 w-8 text-white drop-shadow" aria-hidden="true" />
                    </div>
                  </button>
                ) : (
                  <div className="flex h-14 w-14 sm:h-16 sm:w-16 shrink-0 flex-col items-center justify-center rounded-xl border-2 border-dashed border-gray-300 bg-white text-gray-400">
                    <ImageIcon className="h-5 w-5 stroke-[1.5]" aria-hidden="true" />
                    <span className="text-[10px] font-medium text-gray-400 mt-0.5">Sem foto</span>
                  </div>
                )}

                <div className="flex-1 space-y-3">
                  <div>
                    <span className="text-base font-bold text-gray-900">Foto do produto</span>
                    <p className="mt-1 text-xs sm:text-sm text-gray-500">
                      Adicione uma foto em boa resolução para identificar visualmente o item no estoque, na listagem de consulta e nos orçamentos.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-gray-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-gray-700 shadow-sm transition hover:bg-gray-100 hover:text-blue-600">
                      <Upload className="h-4 w-4" aria-hidden="true" />
                      <span>{form.imagePath ? 'Alterar foto' : 'Carregar foto do produto'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/jpg"
                        className="sr-only"
                        onChange={(e) => {
                          const file = e.target.files?.[0]
                          if (!file) return
                          void handleImageFile(file)
                        }}
                      />
                    </label>

                    {form.imagePath && (
                      <button
                        type="button"
                        onClick={() => {
                          updateForm('imagePath', '')
                        }}
                        className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-red-600 shadow-sm transition hover:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        Remover foto
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                id="inventory-name"
                label="Nome do produto *"
                placeholder="Ex.: Cabo elétrico flexível"
                minLength={2}
                value={form.name}
                error={fieldErrors.name}
                onChange={(event) => {
                  updateForm('name', event.target.value)
                }}
                required
              />
              <Input
                label="Código do produto"
                placeholder={isEditing ? '' : 'Gerado automaticamente'}
                helperText={
                  isEditing
                    ? 'Código sequencial exclusivo do produto (gerado automaticamente).'
                    : 'Código numérico sequencial gerado automaticamente de 1 em 1.'
                }
                value={form.sku ? `#${form.sku}` : (generatedNextCode ? `#${generatedNextCode}` : '')}
                disabled
              />
              <div className="space-y-2.5 sm:col-span-2">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                  <div className="flex-1 min-w-0">
                    <Input
                      id="inventory-barcode"
                      label="Código de barras"
                      placeholder="Digite, leia com leitor USB ou gere um código interno"
                      helperText="Aceita padrão Code 128 (números e letras) ou códigos comerciais EAN/UPC."
                      value={form.barcode}
                      error={fieldErrors.barcode}
                      onChange={(event) => {
                        setBarcodeUnavailable(false)
                        updateForm('barcode', event.target.value)
                      }}
                      maxLength={50}
                      disabled={barcodeUnavailable}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void handleGenerateBarcode()}
                    disabled={isGeneratingBarcode || isSaving}
                    className="shrink-0 gap-1.5 sm:mb-[22px]"
                  >
                    <Barcode className="h-4 w-4" aria-hidden="true" />
                    {isGeneratingBarcode ? 'Gerando...' : 'Gerar código'}
                  </Button>
                </div>

                {!barcodeUnavailable &&
                  form.barcode.trim() !== '' &&
                  isCode128Encodable(form.barcode.trim()) &&
                  !getBarcodeValidationError(form.barcode) && (
                    <div className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-gray-50/80 p-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex flex-col items-start gap-1.5">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700 ring-1 ring-inset ring-blue-700/10">
                            Padrão Code 128
                          </span>
                          {form.barcode.trim().startsWith('INT-') && (
                            <span className="inline-flex items-center rounded-md bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-700">
                              Identificação interna
                            </span>
                          )}
                        </div>
                        <BarcodeSvg value={form.barcode.trim()} height={46} />
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void handleCopyBarcode()}
                          className="gap-1.5"
                        >
                          {barcodeCopied ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                              Copiado!
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              Copiar código
                            </>
                          )}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setIsBarcodePrintOpen(true)
                          }}
                          className="gap-1.5"
                        >
                          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                          Imprimir etiqueta
                        </Button>
                      </div>
                    </div>
                  )}

                <label className="flex items-center gap-2 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    checked={barcodeUnavailable}
                    onChange={(event) => {
                      const unavailable = event.target.checked
                      setBarcodeUnavailable(unavailable)
                      if (unavailable) updateForm('barcode', '')
                    }}
                    className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                  Este produto não possui código de barra válido.
                </label>
              </div>
              <ListBox
                id="inventory-unit"
                label="Unidade usada no saldo *"
                placeholder="Selecione uma unidade"
                searchPlaceholder="Buscar unidade..."
                searchable
                helperText="É a unidade usada para controlar e movimentar o estoque."
                value={form.unit}
                error={fieldErrors.unit}
                onChange={(value) => {
                  updateForm('unit', typeof value === 'string' ? value : (value[0] ?? ''))
                }}
                options={STANDARD_UNITS.map(([value, label]) => ({ value, label }))}
              />
              <div className="flex items-end gap-2">
                <div className="flex-1 min-w-0">
                  <ListBox
                    label="Categoria"
                    placeholder="Selecione uma categoria..."
                    searchPlaceholder="Buscar categoria..."
                    searchable
                    value={form.category}
                    onChange={(value) => {
                      updateForm('category', typeof value === 'string' ? value : (value[0] ?? ''))
                    }}
                    options={categoryOptions}
                  />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setNewCategoryName('')
                    setIsAddCategoryOpen(true)
                  }}
                  title="Cadastrar nova categoria"
                  className="h-10 px-3 shrink-0 border-blue-200 text-blue-600 hover:bg-blue-50 dark:border-blue-900 dark:text-blue-400"
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
              <Input
                label="Subcategoria"
                placeholder="Ex.: Cabos"
                value={form.subcategory}
                onChange={(event) => {
                  updateForm('subcategory', event.target.value)
                }}
              />
              <Input
                label="Marca"
                placeholder="Ex.: Marca do fabricante"
                value={form.brand}
                onChange={(event) => {
                  updateForm('brand', event.target.value)
                }}
              />
              <Input
                label="Modelo"
                placeholder="Ex.: Modelo ou linha"
                value={form.model}
                onChange={(event) => {
                  updateForm('model', event.target.value)
                }}
              />
              <div>
                <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-slate-300">
                  Data de Validade
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    disabled={form.attributes?.has_no_expiration === 'true'}
                    value={
                      form.attributes?.has_no_expiration === 'true'
                        ? ''
                        : (form.attributes?.expiration_date ?? '')
                    }
                    onChange={(event) => {
                      updateForm('attributes', {
                        ...(form.attributes ?? {}),
                        expiration_date: event.target.value,
                        has_no_expiration: 'false',
                      })
                    }}
                    className="h-10 flex-1 min-w-0 rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 disabled:bg-gray-100 disabled:text-gray-400 disabled:cursor-not-allowed dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:disabled:bg-slate-800"
                  />
                  <Button
                    type="button"
                    variant={form.attributes?.has_no_expiration === 'true' ? 'primary' : 'outline'}
                    onClick={() => {
                      const nextNoExp = form.attributes?.has_no_expiration !== 'true'
                      updateForm('attributes', {
                        ...(form.attributes ?? {}),
                        has_no_expiration: nextNoExp ? 'true' : 'false',
                        expiration_date: nextNoExp
                          ? ''
                          : (form.attributes?.expiration_date ?? ''),
                      })
                    }}
                    className={`h-10 shrink-0 px-3 text-xs font-semibold ${
                      form.attributes?.has_no_expiration === 'true'
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {form.attributes?.has_no_expiration === 'true'
                      ? 'Sem validade ✓'
                      : 'Sem validade'}
                  </Button>
                </div>
                {expirationWarning && (
                  <p className="mt-1.5 text-xs font-semibold text-red-600 dark:text-red-400">
                    {expirationWarning}
                  </p>
                )}
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="inventory-description"
                  className="mb-1.5 block text-sm font-medium text-gray-700"
                >
                  Descrição
                </label>
                <textarea
                  id="inventory-description"
                  rows={2}
                  placeholder="Detalhes para ajudar a identificar este produto."
                  value={form.description}
                  onChange={(event) => {
                    updateForm('description', event.target.value)
                  }}
                  className="w-full rounded-lg border border-gray-300 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Warehouse className="h-4 w-4 text-amber-600" aria-hidden="true" />
                <div>
                  <h2 className="text-sm font-semibold text-gray-900">Estoque e localização</h2>
                  <p className="text-xs text-gray-500">
                    O saldo será atualizado por movimentações registradas.
                  </p>
                </div>
              </div>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {isEditing ? (
                <div className="rounded-lg border border-blue-100 bg-blue-50 p-3">
                  <p className="text-xs font-medium text-blue-800">Saldo atual</p>
                  <p className="mt-1 text-lg font-bold text-blue-900">
                    {Number(currentQuantity).toLocaleString('pt-BR', { maximumFractionDigits: 4 })}{' '}
                    {form.unit}
                  </p>
                  <p className="mt-1 text-xs text-blue-700">
                    Para alterar o saldo, use uma entrada, saída ou ajuste no histórico.
                  </p>
                </div>
              ) : (
                <Input
                  label="Quantidade inicial"
                  type="number"
                  min="0"
                  step="0.0001"
                  placeholder="0"
                  helperText="Se estiver começando agora, pode deixar em branco (zero) e registrar a entrada depois."
                  value={form.quantityOnHand}
                  onChange={(event) => {
                    updateForm('quantityOnHand', event.target.value)
                  }}
                />
              )}
              <Input
                id="inventory-min-qty"
                label="Estoque mínimo"
                type="number"
                min="0"
                step="0.0001"
                placeholder="0"
                helperText="O sistema destaca o produto quando atingir esse saldo."
                value={form.minimumQuantity}
                error={fieldErrors.minimumQuantity}
                onChange={(event) => {
                  updateForm('minimumQuantity', event.target.value)
                }}
              />
              <Input
                id="inventory-max-qty"
                label="Estoque máximo"
                type="number"
                min="0"
                step="0.0001"
                placeholder="0"
                value={form.maximumQuantity}
                error={fieldErrors.maximumQuantity}
                onChange={(event) => {
                  updateForm('maximumQuantity', event.target.value)
                }}
              />
              <Input
                label="Quantidade ideal para reposição"
                type="number"
                min="0"
                step="0.0001"
                placeholder="0"
                value={form.idealRestockQuantity}
                onChange={(event) => {
                  updateForm('idealRestockQuantity', event.target.value)
                }}
              />
              <div className="space-y-1.5">
                <ListBox
                  id="inventory-warehouse"
                  label="Depósito"
                  placeholder="Selecione um depósito"
                  searchPlaceholder="Buscar depósito..."
                  value={form.warehouse}
                  onChange={(val) => {
                    updateForm('warehouse', val as string)
                  }}
                  options={[
                    ...(form.warehouse && !warehouses.some((w) => w.name === form.warehouse)
                      ? [{ value: form.warehouse, label: form.warehouse }]
                      : []),
                    ...warehouses.map((w) => ({ value: w.name, label: w.name })),
                  ]}
                  actionButton={
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setIsCreatingWarehouse((open) => !open)
                        setWarehouseError('')
                      }}
                      aria-label="Criar novo depósito"
                      title="Criar novo depósito"
                      className="px-3"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  }
                />
                {isCreatingWarehouse && (
                  <div className="flex gap-2 pt-1">
                    <input
                      autoFocus
                      value={newWarehouseName}
                      placeholder="Ex.: Loja principal"
                      maxLength={100}
                      onChange={(event) => {
                        setNewWarehouseName(event.target.value)
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          event.preventDefault()
                          void handleCreateWarehouse()
                        }
                        if (event.key === 'Escape') setIsCreatingWarehouse(false)
                      }}
                      className="h-10 w-full rounded-lg border border-gray-300 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <Button
                      type="button"
                      isLoading={isSavingWarehouse}
                      onClick={() => void handleCreateWarehouse()}
                    >
                      Salvar
                    </Button>
                  </div>
                )}
                {warehouseError ? (
                  <p className="text-xs text-red-600">{warehouseError}</p>
                ) : (
                  <p className="text-xs text-gray-500">
                    Depósitos criados ficam salvos para os próximos materiais.
                  </p>
                )}
              </div>
              <Input
                label="Localização"
                placeholder="Ex.: Corredor 2, prateleira A"
                value={form.location}
                onChange={(event) => {
                  updateForm('location', event.target.value)
                }}
              />
              <div className="flex flex-col gap-3 sm:col-span-2 pt-2">
                {/* 1. Permitir saldo negativo */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    handleFlagToggle('allowNegativeStock', !form.allowNegativeStock)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      handleFlagToggle('allowNegativeStock', !form.allowNegativeStock)
                    }
                  }}
                  className="flex items-center justify-between gap-4 rounded-2xl border border-amber-300 bg-white p-3.5 sm:p-4 shadow-sm transition hover:shadow-md cursor-pointer select-none"
                >
                  <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100/70 text-amber-700">
                      <AlertTriangle className="h-5 w-5 stroke-[2.2]" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm sm:text-base font-semibold text-gray-900">
                          Permitir saldo negativo
                        </span>
                        <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold tracking-wider text-amber-800">
                          ATENÇÃO
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs sm:text-sm text-gray-500">
                        Autoriza vendas mesmo se o estoque atual estiver zerado ou insuficiente.
                      </p>
                    </div>
                  </div>
                  <Switch
                    checked={form.allowNegativeStock}
                    onCheckedChange={(checked) => {
                      handleFlagToggle('allowNegativeStock', checked)
                    }}
                    activeColorClass="bg-amber-500"
                    className={
                      !form.allowNegativeStock ? 'border-2 border-amber-300 bg-amber-50/50' : ''
                    }
                    aria-label="Permitir saldo negativo"
                  />
                </div>

                {/* 2. Permitir venda */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    handleFlagToggle('canSell', !form.canSell)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      handleFlagToggle('canSell', !form.canSell)
                    }
                  }}
                  className="flex items-center justify-between gap-4 rounded-2xl border border-indigo-400 bg-white p-3.5 sm:p-4 shadow-sm transition hover:shadow-md cursor-pointer select-none"
                >
                  <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-100/70 text-indigo-600">
                      <ShoppingBag className="h-5 w-5 stroke-[2]" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-sm sm:text-base font-semibold text-gray-900">
                        Permitir venda
                      </span>
                      <p className="mt-0.5 text-xs sm:text-sm text-gray-500">
                        Disponibiliza o item no catálogo de PDV, E-commerce e Pedidos de Venda.
                      </p>
                    </div>
                  </div>
                  <Switch
                    checked={form.canSell}
                    onCheckedChange={(checked) => {
                      handleFlagToggle('canSell', checked)
                    }}
                    activeColorClass="bg-indigo-600"
                    aria-label="Permitir venda"
                  />
                </div>

                {/* 3. Permitir compra */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    handleFlagToggle('canPurchase', !form.canPurchase)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      handleFlagToggle('canPurchase', !form.canPurchase)
                    }
                  }}
                  className="flex items-center justify-between gap-4 rounded-2xl border border-emerald-400 bg-white p-3.5 sm:p-4 shadow-sm transition hover:shadow-md cursor-pointer select-none"
                >
                  <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-100/70 text-emerald-600">
                      <ShoppingCart className="h-5 w-5 stroke-[2]" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-sm sm:text-base font-semibold text-gray-900">
                        Permitir compra
                      </span>
                      <p className="mt-0.5 text-xs sm:text-sm text-gray-500">
                        Habilita o produto para emissão de Ordens de Compra e Entrada de Notas.
                      </p>
                    </div>
                  </div>
                  <Switch
                    checked={form.canPurchase}
                    onCheckedChange={(checked) => {
                      handleFlagToggle('canPurchase', checked)
                    }}
                    activeColorClass="bg-emerald-600"
                    aria-label="Permitir compra"
                  />
                </div>

                {/* 4. Material ativo */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    handleFlagToggle('isActive', !form.isActive)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      handleFlagToggle('isActive', !form.isActive)
                    }
                  }}
                  className={`flex items-center justify-between gap-4 rounded-2xl border bg-white p-3.5 sm:p-4 shadow-sm transition hover:shadow-md cursor-pointer select-none ${
                    form.isActive ? 'border-blue-400' : 'border-gray-300 bg-gray-50/50'
                  }`}
                >
                  <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                        form.isActive ? 'bg-blue-100/70 text-blue-600' : 'bg-gray-100 text-gray-400'
                      }`}
                    >
                      <CheckCircle2 className="h-5 w-5 stroke-[2]" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm sm:text-base font-semibold text-gray-900">
                          Material ativo
                        </span>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-bold tracking-wider ${
                            form.isActive
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-gray-200 text-gray-600'
                          }`}
                        >
                          {form.isActive ? 'ATIVO' : 'INATIVO'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs sm:text-sm text-gray-500">
                        {form.isActive
                          ? 'Material habilitado para movimentações e novos orçamentos.'
                          : 'Material desativado. Histórico preservado, bloqueado para novas operações.'}
                      </p>
                    </div>
                  </div>
                  <Switch
                    checked={form.isActive}
                    onCheckedChange={(checked) => {
                      handleFlagToggle('isActive', checked)
                    }}
                    activeColorClass="bg-blue-600"
                    aria-label="Material ativo"
                  />
                </div>

                {/* 5. Disponibilizar na loja (Exibido apenas se o plano da empresa tiver Marketplace habilitado) */}
                {canUseMarketplaceStore && (
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      handleFlagToggle('availableInStore', !form.availableInStore)
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        handleFlagToggle('availableInStore', !form.availableInStore)
                      }
                    }}
                    className={`flex items-center justify-between gap-4 rounded-2xl border bg-white p-3.5 sm:p-4 shadow-sm transition hover:shadow-md cursor-pointer select-none ${
                      form.availableInStore ? 'border-purple-400 ring-1 ring-purple-400/30' : 'border-gray-300 bg-gray-50/50'
                    }`}
                  >
                    <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                      <div
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                          form.availableInStore ? 'bg-purple-100/80 text-purple-600' : 'bg-gray-100 text-gray-400'
                        }`}
                      >
                        <Store className="h-5 w-5 stroke-[2]" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm sm:text-base font-semibold text-gray-900">
                            Disponibilizar na loja
                          </span>
                          <span
                            className={`rounded-md px-2 py-0.5 text-[10px] font-bold tracking-wider ${
                              form.availableInStore
                                ? 'bg-purple-100 text-purple-800'
                                : 'bg-gray-200 text-gray-600'
                            }`}
                          >
                            {form.availableInStore ? 'PUBLICADO' : 'OCULTO'}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs sm:text-sm text-gray-500">
                          {form.availableInStore
                            ? 'Produto liberado para exibição no catálogo do Marketplace (visível quando possuir estoque positivo).'
                            : 'Produto não será exibido na loja virtual do Marketplace.'}
                        </p>
                      </div>
                    </div>
                    <Switch
                      checked={Boolean(form.availableInStore)}
                      onCheckedChange={(checked) => {
                        handleFlagToggle('availableInStore', checked)
                      }}
                      activeColorClass="bg-purple-600"
                      aria-label="Disponibilizar na loja"
                    />
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <ShoppingBag className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                <div>
                  <h2 className="text-sm font-semibold text-gray-900">Compra e venda</h2>
                  <p className="text-xs text-gray-500">
                    Compra, custo médio e venda são valores diferentes.
                  </p>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Input
                  label="1. Preço de compra (R$)"
                  currency
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  helperText="Quanto você paga ao fornecedor."
                  value={form.purchasePrice}
                  onChange={(event) => {
                    const purchasePrice = event.target.value
                    const salePrice = calculateSalePrice(purchasePrice, form.targetMarginPercent)
                    updateFormFields(
                      salePrice ? { purchasePrice, unitPrice: salePrice } : { purchasePrice },
                    )
                  }}
                />
                <Input
                  label="2. Acréscimo sobre compra (%)"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0"
                  helperText="Percentual somado ao preço de compra."
                  value={form.targetMarginPercent}
                  onChange={(event) => {
                    const targetMarginPercent = event.target.value
                    const salePrice = calculateSalePrice(form.purchasePrice, targetMarginPercent)
                    updateFormFields(
                      salePrice
                        ? { targetMarginPercent, unitPrice: salePrice }
                        : { targetMarginPercent },
                    )
                  }}
                />
                <Input
                  id="inventory-sale-price"
                  label="3. Preço de venda (R$) *"
                  currency
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  helperText="Obrigatório. Calculado automaticamente ou digitado diretamente."
                  value={form.unitPrice}
                  error={fieldErrors.unitPrice}
                  required
                  onChange={(event) => {
                    const unitPrice = event.target.value
                    const margin = calculateMarginPercent(form.purchasePrice, unitPrice)
                    const hasPurchasePrice = Number(form.purchasePrice) > 0
                    updateFormFields(
                      hasPurchasePrice ? { unitPrice, targetMarginPercent: margin } : { unitPrice },
                    )
                  }}
                />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Input
                  label="Outros custos de compra (R$)"
                  currency
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  helperText="Ex.: frete ou despesas adicionais."
                  value={form.extraPurchaseCost}
                  onChange={(event) => {
                    updateForm('extraPurchaseCost', event.target.value)
                  }}
                />
                <Input
                  label="Preço promocional (R$)"
                  currency
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  value={form.promotionalPrice}
                  onChange={(event) => {
                    updateForm('promotionalPrice', event.target.value)
                  }}
                />
                <Input
                  label="Preço mínimo de venda (R$)"
                  currency
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  value={form.minimumSalePrice}
                  onChange={(event) => {
                    updateForm('minimumSalePrice', event.target.value)
                  }}
                />
              </div>
              <div className="rounded-lg border border-emerald-100 bg-emerald-50 p-4">
                <p className="text-sm font-semibold text-emerald-900">Estimativa de resultado</p>
                <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm text-emerald-800">
                  <span>Lucro bruto: R$ {salesIndicators.grossProfit}</span>
                  <span>
                    Margem sobre a compra:{' '}
                    {salesIndicators.markupPercent.toLocaleString('pt-BR', {
                      maximumFractionDigits: 2,
                    })}
                    %
                  </span>
                </div>
                <p className="mt-2 text-xs text-emerald-700">
                  Estimativa antes de impostos e despesas operacionais.
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Tag className="h-4 w-4 text-violet-600" aria-hidden="true" />
                <div>
                  <h2 className="text-sm font-semibold text-gray-900">Fornecedores</h2>
                  <p className="text-xs text-gray-500">Selecione um único fornecedor para o produto.</p>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {suppliers.length === 0 ? (
                <p className="text-sm text-gray-500">
                  Nenhum fornecedor cadastrado. Você pode vincular um depois.
                </p>
              ) : (
                <ListBox
                  label="Selecionar fornecedor"
                  placeholder="Selecione um fornecedor..."
                  searchPlaceholder="Buscar fornecedor por nome ou documento..."
                  value={form.supplierId}
                  onChange={(val) => {
                    const supplierId = typeof val === 'string' ? val : (val[0] ?? '')
                    updateFormFields({
                      supplierId,
                      supplierIds: supplierId ? [supplierId] : [],
                    })
                  }}
                  options={suppliers.map((s) => ({
                    value: s.id,
                    label: s.name,
                    description: s.document ?? undefined,
                  }))}
                  helperText="O produto pode ser vinculado a apenas um fornecedor."
                />
              )}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Código deste produto no fornecedor"
                  value={form.supplierProductCode}
                  onChange={(event) => {
                    updateForm('supplierProductCode', event.target.value)
                  }}
                />
                <Input
                  id="inventory-lead-time"
                  label="Prazo médio de reposição (dias)"
                  type="number"
                  min="0"
                  step="1"
                  placeholder="0"
                  value={form.leadTimeDays}
                  error={fieldErrors.leadTimeDays}
                  onChange={(event) => {
                    updateForm('leadTimeDays', event.target.value)
                  }}
                />
              </div>
            </CardContent>
          </Card>

          <details className="group rounded-xl border border-gray-200 bg-white shadow-sm">
            <summary className="cursor-pointer list-none p-5 text-sm font-semibold text-gray-900">
              <span className="inline-flex items-center gap-2">
                <Barcode className="h-4 w-4 text-gray-500" aria-hidden="true" />
                Mais informações (opcional)
              </span>
              <p className="mt-1 pl-6 text-xs font-normal text-gray-500">
                Características, validade, lote, números de série e dados fiscais.
              </p>
            </summary>
            <div className="space-y-6 border-t border-gray-100 p-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Fabricante"
                  value={form.manufacturer}
                  onChange={(event) => {
                    updateForm('manufacturer', event.target.value)
                  }}
                />
                <Input
                  label="Referência do fabricante"
                  value={form.manufacturerReference}
                  onChange={(event) => {
                    updateForm('manufacturerReference', event.target.value)
                  }}
                />
                <Input
                  label="Unidade de compra (opcional)"
                  placeholder="Ex.: caixa"
                  value={form.purchaseUnit}
                  onChange={(event) => {
                    updateForm('purchaseUnit', event.target.value)
                  }}
                />
                <Input
                  id="inventory-purchase-factor"
                  label="Quantas unidades de estoque vêm na compra?"
                  type="number"
                  min="0.0001"
                  step="0.0001"
                  placeholder="1"
                  helperText="Ex.: 1 caixa contém 12 unidades. Se não informado, o padrão é 1."
                  value={form.purchaseUnitFactor}
                  error={fieldErrors.purchaseUnitFactor}
                  onChange={(event) => {
                    updateForm('purchaseUnitFactor', event.target.value)
                  }}
                />
              </div>

              <div>
                <h3 className="mb-3 text-sm font-semibold text-gray-800">Características</h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {[
                    ['color', 'Cor'],
                    ['size', 'Tamanho'],
                    ['voltage', 'Voltagem'],
                    ['power', 'Potência'],
                    ['dimensions', 'Dimensões'],
                    ['weight', 'Peso'],
                    ['material', 'Material'],
                    ['capacity', 'Capacidade'],
                    ['compatibility', 'Compatibilidade'],
                  ].map(([key, label]) => (
                    <Input
                      key={key}
                      label={label}
                      value={form.attributes[key] ?? ''}
                      onChange={(event) => {
                        updateForm('attributes', { ...form.attributes, [key]: event.target.value })
                      }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <h3 className="mb-3 text-sm font-semibold text-gray-800">Controle especial</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  {[
                    ['trackExpiry', 'Controlar data de validade'],
                    ['trackLot', 'Controlar lote'],
                    ['trackSerialNumber', 'Controlar número de série'],
                  ].map(([field, label]) => (
                    <label key={field} className="flex items-center gap-2 text-sm text-gray-700">
                      <input
                        type="checkbox"
                        checked={form[field as 'trackExpiry' | 'trackLot' | 'trackSerialNumber']}
                        onChange={(event) => {
                          updateForm(
                            field as 'trackExpiry' | 'trackLot' | 'trackSerialNumber',
                            event.target.checked,
                          )
                        }}
                        className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                      />
                      {label}
                    </label>
                  ))}
                </div>
                <p className="mt-2 text-xs text-gray-500">
                  O registro detalhado de lotes, validade e números de série será habilitado em uma
                  próxima etapa.
                </p>
              </div>

              <div>
                <h3 className="mb-1 text-sm font-semibold text-gray-800">
                  Informações fiscais (opcional — para Nota Fiscal)
                </h3>
                <p className="mb-3 text-xs text-gray-500">
                  Estes códigos são usados apenas na emissão de NF-e/NFC-e. Se não souber, consulte seu contador ou mantenha os dados importados da nota.
                </p>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    label="NCM"
                    helperText="Código fiscal de 8 dígitos da mercadoria."
                    value={form.fiscalNcm}
                    onChange={(event) => {
                      updateForm('fiscalNcm', event.target.value)
                    }}
                  />
                  <Input
                    label="CEST"
                    helperText="Código especificador (quando exigido na nota)."
                    value={form.fiscalCest}
                    onChange={(event) => {
                      updateForm('fiscalCest', event.target.value)
                    }}
                  />
                  <Input
                    label="Código fiscal do produto"
                    value={form.fiscalProductCode}
                    onChange={(event) => {
                      updateForm('fiscalProductCode', event.target.value)
                    }}
                  />
                  <Input
                    label="GTIN/EAN (Código de barras)"
                    value={form.gtin}
                    onChange={(event) => {
                      updateForm('gtin', event.target.value)
                    }}
                  />
                  <ListBox
                    label="Origem da mercadoria"
                    placeholder="Selecione a origem"
                    value={form.fiscalOrigin}
                    onChange={(val) => {
                      updateForm('fiscalOrigin', val as string)
                    }}
                    options={[
                      { value: '', label: 'Não informado' },
                      { value: '0', label: '0 · Nacional' },
                      { value: '1', label: '1 · Importação direta' },
                      { value: '2', label: '2 · Adquirida no mercado interno' },
                    ]}
                  />
                  <Input
                    label="Unidade comercial"
                    value={form.commercialUnit}
                    onChange={(event) => {
                      updateForm('commercialUnit', event.target.value)
                    }}
                  />
                </div>
              </div>


              <div>
                <label
                  htmlFor="inventory-notes"
                  className="mb-1.5 block text-sm font-medium text-gray-700"
                >
                  Observações internas
                </label>
                <textarea
                  id="inventory-notes"
                  rows={2}
                  value={form.notes}
                  onChange={(event) => {
                    updateForm('notes', event.target.value)
                  }}
                  className="w-full rounded-lg border border-gray-300 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          </details>

          {formError && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
            >
              <p className="font-medium">{formError}</p>
              {missingFields.length > 0 && (
                <ul className="mt-2 list-disc space-y-1 pl-5 text-xs sm:text-sm">
                  {missingFields.map((item, idx) => (
                    <li key={`bottom-${item.label}-${idx}`}>
                      {item.fieldId ? (
                        <button
                          type="button"
                          onClick={() => {
                            const el = document.getElementById(item.fieldId!)
                            el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
                            if (el && typeof el.focus === 'function') {
                              el.focus({ preventScroll: true })
                            }
                          }}
                          className="font-semibold underline hover:text-red-900"
                        >
                          {item.label}
                        </button>
                      ) : (
                        <span className="font-semibold">{item.label}</span>
                      )}
                      : {item.message}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="flex justify-end gap-3">
            <Link to="/orcafacil/inventory/search">
              <Button type="button" variant="outline" disabled={isSaving}>
                Cancelar
              </Button>
            </Link>
            <Button type="submit" isLoading={isSaving}>
              {isEditing ? 'Salvar alterações' : 'Cadastrar produto'}
            </Button>
          </div>
        </form>
      )}

      <ConfirmActionDialog
        open={pendingFlagChange !== null}
        title={
          pendingFlagChange
            ? getFlagConfirmDetails(pendingFlagChange.field, pendingFlagChange.nextValue).title
            : 'Confirmar alteração'
        }
        description={
          pendingFlagChange
            ? getFlagConfirmDetails(pendingFlagChange.field, pendingFlagChange.nextValue).description
            : ''
        }
        confirmLabel={
          pendingFlagChange
            ? getFlagConfirmDetails(pendingFlagChange.field, pendingFlagChange.nextValue).confirmLabel
            : 'Confirmar'
        }
        onCancel={() => {
          setPendingFlagChange(null)
        }}
        onConfirm={async () => {
          if (pendingFlagChange) {
            const { field, nextValue } = pendingFlagChange
            updateForm(field, nextValue)
            if (field === 'isActive' && isEditing && organizationId && inventoryItemId) {
              await inventoryService.setActive(organizationId, inventoryItemId, nextValue)
            }
          }
          setPendingFlagChange(null)
          return Promise.resolve({ success: true, data: undefined })
        }}
      />

      <ImagePreviewModal
        open={previewImage !== null}
        src={previewImage}
        title={form.name || 'Foto do produto'}
        onClose={() => {
          setPreviewImage(null)
        }}
      />

      <BarcodePrintLabelModal
        open={isBarcodePrintOpen}
        barcode={form.barcode.trim()}
        productName={form.name}
        onClose={() => {
          setIsBarcodePrintOpen(false)
        }}
      />

      {isAddCategoryOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900 space-y-4">
            <div>
              <h3 className="text-base font-bold text-gray-900 dark:text-white">
                Cadastrar Nova Categoria
              </h3>
              <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
                Informe o nome da categoria para vinculá-la a este produto e disponibilizá-la nos filtros.
              </p>
            </div>
            <Input
              label="Nome da Categoria"
              placeholder="Ex.: Material elétrico, Bebidas, Ferramentas..."
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  handleSaveNewCategory()
                }
              }}
              autoFocus
            />
            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setIsAddCategoryOpen(false)
                  setNewCategoryName('')
                }}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                disabled={!newCategoryName.trim()}
                onClick={handleSaveNewCategory}
              >
                Salvar Categoria
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
