import type { UUID } from '@shared/types/common'

export type MarketplacePaymentMethod = 'pix' | 'boleto'

export type MarketplacePaymentStatus =
  | 'pending'
  | 'in_process'
  | 'approved'
  | 'rejected'
  | 'cancelled'
  | 'expired'
  | 'refunded'
  | 'in_dispute'

export type MarketplaceOrderStatus =
  | 'awaiting_payment'
  | 'payment_confirmed'
  | 'in_separation'
  | 'ready_for_pickup'
  | 'shipped'
  | 'completed'
  | 'cancelled'

export interface MarketplaceProduct {
  id: UUID
  name: string
  description: string | null
  category: string | null
  subcategory?: string | null
  brand?: string | null
  model?: string | null
  unit: string
  unitPrice: string
  originalPrice?: string | null
  promotionalPrice?: string | null
  quantityOnHand: string
  imagePath: string | null
  sku: string | null
}

export interface MarketplaceCartItem {
  product: MarketplaceProduct
  quantity: number
}

export interface MarketplaceCustomer {
  id?: UUID
  name: string
  personType: 'individual' | 'company'
  document: string
  phone?: string | null
  email?: string | null
  password?: string
  address?: string | null
  postalCode?: string | null
  addressNumber?: string | null
  street?: string | null
  neighborhood?: string | null
  city?: string | null
  state?: string | null
  complement?: string | null
  notes?: string | null
  hasPassword?: boolean
}

export interface MarketplaceOrderItem {
  id?: UUID
  inventoryItemId: UUID
  productCode?: string | null
  productName: string
  description: string
  productDescription?: string | null
  unit?: string
  imagePath?: string | null
  quantity: number
  unitPrice: string
  discount?: string
  subtotal?: string
  total: string
}

export interface MarketplacePaymentTransaction {
  id: UUID
  mpPaymentId?: number | null
  paymentMethod: MarketplacePaymentMethod
  status: MarketplacePaymentStatus
  statusDetail?: string | null
  amount: number
  qrCode?: string | null
  qrCodeBase64?: string | null
  ticketUrl?: string | null
  boletoUrl?: string | null
  boletoBarcode?: string | null
  requestedAt: string
  expiresAt?: string | null
  confirmedAt?: string | null
  cancelledAt?: string | null
  refundedAt?: string | null
}

export interface MarketplaceOrderHistoryEvent {
  id: UUID
  previousOrderStatus?: MarketplaceOrderStatus | null
  newOrderStatus: MarketplaceOrderStatus
  previousPaymentStatus?: MarketplacePaymentStatus | null
  newPaymentStatus: MarketplacePaymentStatus
  title: string
  description?: string | null
  actorType: 'customer' | 'admin' | 'webhook' | 'system'
  actorUserId?: UUID | null
  actorName?: string | null
  createdAt: string
}

export interface MarketplaceOrder {
  id: UUID
  organizationId: UUID
  customerId: UUID
  orderNumber: string
  quoteNumber?: string
  customerName: string
  customerDocument: string
  customerEmail?: string | null
  customerPhone?: string | null
  customerAddress?: string | null
  customerPostalCode?: string | null
  customerCity?: string | null
  customerState?: string | null
  customerNeighborhood?: string | null
  customerStreet?: string | null
  customerAddressNumber?: string | null
  customerComplement?: string | null
  customerNotes?: string | null
  subtotal: number
  discount: number
  shippingAmount: number
  total: number
  itemsCount: number
  paymentMethod: MarketplacePaymentMethod
  paymentStatus: MarketplacePaymentStatus
  orderStatus: MarketplaceOrderStatus
  stockReserved: boolean
  stockDeducted: boolean
  stockRestored: boolean
  cancellationReason?: string | null
  cancelledAt?: string | null
  paidAt?: string | null
  completedAt?: string | null
  notes?: string | null
  createdAt: string
  updatedAt: string
  items: MarketplaceOrderItem[]
  latestTransaction?: MarketplacePaymentTransaction | null
  transactions?: MarketplacePaymentTransaction[]
  history: MarketplaceOrderHistoryEvent[]
}

export interface MarketplaceOrderCreated {
  id: UUID
  orderNumber: string
  quoteNumber: string
  status: string
  orderStatus?: MarketplaceOrderStatus
  paymentStatus?: MarketplacePaymentStatus
  paymentMethod?: MarketplacePaymentMethod
  statusLabel: string
  customerId: UUID
  customerName: string
  customerDocument: string
  customerEmail?: string | null
  customerPhone?: string | null
  customerAddress?: string | null
  subtotal: string
  discount: string
  shippingAmount?: string
  total: string
  createdAt: string
  items: Array<{
    inventoryItemId: UUID
    productCode?: string | null
    description: string
    productDescription?: string | null
    unit?: string
    imagePath?: string | null
    quantity: number
    unitPrice: string
    discount?: string
    subtotal?: string
    total: string
  }>
}

export interface MarketplaceStoreCustomization {
  storeDisplayName?: string | null
  storeTagline?: string | null
  badgeText?: string | null
  logoUrl?: string | null
  primaryColor?: string | null
  bannerBadge?: string | null
  bannerTitle?: string | null
  bannerSubtitle?: string | null
  bannerImageUrl?: string | null
  whatsappNumber?: string | null
  contactEmail?: string | null
  businessHours?: string | null
  storeAddress?: string | null
  footerText?: string | null
  showStockQuantity?: boolean
}

