// Endpoint serverless de contingência para criação de pedido do Marketplace
// quando a RPC public_marketplace_create_checkout_order não estiver no schema cache do PostgREST.
// Valida estoque e recalcula preços diretamente do banco (nunca confia em valores do cliente).

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Credentials', 'true')
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS')
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version, Authorization',
  )
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private')
  res.setHeader('Pragma', 'no-cache')
  res.setHeader('Expires', '0')

  if (req.method === 'OPTIONS') {
    return res.status(200).end()
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Método não permitido. Utilize POST.' })
  }

  try {
    const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || ''
    const serviceRoleKey =
      process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || ''

    if (!supabaseUrl || !serviceRoleKey) {
      return res.status(500).json({
        success: false,
        error: 'Configuração de servidor Supabase ausente para criar o pedido.',
      })
    }

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}
    const { orgId, customerId, items, paymentMethod, customerOverrides, notes } = body as {
      orgId?: string
      customerId?: string
      items?: Array<{ inventoryItemId: string; quantity: number }>
      paymentMethod?: string
      customerOverrides?: Record<string, any>
      notes?: string | null
    }

    if (!orgId || !customerId || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Parâmetros obrigatórios ausentes: orgId, customerId e items.',
      })
    }

    const method = paymentMethod === 'boleto' ? 'boleto' : 'pix'
    const authHeaders = {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
      'Content-Type': 'application/json',
    }

    // 1. Tenta primeiro a RPC oficial via service_role
    const rpcRes = await fetch(`${supabaseUrl}/rest/v1/rpc/public_marketplace_create_checkout_order`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        p_org_id: orgId,
        p_customer_id: customerId,
        p_items: items,
        p_payment_method: method,
        p_customer_overrides: customerOverrides || {},
        p_notes: notes || null,
      }),
    })

    if (rpcRes.ok) {
      const rpcData = await rpcRes.json()
      if (rpcData?.success && rpcData?.order) {
        return res.status(200).json({ success: true, order: rpcData.order })
      }
      return res.status(422).json({
        success: false,
        error: rpcData?.message || 'Não foi possível criar o pedido.',
        code: rpcData?.error,
      })
    }

    // 2. Fallback direto nas tabelas caso a RPC ainda não esteja no schema cache
    // 2a. Verifica integração Mercado Pago ativa da empresa
    const mpRes = await fetch(
      `${supabaseUrl}/rest/v1/organization_mercadopago_settings?organization_id=eq.${encodeURIComponent(orgId)}&select=id,is_active,access_token&limit=1`,
      { headers: authHeaders },
    )
    const mpRows = mpRes.ok ? await mpRes.json() : []
    const mpCfg = mpRows?.[0]
    if (!mpCfg || !mpCfg.is_active || String(mpCfg.access_token || '').trim().length < 10) {
      return res.status(422).json({
        success: false,
        error: 'O pagamento online está temporariamente indisponível para esta empresa.',
        code: 'PAYMENT_GATEWAY_UNAVAILABLE',
      })
    }

    // 2b. Carrega cliente
    const custRes = await fetch(
      `${supabaseUrl}/rest/v1/customers?id=eq.${encodeURIComponent(customerId)}&organization_id=eq.${encodeURIComponent(orgId)}&select=*&limit=1`,
      { headers: authHeaders },
    )
    const custRows = custRes.ok ? await custRes.json() : []
    const cust = custRows?.[0]
    if (!cust) {
      return res.status(404).json({
        success: false,
        error: 'Cadastro do cliente não encontrado nesta empresa.',
      })
    }

    // 2c. Carrega itens do estoque e recalcula valores no servidor
    const itemIds = items.map((i) => i.inventoryItemId).filter(Boolean)
    const invRes = await fetch(
      `${supabaseUrl}/rest/v1/inventory_items?organization_id=eq.${encodeURIComponent(orgId)}&id=in.(${itemIds.map((id) => encodeURIComponent(id)).join(',')})&select=id,name,sku,sale_price,quantity,marketplace_published,marketplace_discount_amount,marketplace_discount_percent`,
      { headers: authHeaders },
    )
    const invRows: any[] = invRes.ok ? await invRes.json() : []
    const invMap = new Map(invRows.map((r) => [r.id, r]))

    let subtotal = 0
    let discountTotal = 0
    let total = 0
    const orderItemsPayload: any[] = []

    // Agrega quantidades por item para impedir bypass de estoque via IDs duplicados
    const aggregatedItems = new Map<string, number>()
    for (const item of items) {
      const qty = Number(item.quantity)
      if (!item.inventoryItemId || !Number.isFinite(qty) || !Number.isInteger(qty) || qty <= 0) {
        return res.status(400).json({
          success: false,
          error: 'A quantidade de cada produto deve ser um número inteiro maior que zero.',
        })
      }
      aggregatedItems.set(item.inventoryItemId, (aggregatedItems.get(item.inventoryItemId) || 0) + qty)
    }

    for (const [inventoryItemId, qty] of aggregatedItems.entries()) {
      const dbItem = invMap.get(inventoryItemId)
      if (!dbItem || dbItem.marketplace_published !== true) {
        return res.status(404).json({
          success: false,
          error: 'Um dos produtos selecionados não foi encontrado ou não está disponível na loja.',
        })
      }

      const available = Number(dbItem.quantity ?? 0)
      if (available < qty) {
        return res.status(422).json({
          success: false,
          error: `Estoque insuficiente para "${dbItem.name}". Disponível: ${available}.`,
        })
      }

      const unitPrice = Number(dbItem.sale_price ?? 0)
      const discAmt = Number(dbItem.marketplace_discount_amount ?? 0)
      const discPct = Number(dbItem.marketplace_discount_percent ?? 0)
      const discountUnit =
        discAmt > 0
          ? Math.min(unitPrice, discAmt)
          : discPct > 0
            ? Math.round(unitPrice * (discPct / 100) * 100) / 100
            : 0

      const itemSubtotal = Math.round(unitPrice * qty * 100) / 100
      const itemDiscount = Math.round(discountUnit * qty * 100) / 100
      const itemTotal = Math.max(0, Math.round((itemSubtotal - itemDiscount) * 100) / 100)

      subtotal = Math.round((subtotal + itemSubtotal) * 100) / 100
      discountTotal = Math.round((discountTotal + itemDiscount) * 100) / 100
      total = Math.round((total + itemTotal) * 100) / 100

      orderItemsPayload.push({
        inventory_item_id: dbItem.id,
        product_name: dbItem.name,
        sku: dbItem.sku || null,
        quantity: qty,
        unit_price: unitPrice,
        discount_unit: discountUnit,
        subtotal: itemSubtotal,
        discount_total: itemDiscount,
        total: itemTotal,
      })
    }

    const ov = customerOverrides || {}
    const orderNumber = `MKT-${Date.now().toString().slice(-8)}-${Math.floor(100 + Math.random() * 900)}`
    const reservationExpiry = new Date(Date.now() + 24 * 60 * 60_000).toISOString()

    // 2d. Insere marketplace_orders
    const orderInsertRes = await fetch(`${supabaseUrl}/rest/v1/marketplace_orders`, {
      method: 'POST',
      headers: {
        ...authHeaders,
        Prefer: 'return=representation',
      },
      body: JSON.stringify({
        organization_id: orgId,
        customer_id: customerId,
        order_number: orderNumber,
        order_status: 'awaiting_payment',
        payment_status: 'pending',
        payment_method: method,
        subtotal,
        discount_total: discountTotal,
        total,
        customer_name: ov.name || cust.name,
        customer_document: ov.document || cust.document,
        customer_email: ov.email || cust.email,
        customer_phone: ov.phone || cust.phone,
        customer_postal_code: ov.postalCode || cust.postal_code,
        customer_street: ov.street || null,
        customer_address_number: ov.addressNumber || cust.address_number || null,
        customer_complement: ov.complement || null,
        customer_neighborhood: ov.neighborhood || null,
        customer_city: ov.city || null,
        customer_state: ov.state || null,
        customer_address: ov.address || cust.address || null,
        notes: notes || null,
        stock_reservation_expires_at: reservationExpiry,
      }),
    })

    if (!orderInsertRes.ok) {
      const errText = await orderInsertRes.text().catch(() => '')
      return res.status(500).json({
        success: false,
        error: `Não foi possível registrar o pedido no banco (${orderInsertRes.status}). ${errText}`,
      })
    }

    const insertedOrders = await orderInsertRes.json()
    const createdOrder = insertedOrders?.[0]
    if (!createdOrder?.id) {
      return res.status(500).json({
        success: false,
        error: 'Pedido criado sem identificador retornado.',
      })
    }

    // 2e. Insere marketplace_order_items (com rollback do pedido em caso de falha)
    const itemsInsertRes = await fetch(`${supabaseUrl}/rest/v1/marketplace_order_items`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify(
        orderItemsPayload.map((it) => ({
          ...it,
          organization_id: orgId,
          order_id: createdOrder.id,
        })),
      ),
    })

    if (!itemsInsertRes.ok) {
      const errText = await itemsInsertRes.text().catch(() => '')
      await fetch(
        `${supabaseUrl}/rest/v1/marketplace_orders?id=eq.${encodeURIComponent(createdOrder.id)}&organization_id=eq.${encodeURIComponent(orgId)}`,
        { method: 'DELETE', headers: authHeaders },
      ).catch(() => null)
      return res.status(500).json({
        success: false,
        error: `Não foi possível registrar os itens do pedido (${itemsInsertRes.status}). ${errText}`.trim(),
      })
    }

    return res.status(200).json({
      success: true,
      order: {
        id: createdOrder.id,
        organizationId: createdOrder.organization_id,
        customerId: createdOrder.customer_id,
        orderNumber: createdOrder.order_number,
        orderStatus: createdOrder.order_status,
        paymentStatus: createdOrder.payment_status,
        paymentMethod: createdOrder.payment_method,
        subtotal: Number(createdOrder.subtotal),
        discountTotal: Number(createdOrder.discount_total),
        total: Number(createdOrder.total),
        stockReservationExpiresAt: createdOrder.stock_reservation_expires_at,
        createdAt: createdOrder.created_at,
      },
    })
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Erro interno ao criar pedido no checkout.',
    })
  }
}
