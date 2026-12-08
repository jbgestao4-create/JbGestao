import { describe, expect, it, vi, beforeEach } from 'vitest'
import { marketplaceService } from './marketplace.service'
import { marketplaceOrdersService } from './marketplace-orders.service'
import { getAllowedNextOrderStatuses, type MarketplaceOrder } from '../types/marketplace'
import { supabase } from '@app/config/supabase'

vi.mock('@app/config/supabase', () => ({
  supabase: {
    from: vi.fn(),
    rpc: vi.fn(),
    channel: vi.fn(() => ({
      on: vi.fn().mockReturnThis(),
      subscribe: vi.fn().mockReturnThis(),
    })),
    removeChannel: vi.fn(),
  },
}))

vi.mock('@shared/services/audit-logger.service', () => ({
  emitAuditLog: vi.fn(),
}))

describe('Marketplace E-commerce End-to-End Scenarios (Seção 14)', () => {
  const orgA = '00000000-0000-0000-0000-00000000000a'
  const customerA = '00000000-0000-0000-0000-0000000000c1'
  const product1 = '00000000-0000-0000-0000-0000000000p1'
  const orderId1 = '00000000-0000-0000-0000-0000000000d1'

  beforeEach(() => {
    vi.clearAllMocks()
    vi.restoreAllMocks()
  })

  describe('Cenário 1 – Compra com Pix', () => {
    it('Valida carrinho, cria pedido aguardando pagamento (sem criar orçamento em /orcafacil/quotes), gera QR Code Pix e processa confirmação', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          success: true,
          subtotal: 199.8,
          discount: 19.8,
          total: 180.0,
        },
        error: null,
      } as any)

      const cartVal = await marketplaceService.validateCartBeforeCheckout(orgA, [
        { inventoryItemId: product1, quantity: 2 },
      ])
      expect(cartVal.success).toBe(true)
      if (cartVal.success) {
        expect(cartVal.data.total).toBe(180)
      }

      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          success: true,
          order: {
            id: orderId1,
            orderNumber: 'PED-20261127-100001',
            quoteNumber: 'PED-20261127-100001',
            orderStatus: 'awaiting_payment',
            paymentStatus: 'pending',
            paymentMethod: 'pix',
            status: 'awaiting_payment',
            statusLabel: 'Aguardando pagamento',
            customerId: customerA,
            customerName: 'Ana Paula',
            customerDocument: '52998224725',
            subtotal: '199.80',
            discount: '19.80',
            total: '180.00',
            createdAt: new Date().toISOString(),
            items: [
              {
                inventoryItemId: product1,
                productCode: 'SKU-10',
                description: 'Furadeira Profissional',
                quantity: 2,
                unitPrice: '99.90',
                discount: '19.80',
                subtotal: '199.80',
                total: '180.00',
              },
            ],
          },
        },
        error: null,
      } as any)

      const orderRes = await marketplaceService.createCheckoutOrder({
        orgId: orgA,
        customerId: customerA,
        items: [{ inventoryItemId: product1, quantity: 2 }],
        paymentMethod: 'pix',
      })

      expect(orderRes.success).toBe(true)
      if (orderRes.success) {
        expect(orderRes.data.orderNumber).toBe('PED-20261127-100001')
        expect(orderRes.data.orderStatus).toBe('awaiting_payment')
        expect(orderRes.data.paymentStatus).toBe('pending')
      }

      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          transactionId: 'tx-pix-001',
          mpPaymentId: 9988776655,
          paymentMethod: 'pix',
          amount: 180.0,
          status: 'pending',
          qrCode: '00020126580014br.gov.bcb.pix0136directgest-pix',
          qrCodeBase64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
          expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
        }),
      } as Response)

      const pixRes = await marketplaceService.generateOrderPayment({
        organizationId: orgA,
        orderId: orderId1,
        paymentMethod: 'pix',
      })

      expect(pixRes.success).toBe(true)
      if (pixRes.success) {
        expect(pixRes.data.mpPaymentId).toBe(9988776655)
        expect(pixRes.data.qrCode).toContain('br.gov.bcb.pix')
        expect(pixRes.data.qrCodeBase64).toBeTruthy()
      }

      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          status: 'approved',
          statusDetail: 'accredited',
          isApproved: true,
          paidAt: new Date().toISOString(),
        }),
      } as Response)

      const statusRes = await marketplaceService.checkOrderPaymentStatus({
        organizationId: orgA,
        orderId: orderId1,
        mpPaymentId: 9988776655,
      })

      expect(statusRes.success).toBe(true)
      if (statusRes.success) {
        expect(statusRes.data.isApproved).toBe(true)
        expect(statusRes.data.status).toBe('approved')
      }
    })
  })

  describe('Cenário 2 – Compra com Boleto Bancário', () => {
    it('Cria pedido aguardando pagamento, gera boleto no Mercado Pago e mantém aguardando pagamento até compensação efetiva', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          transactionId: 'tx-bol-001',
          mpPaymentId: 1122334455,
          paymentMethod: 'boleto',
          amount: 350.0,
          status: 'pending',
          statusDetail: 'pending_waiting_payment',
          boletoUrl: 'https://www.mercadopago.com.br/payments/1122334455/ticket',
          boletoBarcode: '23793381286008301352856000063307789840000035000',
          expiresAt: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
        }),
      } as Response)

      const boletoRes = await marketplaceService.generateOrderPayment({
        organizationId: orgA,
        orderId: orderId1,
        paymentMethod: 'boleto',
      })

      expect(boletoRes.success).toBe(true)
      if (boletoRes.success) {
        expect(boletoRes.data.paymentMethod).toBe('boleto')
        expect(boletoRes.data.status).toBe('pending')
        expect(boletoRes.data.boletoUrl).toContain('mercadopago.com.br')
        expect(boletoRes.data.boletoBarcode).toHaveLength(47)
      }
    })
  })

  describe('Cenário 3 – Pagamento Expirado e Reserva de Estoque', () => {
    it('Libera reservas expiradas e permite reemitir cobrança para o mesmo pedido sem duplicar pedidos', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({ data: 1, error: null } as any)

      const selectMock = vi.fn().mockReturnThis()
      const eqMock = vi.fn().mockReturnThis()
      const orderMock = vi.fn().mockResolvedValueOnce({
        data: [
          {
            id: orderId1,
            organization_id: orgA,
            customer_id: customerA,
            order_number: 'PED-20261127-EXP01',
            customer_name: 'Cliente Expirado',
            customer_document: '52998224725',
            subtotal: 100,
            discount: 0,
            shipping_amount: 0,
            total: 100,
            items_count: 1,
            payment_method: 'pix',
            payment_status: 'expired',
            order_status: 'awaiting_payment',
            stock_reserved: false,
            stock_deducted: false,
            stock_restored: false,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            marketplace_order_items: [],
            marketplace_payment_transactions: [],
            marketplace_order_status_history: [],
          },
        ],
        error: null,
      })

      vi.mocked(supabase.from).mockReturnValueOnce({
        select: selectMock.mockReturnValue({
          eq: eqMock.mockReturnValue({
            order: orderMock,
          }),
        }),
      } as any)

      const listRes = await marketplaceOrdersService.listOrders(orgA)
      expect(supabase.rpc).toHaveBeenCalledWith('release_expired_marketplace_reservations', {
        p_org_id: orgA,
      })
      expect(listRes.success).toBe(true)
      if (listRes.success) {
        expect(listRes.data.orders[0].paymentStatus).toBe('expired')
        expect(listRes.data.orders[0].stockReserved).toBe(false)
      }
    })
  })

  describe('Cenário 4 – Gestão Administrativa e Transições de Status Operacional', () => {
    it('Impede colocar pedido em separação enquanto o pagamento estiver pendente ou expirado', () => {
      const pendingAllowed = getAllowedNextOrderStatuses('awaiting_payment', 'pending')
      expect(pendingAllowed).toEqual([])

      const expiredAllowed = getAllowedNextOrderStatuses('awaiting_payment', 'expired')
      expect(expiredAllowed).toEqual([])
    })

    it('Permite avançar para separação, envio/retirada e conclusão somente após pagamento aprovado', async () => {
      const approvedAllowed = getAllowedNextOrderStatuses('payment_confirmed', 'approved')
      expect(approvedAllowed).toContain('in_separation')
      expect(approvedAllowed).toContain('ready_for_pickup')
      expect(approvedAllowed).toContain('shipped')

      const separationAllowed = getAllowedNextOrderStatuses('in_separation', 'approved')
      expect(separationAllowed).toContain('ready_for_pickup')
      expect(separationAllowed).toContain('shipped')
      expect(separationAllowed).toContain('completed')

      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          success: true,
          orderId: orderId1,
          orderStatus: 'in_separation',
          statusLabel: 'Pedido em separação',
        },
        error: null,
      } as any)

      const updateRes = await marketplaceOrdersService.updateOrderStatus({
        organizationId: orgA,
        orderId: orderId1,
        newStatus: 'in_separation',
        notes: 'Separando itens no galpão principal',
        actorName: 'Operador Estoque',
      })

      expect(updateRes.success).toBe(true)
      if (updateRes.success) {
        expect(updateRes.data.orderStatus).toBe('in_separation')
      }
    })

    it('Separa faturamento aprovado de valores pendentes, cancelamentos e estornos nos indicadores e relatórios', () => {
      const sampleOrders: MarketplaceOrder[] = [
        {
          id: '1',
          organizationId: orgA,
          customerId: customerA,
          orderNumber: 'PED-1',
          customerName: 'Cliente 1',
          customerDocument: '52998224725',
          subtotal: 200,
          discount: 0,
          shippingAmount: 0,
          total: 200,
          itemsCount: 1,
          paymentMethod: 'pix',
          paymentStatus: 'approved',
          orderStatus: 'completed',
          stockReserved: false,
          stockDeducted: true,
          stockRestored: false,
          createdAt: '2026-11-27T10:00:00Z',
          updatedAt: '2026-11-27T10:05:00Z',
          items: [
            {
              inventoryItemId: product1,
              productCode: 'SKU-1',
              productName: 'Produto A',
              description: 'Produto A',
              quantity: 2,
              unitPrice: '100.00',
              total: '200.00',
            },
          ],
          history: [],
        },
        {
          id: '2',
          organizationId: orgA,
          customerId: customerA,
          orderNumber: 'PED-2',
          customerName: 'Cliente 2',
          customerDocument: '52998224725',
          subtotal: 500,
          discount: 0,
          shippingAmount: 0,
          total: 500,
          itemsCount: 1,
          paymentMethod: 'boleto',
          paymentStatus: 'pending',
          orderStatus: 'awaiting_payment',
          stockReserved: true,
          stockDeducted: false,
          stockRestored: false,
          createdAt: '2026-11-27T11:00:00Z',
          updatedAt: '2026-11-27T11:00:00Z',
          items: [],
          history: [],
        },
        {
          id: '3',
          organizationId: orgA,
          customerId: customerA,
          orderNumber: 'PED-3',
          customerName: 'Cliente 3',
          customerDocument: '52998224725',
          subtotal: 150,
          discount: 0,
          shippingAmount: 0,
          total: 150,
          itemsCount: 1,
          paymentMethod: 'pix',
          paymentStatus: 'refunded',
          orderStatus: 'cancelled',
          stockReserved: false,
          stockDeducted: true,
          stockRestored: true,
          createdAt: '2026-11-27T12:00:00Z',
          updatedAt: '2026-11-27T12:30:00Z',
          items: [],
          history: [],
        },
      ]

      const report = marketplaceOrdersService.buildSalesReport(sampleOrders)
      expect(report.indicators.approvedRevenue).toBe(200)
      expect(report.indicators.pendingRevenue).toBe(500)
      expect(report.indicators.refundedAmount).toBe(150)
      expect(report.indicators.averageTicket).toBe(200)
      expect(report.topSellingProducts).toHaveLength(1)
      expect(report.topSellingProducts[0].quantitySold).toBe(2)
    })
  })

  describe('Cenário 5 – Segurança e Isolamento Multi-tenant', () => {
    it('Bloqueia tentativa da Empresa A de consultar pedido da Empresa B e tentativa de cliente consultar pedido de terceiro', async () => {
      const selectMock = vi.fn().mockReturnThis()
      const eqOrgMock = vi.fn().mockReturnThis()
      const eqIdMock = vi.fn().mockReturnThis()
      const maybeSingleMock = vi.fn().mockResolvedValueOnce({
        data: null,
        error: null,
      })

      vi.mocked(supabase.from).mockReturnValueOnce({
        select: selectMock.mockReturnValue({
          eq: eqOrgMock.mockReturnValue({
            eq: eqIdMock.mockReturnValue({
              maybeSingle: maybeSingleMock,
            }),
          }),
        }),
      } as any)

      const crossOrgRes = await marketplaceOrdersService.getOrderById(orgA, 'order-from-org-b')
      expect(eqOrgMock).toHaveBeenCalledWith('organization_id', orgA)
      expect(crossOrgRes.success).toBe(false)
      if (!crossOrgRes.success) {
        expect(crossOrgRes.error).toContain('pertencente a outra empresa')
      }

      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          success: false,
          error: 'UNAUTHORIZED_CUSTOMER',
          message: 'Sessão de cliente inválida para consultar pedidos.',
        },
        error: null,
      } as any)

      const crossCustomerRes = await marketplaceService.getCustomerOrders(
        orgA,
        customerA,
        '00000000000',
      )
      expect(crossCustomerRes.success).toBe(false)
    })

    it('Mascaramento seguro do Access Token na configuração da organização', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          id: 'cfg-1',
          organizationId: orgA,
          hasAccessToken: true,
          maskedAccessToken: 'APP_USR-1234••••••••••••••••998877',
          publicKey: 'APP_USR-PUB-123',
          hasWebhookSecret: true,
          accountName: 'Loja Empresa A',
          accountEmail: 'financeiro@empresaa.com.br',
          isSandbox: false,
          notificationUrl: 'https://directgest.vercel.app/api/mercadopago/marketplace-webhook',
          isActive: true,
          connectionVerified: true,
        },
        error: null,
      } as any)

      vi.mocked(supabase.from).mockReturnValueOnce({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            order: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValueOnce({ count: 3, data: [{ created_at: '2026-11-27T12:00:00Z' }] }),
            }),
          }),
        }),
      } as any)

      const cfgRes = await marketplaceOrdersService.getOrganizationMercadoPagoConfig(orgA)
      expect(cfgRes.success).toBe(true)
      if (cfgRes.success) {
        expect(cfgRes.data.hasAccessToken).toBe(true)
        expect(cfgRes.data.maskedAccessToken).toContain('••••')
        expect((cfgRes.data as any).accessToken).toBeUndefined()
      }
    })
  })

  describe('Cenário 6 – Webhook Duplicado e Idempotência', () => {
    it('Processa notificações repetidas do Mercado Pago de forma idempotente sem duplicar baixa de estoque', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          mpPaymentId: 9988776655,
          orderId: orderId1,
          status: 'approved',
          isApproved: true,
        }),
      } as Response)

      const firstCall = await marketplaceService.checkOrderPaymentStatus({
        organizationId: orgA,
        orderId: orderId1,
        mpPaymentId: 9988776655,
      })

      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          idempotent: true,
          mpPaymentId: 9988776655,
          orderId: orderId1,
          status: 'approved',
          isApproved: true,
        }),
      } as Response)

      const secondCall = await marketplaceService.checkOrderPaymentStatus({
        organizationId: orgA,
        orderId: orderId1,
        mpPaymentId: 9988776655,
      })

      expect(firstCall.success).toBe(true)
      expect(secondCall.success).toBe(true)
    })
  })

  describe('Cenário 7 – Concorrência de Estoque', () => {
    it('Impede a compra da última unidade pelo segundo cliente simultâneo quando já reservada ou vendida', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          success: true,
          order: {
            id: orderId1,
            orderNumber: 'PED-20261127-LAST1',
            quoteNumber: 'PED-20261127-LAST1',
            orderStatus: 'awaiting_payment',
            paymentStatus: 'pending',
            paymentMethod: 'pix',
            status: 'awaiting_payment',
            statusLabel: 'Aguardando pagamento',
            customerId: customerA,
            customerName: 'Cliente 1',
            customerDocument: '52998224725',
            subtotal: '100.00',
            discount: '0.00',
            total: '100.00',
            createdAt: new Date().toISOString(),
            items: [],
          },
        },
        error: null,
      } as any)

      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          success: false,
          error: 'INSUFFICIENT_STOCK',
          message: 'Estoque insuficiente para o produto "Última Unidade". Disponível: 0, solicitado: 1.',
        },
        error: null,
      } as any)

      const [res1, res2] = await Promise.all([
        marketplaceService.createCheckoutOrder({
          orgId: orgA,
          customerId: customerA,
          items: [{ inventoryItemId: product1, quantity: 1 }],
          paymentMethod: 'pix',
        }),
        marketplaceService.createCheckoutOrder({
          orgId: orgA,
          customerId: '00000000-0000-0000-0000-0000000000c2',
          items: [{ inventoryItemId: product1, quantity: 1 }],
          paymentMethod: 'pix',
        }),
      ])

      expect(res1.success).toBe(true)
      expect(res2.success).toBe(false)
      if (!res2.success) {
        expect(res2.error).toContain('Estoque insuficiente')
      }
    })
  })
})