export interface StoreInfo {
  id: UUID
  name: string
  slug: string
  logoUrl?: string | null
  onlinePaymentEnabled?: boolean
  mercadoPagoPublicKey?: string
  customization?: MarketplaceStoreCustomization
}

export interface MarketplaceAdminIndicators {
  totalOrders: number
  awaitingPayment: number
  paymentConfirmed: number
  inSeparation: number
  readyForPickup: number
  shipped: number
  completed: number
  cancelled: number
  approvedRevenue: number
  pendingRevenue: number
  cancelledAmount: number
  refundedAmount: number
  averageTicket: number
}

export interface MarketplaceSalesReport {
  indicators: MarketplaceAdminIndicators
  byPaymentMethod: Array<{
    method: MarketplacePaymentMethod
    label: string
    ordersCount: number
    approvedRevenue: number
    pendingAmount: number
  }>
  topSellingProducts: Array<{
    inventoryItemId: UUID
    productCode: string
    productName: string
    unit: string
    quantitySold: number
    totalRevenue: number
    ordersCount: number
  }>
  salesByDay: Array<{
    date: string
    ordersCount: number
    approvedRevenue: number
    pendingAmount: number
  }>
}

export interface OrganizationMercadoPagoConfig {
  id?: UUID
  organizationId: UUID
  hasAccessToken: boolean
  maskedAccessToken: string
  accessTokenInput?: string
  publicKey: string
  hasWebhookSecret: boolean
  webhookSecretInput?: string
  accountId: string
  accountName: string
  accountEmail: string
  isSandbox: boolean
  notificationUrl: string
  isActive: boolean
  connectionVerified: boolean
  lastTestedAt?: string | null
  updatedAt?: string
  webhookLogsCount?: number
  lastWebhookAt?: string | null
}

export interface MarketplaceCustomerNotification {
  id: UUID
  orderId?: UUID | null
  title: string
  message: string
  eventType: string
  isRead: boolean
  createdAt: string
}

export type CustomerQuoteStatus = 'draft' | 'sent' | 'approved' | 'rejected' | 'completed'

export interface MarketplaceCustomerQuoteItem {
  id: UUID
  description: string
  quantity: string
  unitPrice: string
  total: string
  unit: string | null
  itemType?: 'product' | 'service'
  sortOrder: number
  inventoryItemId?: UUID | null
}

export interface MarketplaceCustomerQuote {
  id: UUID
  quoteNumber: string
  status: CustomerQuoteStatus
  approvedBy?: 'client' | 'customer' | 'user' | string | null
  approvedAt?: string | null
  subtotal: string
  discount: string
  total: string
  validUntil: string | null
  notes: string | null
  createdAt: string
  updatedAt: string
  items: MarketplaceCustomerQuoteItem[]
}

export const QUOTE_STATUS_LABELS: Record<CustomerQuoteStatus, string> = {
  draft: 'Em Elaboração',
  sent: 'Aguardando Sua Aprovação',
  approved: 'Aprovado',
  rejected: 'Recusado',
  completed: 'Concluído / Faturado',
}

export const PAYMENT_STATUS_LABELS: Record<MarketplacePaymentStatus, string> = {
  pending: 'Pendente',
  in_process: 'Em processamento',
  approved: 'Aprovado',
  rejected: 'Recusado',
  cancelled: 'Cancelado',
  expired: 'Expirado',
  refunded: 'Reembolsado',
  in_dispute: 'Em disputa',
}

export const ORDER_STATUS_LABELS: Record<MarketplaceOrderStatus, string> = {
  awaiting_payment: 'Aguardando pagamento',
  payment_confirmed: 'Pagamento confirmado',
  in_separation: 'Em separação',
  ready_for_pickup: 'Pronto para retirada',
  shipped: 'Enviado',
  completed: 'Concluído',
  cancelled: 'Cancelado',
}

export const PAYMENT_METHOD_LABELS: Record<MarketplacePaymentMethod, string> = {
  pix: 'Pix',
  boleto: 'Boleto bancário',
}

/**
 * Retorna os próximos status operacionais permitidos para um pedido,
 * garantindo que nenhum pedido entre em separação sem pagamento confirmado.
 */
export function getAllowedNextOrderStatuses(
  currentOrderStatus: MarketplaceOrderStatus,
  paymentStatus: MarketplacePaymentStatus,
): MarketplaceOrderStatus[] {
  if (currentOrderStatus === 'cancelled' || currentOrderStatus === 'completed') {
    return []
  }

  // Sem pagamento aprovado, não pode avançar operacionalmente
  if (paymentStatus !== 'approved') {
    return []
  }

  switch (currentOrderStatus) {
    case 'awaiting_payment':
      return ['payment_confirmed', 'in_separation']
    case 'payment_confirmed':
      return ['in_separation', 'ready_for_pickup', 'shipped']
    case 'in_separation':
      return ['ready_for_pickup', 'shipped', 'completed']
    case 'ready_for_pickup':
      return ['completed', 'shipped']
    case 'shipped':
      return ['completed']
    default:
      return []
  }
}
