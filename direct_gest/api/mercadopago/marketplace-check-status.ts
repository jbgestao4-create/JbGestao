// Endpoint serverless para consulta ativa de status de um pagamento do Marketplace
// na API oficial do Mercado Pago usando as credenciais da empresa responsável pelo pedido.

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Credentials', 'true')
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version, Authorization'
  )

  if (req.method === 'OPTIONS') {
    return res.status(200).end()
  }

  try {
    const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || ''
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || ''

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {})
    const query = req.query || {}

    const organizationId = body.organizationId || query.organizationId || query.orgId
    const orderId = body.orderId || query.orderId
    const mpPaymentId = body.mpPaymentId || query.paymentId || query.mpPaymentId

    if (!organizationId || (!mpPaymentId && !orderId)) {
      return res.status(400).json({
        error: 'Informe organizationId e paymentId (ou orderId).',
      })
    }

    if (!supabaseUrl || !serviceRoleKey) {
      return res.status(500).json({ error: 'Configuração do servidor ausente.' })
    }

    // 1. Localiza a transação do pedido
    let targetPaymentId = mpPaymentId
    let targetOrderId = orderId

    if (!targetPaymentId || !targetOrderId) {
      const filter = targetPaymentId
        ? `mp_payment_id=eq.${encodeURIComponent(String(targetPaymentId))}&organization_id=eq.${encodeURIComponent(organizationId)}`
        : `order_id=eq.${encodeURIComponent(String(targetOrderId))}&organization_id=eq.${encodeURIComponent(organizationId)}`
      const txRes = await fetch(
        `${supabaseUrl}/rest/v1/marketplace_payment_transactions?${filter}&order=created_at.desc&limit=1`,
        {
          headers: {
            apikey: serviceRoleKey,
            Authorization: `Bearer ${serviceRoleKey}`,
          },
        }
      )
      if (txRes.ok) {
        const rows = await txRes.json()
        if (rows?.[0]) {
          targetPaymentId = rows[0].mp_payment_id
          targetOrderId = rows[0].order_id
        }
      }
    }

    if (!targetPaymentId) {
      return res.status(404).json({ error: 'Transação não encontrada para este pedido.' })
    }

    // 2. Busca Access Token da empresa
    const settingsRes = await fetch(
      `${supabaseUrl}/rest/v1/organization_mercadopago_settings?organization_id=eq.${encodeURIComponent(organizationId)}&select=access_token&limit=1`,
      {
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
        },
      }
    )

    const settingsRows = settingsRes.ok ? await settingsRes.json() : []
    const accessToken = (settingsRows?.[0]?.access_token as string)?.trim() || ''

    if (!accessToken) {
      return res.status(422).json({
        error: 'Access Token do Mercado Pago não configurado para esta empresa.',
      })
    }

    // 3. Consulta status real na API oficial do Mercado Pago
    const mpRes = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(String(targetPaymentId))}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
    })

    if (!mpRes.ok) {
      return res.status(mpRes.status).json({
        error: 'Não foi possível consultar a transação no Mercado Pago.',
      })
    }

    const mpData = await mpRes.json()

    // 4. Sincroniza via RPC idempotente no Supabase
    if (targetOrderId) {
      await fetch(`${supabaseUrl}/rest/v1/rpc/process_marketplace_payment_webhook`, {
        method: 'POST',
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          p_org_id: organizationId,
          p_order_id: targetOrderId,
          p_mp_payment_id: Number(targetPaymentId),
          p_mp_status: mpData.status,
          p_mp_status_detail: mpData.status_detail || null,
          p_raw_payment: mpData,
        }),
      })
    }

    return res.status(200).json({
      success: true,
      mpPaymentId: Number(targetPaymentId),
      orderId: targetOrderId,
      status: mpData.status,
      statusDetail: mpData.status_detail,
      isApproved: mpData.status === 'approved',
      paidAt: mpData.date_approved,
      amount: mpData.transaction_amount,
    })
  } catch (err: any) {
    return res.status(500).json({
      error: err.message || 'Erro ao consultar status do pagamento.',
    })
  }
}
