import { describe, expect, it, vi, beforeEach } from 'vitest'
import { marketplaceService } from './marketplace.service'
import { supabase } from '@app/config/supabase'
import { CPF_INVALID_ERROR } from '@modules/customers/utils/customer-document'

vi.mock('@app/config/supabase', () => ({
  supabase: {
    from: vi.fn(),
    rpc: vi.fn(),
  },
}))

describe('marketplaceService', () => {
  const fakeOrgId = '00000000-0000-0000-0000-000000000001'
  const fakeCustomerId = '00000000-0000-0000-0000-000000000002'
  const fakeProductId1 = '00000000-0000-0000-0000-000000000010'

  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('Cenário 1, 2 e 3: Regras de exibição de produtos no Marketplace', () => {
    it('Cenário 1: Produto com flag marcada e estoque disponível aparece no Marketplace', async () => {
      // Simula resposta da RPC retornando o produto elegível
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          success: true,
          products: [
            {
              id: fakeProductId1,
              name: 'Camiseta Polo',
              unitPrice: '89.90',
              quantityOnHand: '15',
              availableInStore: true,
              unit: 'UN',
              imagePath: 'https://example.com/polo.jpg',
              sku: 'SKU-001',
              category: 'Vestuário',
              description: 'Camiseta polo 100% algodão',
            },
          ],
        },
        error: null,
      } as any)

      const result = await marketplaceService.getProducts(fakeOrgId)

      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data).toHaveLength(1)
        expect(result.data[0].id).toBe(fakeProductId1)
        expect(result.data[0].name).toBe('Camiseta Polo')
      }
    })

    it('Cenário 2 e 3: Fallback direto filtra produtos sem flag marcada, sem estoque ou inativos', async () => {
      // Simula falha na RPC para acionar fallback direto
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: null,
        error: { message: 'function not found', code: '42883' },
      } as any)

      const selectMock = vi.fn().mockReturnThis()
      const eqOrgMock = vi.fn().mockReturnThis()
      const eqStoreMock = vi.fn().mockReturnThis()
      const eqActiveMock = vi.fn().mockReturnThis()
      const eqCanSellMock = vi.fn().mockReturnThis()
      const isDeletedMock = vi.fn().mockReturnThis()
      const gtStockMock = vi.fn().mockReturnThis()
      const orderMock = vi.fn().mockResolvedValueOnce({
        data: [
          {
            id: fakeProductId1,
            name: 'Produto Elegível',
            unit_price: 50.0,
            quantity_on_hand: 10,
            available_in_store: true,
            is_active: true,
            can_sell: true,
            deleted_at: null,
            unit: 'UN',
            image_path: null,
            sku: 'SKU-OK',
          },
        ],
        error: null,
      })

      vi.mocked(supabase.from).mockReturnValueOnce({
        select: selectMock.mockReturnValue({
          eq: eqOrgMock.mockReturnValue({
            eq: eqStoreMock.mockReturnValue({
              eq: eqActiveMock.mockReturnValue({
                eq: eqCanSellMock.mockReturnValue({
                  is: isDeletedMock.mockReturnValue({
                    gt: gtStockMock.mockReturnValue({
                      order: orderMock,
                    }),
                  }),
                }),
              }),
            }),
          }),
        }),
      } as any)

      const result = await marketplaceService.getProducts(fakeOrgId)

      expect(result.success).toBe(true)
      // Garante que a query exigiu available_in_store = true, is_active = true, can_sell = true e quantity_on_hand > 0
      expect(supabase.from).toHaveBeenCalledWith('inventory_items')
      expect(eqStoreMock).toHaveBeenCalledWith('available_in_store', true)
      expect(eqActiveMock).toHaveBeenCalledWith('is_active', true)
      expect(eqCanSellMock).toHaveBeenCalledWith('can_sell', true)
      expect(gtStockMock).toHaveBeenCalledWith('quantity_on_hand', 0)
    })
  })

  describe('Cenário 4: Validação de CPF e Consulta de Cliente', () => {
    it('Cenário 5: Cliente com CPF cadastrado é localizado e retorna seus dados', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          success: true,
          found: true,
          customer: {
            id: fakeCustomerId,
            name: 'Maria Souza',
            document: '52998224725',
            phone: '11988887777',
            email: 'maria@example.com',
            address: 'Rua das Flores, 100',
            postalCode: '01001000',
            addressNumber: '100',
          },
        },
        error: null,
      } as any)

      const result = await marketplaceService.checkCustomerByCpf(fakeOrgId, '529.982.247-25')

      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.found).toBe(true)
        expect(result.data.customer?.name).toBe('Maria Souza')
        expect(result.data.customer?.id).toBe(fakeCustomerId)
      }
    })

    it('Cenário 6: Cliente com CPF válido mas não cadastrado retorna found: false', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          success: true,
          found: false,
          message: 'Não encontramos um cadastro com esse CPF. Deseja realizar seu cadastro?',
        },
        error: null,
      } as any)

      const result = await marketplaceService.checkCustomerByCpf(fakeOrgId, '529.982.247-25')

      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.found).toBe(false)
        expect(result.data.customer).toBeUndefined()
      }
    })

    it('Bloqueia consulta com CPF inválido sem chamar o banco de dados', async () => {
      const result = await marketplaceService.checkCustomerByCpf(fakeOrgId, '111.111.111-11')

      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error).toBe(CPF_INVALID_ERROR)
      }
      expect(supabase.rpc).not.toHaveBeenCalled()
      expect(supabase.from).not.toHaveBeenCalled()
    })
  })

  describe('Cenário 6 e 7: Cadastro de Novo Cliente pelo Marketplace', () => {
    it('Realiza o cadastro com validação de CPF e retorna o cliente criado', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          success: true,
          customer: {
            id: fakeCustomerId,
            name: 'Carlos Oliveira',
            document: '52998224725',
            phone: '11999998888',
            email: 'carlos@example.com',
          },
        },
        error: null,
      } as any)

      const result = await marketplaceService.registerCustomer(fakeOrgId, {
        name: 'Carlos Oliveira',
        personType: 'individual',
        document: '529.982.247-25',
        phone: '11999998888',
        email: 'carlos@example.com',
      })

      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.id).toBe(fakeCustomerId)
        expect(result.data.name).toBe('Carlos Oliveira')
      }
    })

    it('Rejeita cadastro com CPF inválido', async () => {
      const result = await marketplaceService.registerCustomer(fakeOrgId, {
        name: 'Carlos Invalido',
        personType: 'individual',
        document: '123.456.789-00', // DVs inválidos
      })

      expect(result.success).toBe(false)
      expect(supabase.rpc).not.toHaveBeenCalled()
    })
  })

  describe('Cenário 8, 9, 10 e 11: Criação da Ordem de Compra e Validação de Estoque', () => {
    it('Cenário 10: Gera Ordem de Compra vinculada ao cliente com status draft e notas do Marketplace', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          success: true,
          order: {
            id: 'quote-uuid-1234',
            quoteNumber: 'MKP-2026-123456',
            status: 'draft',
            statusLabel: 'Aguardando processamento',
            customerId: fakeCustomerId,
            customerName: 'Maria Souza',
            customerDocument: '52998224725',
            subtotal: '179.80',
            discount: '0.00',
            total: '179.80',
            createdAt: new Date().toISOString(),
            items: [
              {
                inventoryItemId: fakeProductId1,
                description: 'Camiseta Polo',
                quantity: 2,
                unitPrice: '89.90',
                total: '179.80',
              },
            ],
          },
        },
        error: null,
      } as any)

      const result = await marketplaceService.createOrder(
        fakeOrgId,
        fakeCustomerId,
        [{ inventoryItemId: fakeProductId1, quantity: 2 }],
        'Entregar no período da tarde',
      )

      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.quoteNumber).toMatch(/^MKP-/)
        expect(result.data.status).toBe('draft')
        expect(result.data.total).toBe('179.80')
        expect(result.data.customerId).toBe(fakeCustomerId)
      }
    })

    it('Cenário 8 e 9: Rejeita Ordem de Compra quando estoque é insuficiente no backend', async () => {
      // Simula resposta da RPC rejeitando por estoque
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          success: false,
          error: 'INSUFFICIENT_STOCK',
          message: 'Estoque insuficiente para o produto "Camiseta Polo". Quantidade disponível: 2, solicitada: 10.',
        },
        error: null,
      } as any)

      const result = await marketplaceService.createOrder(fakeOrgId, fakeCustomerId, [
        { inventoryItemId: fakeProductId1, quantity: 10 },
      ])

      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error).toContain('Estoque insuficiente')
      }
    })

    it('Cenário 9 (Fallback): Valida estoque e disponibilidade em tempo real consultando o banco', async () => {
      // Simula erro na RPC para executar fallback com checagem rigorosa
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: null,
        error: { message: 'function not found' },
      } as any)

      // Retorna produto com estoque apenas de 1 unidade
      const selectMock = vi.fn().mockReturnThis()
      const eqMock = vi.fn().mockReturnThis()
      const inMock = vi.fn().mockResolvedValueOnce({
        data: [
          {
            id: fakeProductId1,
            name: 'Produto Estoque Baixo',
            unit: 'UN',
            unit_price: 100.0,
            quantity_on_hand: 1, // Apenas 1 disponível
            is_active: true,
            can_sell: true,
            available_in_store: true,
          },
        ],
        error: null,
      })

      vi.mocked(supabase.from).mockReturnValueOnce({
        select: selectMock.mockReturnValue({
          eq: eqMock.mockReturnValue({
            in: inMock,
          }),
        }),
      } as any)

      // Solicita 5 unidades quando só há 1
      const result = await marketplaceService.createOrder(fakeOrgId, fakeCustomerId, [
        { inventoryItemId: fakeProductId1, quantity: 5 },
      ])

      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error).toContain('Estoque insuficiente para o produto "Produto Estoque Baixo"')
      }
    })

    it('Cenário 11: Ordem de Compra é criada com status draft e notas indicando Marketplace (sem baixa definitiva)', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: null,
        error: { message: 'function not found' },
      } as any)

      // Mock dos itens do banco com preço e estoque suficientes
      vi.mocked(supabase.from).mockReturnValueOnce({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        in: vi.fn().mockResolvedValueOnce({
          data: [
            {
              id: fakeProductId1,
              name: 'Item A',
              unit: 'UN',
              unit_price: 50.0,
              quantity_on_hand: 10,
              is_active: true,
              can_sell: true,
              available_in_store: true,
            },
          ],
          error: null,
        }),
      } as any)

      // Mock da inserção em quotes
      const insertQuoteMock = vi.fn().mockReturnThis()
      const selectSingleMock = vi.fn().mockResolvedValueOnce({
        data: { id: 'quote-uuid-99', created_at: new Date().toISOString() },
        error: null,
      })

      vi.mocked(supabase.from).mockReturnValueOnce({
        insert: insertQuoteMock.mockReturnValue({
          select: vi.fn().mockReturnValue({
            single: selectSingleMock,
          }),
        }),
      } as any)

      // Mock inserção em quote_items
      vi.mocked(supabase.from).mockReturnValueOnce({
        insert: vi.fn().mockResolvedValueOnce({ error: null }),
      } as any)

      // Mock consulta de cliente
      vi.mocked(supabase.from).mockReturnValueOnce({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValueOnce({
          data: { name: 'Cliente Teste', document: '52998224725' },
        }),
      } as any)

      const result = await marketplaceService.createOrder(fakeOrgId, fakeCustomerId, [
        { inventoryItemId: fakeProductId1, quantity: 2 },
      ])

      expect(result.success).toBe(true)
      // Verifica payload enviado para quotes: status 'draft' e identificação do Marketplace
      expect(insertQuoteMock).toHaveBeenCalledWith(
        expect.objectContaining({
          organization_id: fakeOrgId,
          customer_id: fakeCustomerId,
          status: 'draft',
          notes: expect.stringContaining('[Pedido Marketplace]'),
          total: '100.00',
        }),
      )
    })
  })
})
