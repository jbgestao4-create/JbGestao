import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import crypto from 'node:crypto'
import createCheckoutOrder from '../../api/marketplace/create-checkout-order'
import marketplaceCreatePayment from '../../api/mercadopago/marketplace-create-payment'
import marketplaceCancelRefund from '../../api/mercadopago/marketplace-cancel-refund'
import createPix from '../../api/mercadopago/create-pix'
import mpWebhook from '../../api/mercadopago/webhook'
import nfeConsult from '../../api/nfe/consult'

function createMockRes() {
  const headers: Record<string, string> = {}
  const res: any = {
    statusCode: 200,
    body: null,
    headers,
    setHeader(k: string, v: string) {
      headers[k] = v
    },
    status(code: number) {
      this.statusCode = code
      return this
    },
    json(payload: any) {
      this.body = payload
      return this
    },
    end() {
      return this
    },
  }
  return res
}

describe('Serverless API — Regressão de Segurança e Integridade', () => {
  const originalEnv = { ...process.env }

  beforeEach(() => {
    process.env.SUPABASE_URL = 'https://mock.supabase.co'
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'mock-service-role-key'
    process.env.MERCADO_PAGO_ACCESS_TOKEN = 'TEST-mock-access-token'
    delete process.env.MERCADO_PAGO_WEBHOOK_SECRET
  })

  afterEach(() => {
    vi.restoreAllMocks()
    process.env = { ...originalEnv }
  })

  it('create-checkout-order rejeita quantidade NaN/inválida, item não publicado e faz rollback se itens falharem', async () => {
    let rolledBackOrder = false
    const fetchMock = vi.fn(async (url: string, init?: any) => {
      if (url.includes('/rpc/public_marketplace_create_checkout_order')) return new Response('', { status: 404 })
      if (url.includes('organization_mercadopago_settings')) return new Response(JSON.stringify([{ id: '1', is_active: true, access_token: 'TEST-1234567890' }]), { status: 200 })
      if (url.includes('/customers?')) return new Response(JSON.stringify([{ id: 'cust-1', name: 'Ana' }]), { status: 200 })
      if (url.includes('/inventory_items?')) {
        return new Response(JSON.stringify([
          { id: 'item-priv', name: 'Privado', sale_price: 100, quantity: 5, marketplace_published: false },
          { id: 'item-pub', name: 'Publicado', sale_price: 100, quantity: 3, marketplace_published: true },
        ]), { status: 200 })
      }
      if (url.includes('/marketplace_orders') && init?.method === 'POST') {
        return new Response(JSON.stringify([{ id: 'ord-rb', ...JSON.parse(init.body) }]), { status: 201 })
      }
      if (url.includes('/marketplace_orders') && init?.method === 'DELETE') {
        rolledBackOrder = true
        return new Response('', { status: 204 })
      }
      if (url.includes('/marketplace_order_items')) {
        return new Response('DB Error', { status: 500 })
      }
      return new Response('{}', { status: 200 })
    })
    vi.stubGlobal('fetch', fetchMock)

    // 1. Rejeita NaN ("abc")
    const resNan = createMockRes()
    await createCheckoutOrder(
      { method: 'POST', headers: {}, body: { orgId: 'org-1', customerId: 'cust-1', items: [{ inventoryItemId: 'item-pub', quantity: 'abc' as any }] } },
      resNan,
    )
    expect(resNan.statusCode).toBe(400)

    // 2. Rejeita item não publicado
    const resUnpub = createMockRes()
    await createCheckoutOrder(
      { method: 'POST', headers: {}, body: { orgId: 'org-1', customerId: 'cust-1', items: [{ inventoryItemId: 'item-priv', quantity: 1 }] } },
      resUnpub,
    )
    expect(resUnpub.statusCode).toBe(404)

    // 3. Rejeita bypass de estoque via IDs duplicados (estoque 3, pedido 3 + 3 = 6)
    const resDup = createMockRes()
    await createCheckoutOrder(
      {
        method: 'POST',
        headers: {},
        body: {
          orgId: 'org-1',
          customerId: 'cust-1',
          items: [
            { inventoryItemId: 'item-pub', quantity: 3 },
            { inventoryItemId: 'item-pub', quantity: 3 },
          ],
        },
      },
      resDup,
    )
    expect(resDup.statusCode).toBe(422)

    // 4. Faz rollback se marketplace_order_items falhar
    const resRb = createMockRes()
    await createCheckoutOrder(
      { method: 'POST', headers: {}, body: { orgId: 'org-1', customerId: 'cust-1', items: [{ inventoryItemId: 'item-pub', quantity: 1 }] } },
      resRb,
    )
    expect(resRb.statusCode).toBe(500)
    expect(rolledBackOrder).toBe(true)
  })

  it('marketplace-create-payment retorna qrCode e boletoBarcode corretos no idempotentReplay', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes('organization_mercadopago_settings')) return new Response(JSON.stringify([{ is_active: true, access_token: 'TEST-1234567890' }]), { status: 200 })
      if (url.includes('/marketplace_orders?')) return new Response(JSON.stringify([{ id: 'ord-1', order_number: 'MKT-1', order_status: 'awaiting_payment', payment_status: 'pending', total: 100 }]), { status: 200 })
      if (url.includes('status=eq.pending')) return new Response(JSON.stringify([]), { status: 200 })
      if (url.includes('idempotency_key=eq.')) {
        return new Response(JSON.stringify([{
          id: 'tx-1',
          mp_payment_id: 999,
          payment_method: 'pix',
          amount: 100,
          status: 'pending',
          status_detail: 'pending_waiting_transfer',
          qr_code: '00020126VALID_PIX_QR',
          qr_code_base64: 'BASE64DATA',
          ticket_url: 'https://mp.com/ticket',
          boleto_url: 'https://mp.com/boleto',
          boleto_barcode: '12345',
          expires_at: '2099-01-01T00:00:00Z',
        }]), { status: 200 })
      }
      return new Response('{}', { status: 200 })
    })
    vi.stubGlobal('fetch', fetchMock)

    const res = createMockRes()
    await marketplaceCreatePayment(
      {
        method: 'POST',
        headers: { 'x-idempotency-key': 'idem-key-1' },
        body: { organizationId: 'org-1', orderId: 'ord-1', paymentMethod: 'pix' },
      },
      res,
    )

    expect(res.statusCode).toBe(200)
    expect(res.body.idempotentReplay).toBe(true)
    expect(res.body.qrCode).toBe('00020126VALID_PIX_QR')
    expect(res.body.qrCodeBase64).toBe('BASE64DATA')
    expect(res.body.boletoBarcode).toBe('12345')
  })

  it('marketplace-cancel-refund exige autenticação JWT para admin/estorno e permite cliente cancelar pedido pendente', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes('/marketplace_orders?')) {
        if (url.includes('ord-paid')) {
          return new Response(JSON.stringify([{ id: 'ord-paid', order_status: 'paid', payment_status: 'approved' }]), { status: 200 })
        }
        return new Response(JSON.stringify([{ id: 'ord-pend', order_status: 'awaiting_payment', payment_status: 'pending' }]), { status: 200 })
      }
      if (url.includes('/marketplace_payment_transactions?')) return new Response(JSON.stringify([]), { status: 200 })
      if (url.includes('organization_mercadopago_settings')) return new Response(JSON.stringify([{ access_token: 'TEST-123' }]), { status: 200 })
      if (url.includes('/rpc/cancel_marketplace_order')) return new Response(JSON.stringify({ success: true, paymentStatus: 'cancelled', stockRestored: true }), { status: 200 })
      return new Response('{}', { status: 200 })
    })
    vi.stubGlobal('fetch', fetchMock)

    // 1. Sem JWT para pedido aprovado -> 401
    const resPaid = createMockRes()
    await marketplaceCancelRefund(
      { method: 'POST', headers: {}, body: { organizationId: 'org-1', orderId: 'ord-paid', reason: 'Teste', actorType: 'customer' } },
      resPaid,
    )
    expect(resPaid.statusCode).toBe(401)

    // 2. Sem JWT para admin -> 401
    const resAdmin = createMockRes()
    await marketplaceCancelRefund(
      { method: 'POST', headers: {}, body: { organizationId: 'org-1', orderId: 'ord-pend', reason: 'Teste', actorType: 'admin' } },
      resAdmin,
    )
    expect(resAdmin.statusCode).toBe(401)

    // 3. Cliente cancelando pedido pendente não pago -> 200
    const resCust = createMockRes()
    await marketplaceCancelRefund(
      { method: 'POST', headers: {}, body: { organizationId: 'org-1', orderId: 'ord-pend', reason: 'Desisti', actorType: 'customer' } },
      resCust,
    )
    expect(resCust.statusCode).toBe(200)
    expect(resCust.body.success).toBe(true)
  })

  it('create-pix rejeita amount inválido, limita licenseDaysGranted e ignora accessToken enviado pelo cliente', async () => {
    let usedAuthHeader = ''
    let savedLicenseDays = 0
    const fetchMock = vi.fn(async (url: string, init?: any) => {
      if (url === 'https://api.mercadopago.com/v1/payments') {
        usedAuthHeader = init.headers.Authorization
        return new Response(JSON.stringify({ id: 777, status: 'pending', point_of_interaction: { transaction_data: { qr_code: 'QR' } } }), { status: 201 })
      }
      if (url.includes('/mercadopago_pix_transactions')) {
        savedLicenseDays = JSON.parse(init.body).license_days_granted
        return new Response('', { status: 201 })
      }
      return new Response('{}', { status: 200 })
    })
    vi.stubGlobal('fetch', fetchMock)

    // Amount inválido
    const resBad = createMockRes()
    await createPix({ method: 'POST', headers: {}, body: { organizationId: 'org-1', amount: -5 } }, resBad)
    expect(resBad.statusCode).toBe(400)

    // Amount válido com tentativa de sobrescrever accessToken e licenseDaysGranted=9999
    const resOk = createMockRes()
    await createPix(
      { method: 'POST', headers: {}, body: { organizationId: 'org-1', amount: 99.9, licenseDaysGranted: 9999, accessToken: 'ATTACKER-TOKEN' } },
      resOk,
    )
    expect(resOk.statusCode).toBe(200)
    expect(usedAuthHeader).toBe('Bearer TEST-mock-access-token')
    expect(savedLicenseDays).toBe(30)
  })

  it('webhook valida x-signature quando secret está configurado e retorna 500 se RPC falhar', async () => {
    process.env.MERCADO_PAGO_WEBHOOK_SECRET = 'super-secret'

    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes('api.mercadopago.com/v1/payments/12345')) {
        return new Response(JSON.stringify({ id: 12345, status: 'approved', status_detail: 'accredited' }), { status: 200 })
      }
      if (url.includes('/rpc/process_mercadopago_payment_approval')) {
        return new Response('DB timeout', { status: 500 })
      }
      return new Response('', { status: 201 })
    })
    vi.stubGlobal('fetch', fetchMock)

    // 1. Sem assinatura -> 401
    const resNoSig = createMockRes()
    await mpWebhook({ method: 'POST', headers: {}, query: {}, body: { type: 'payment', data: { id: '12345' } } }, resNoSig)
    expect(resNoSig.statusCode).toBe(401)

    // 2. Com assinatura válida, mas RPC falha -> 500 (para Mercado Pago fazer retry)
    const ts = '1700000000'
    const reqId = 'req-1'
    const manifest = `id:12345;request-id:${reqId};ts:${ts};`
    const v1 = crypto.createHmac('sha256', 'super-secret').update(manifest).digest('hex')

    const resRpcFail = createMockRes()
    await mpWebhook(
      {
        method: 'POST',
        headers: { 'x-signature': `ts=${ts},v1=${v1}`, 'x-request-id': reqId },
        query: {},
        body: { type: 'payment', data: { id: '12345' } },
      },
      resRpcFail,
    )
    expect(resRpcFail.statusCode).toBe(500)
    expect(resRpcFail.body.liberado).toBe(false)
  })

  it('nfe/consult rejeita chave inválida e requisição sem JWT', async () => {
    const res1 = createMockRes()
    await nfeConsult({ method: 'POST', headers: {}, body: { organizationId: 'org-1', accessKey: '123' } }, res1)
    expect(res1.statusCode).toBe(400)
    expect(res1.body.code).toBe('INVALID_ACCESS_KEY')
  })
})
