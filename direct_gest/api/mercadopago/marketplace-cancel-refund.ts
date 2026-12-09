// Endpoint serverless para cancelamento ou estorno (refund) de pagamento do Marketplace
// diretamente na API oficial do Mercado Pago usando as credenciais da empresa,
// seguido de devolução transacional e idempotente dos produtos ao estoque.

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Credentials', 'true')
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS')
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version, Authorization'
  )

  if (req.method === 'OPTIONS') {
    return res.status(200).end()
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método não permitido. Utilize POST.' })
  }

  try {
    const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || ''
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || ''

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {})
    const {
      organizationId,
      orderId,
      reason,
      actorType = 'admin',
      actorName = 'Administração',
    } = body

    if (!organizationId || !orderId || !reason?.trim()) {
      return res.status(400).json({
        error: 'Informe organizationId, orderId e a justificativa (reason) do cancelamento.',
      })
    }

    if (!supabaseUrl || !serviceRoleKey) {
      return res.status(500).json({ error: 'Configuração do servidor ausente.' })
    }

    // 1. Consulta o pedido e a transação no banco garantindo isolamento multi-tenant
    const orderRes = await fetch(
      `${supabaseUrl}/rest/v1/marketplace_orders?id=eq.${encodeURIComponent(orderId)}&organization_id=eq.${encodeURIComponent(organizationId)}&select=*&limit=1`,
      {
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
        },
      }
    )

    const orderRows = orderRes.ok ? await orderRes.json() : []
    const order = orderRows?.[0]

    if (!order) {
      return res.status(404).json({ error: 'Pedido não encontrado para esta empresa.' })
    }

    if (order.order_status === 'cancelled') {
      return res.status(200).json({
        success: true,
        idempotent: true,
        message: 'Este pedido já se encontra cancelado.',
      })
    }

    // 1b. Validação de autenticação e autorização para ações administrativas e qualquer estorno real
    const requiresAdminAuth = actorType !== 'customer' || order.payment_status === 'approved'
    if (requiresAdminAuth) {
      const authHeader = String(req.headers?.authorization || '')
      const userJwt = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''
      const anonKey = process.env.VITE_SUPABASE_ANON_KEY || ''

      if (!userJwt) {
        return res.status(401).json({
          error: 'Autenticação obrigatória para cancelar/estornar este pedido.',
        })
      }

      const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
        headers: {
          apikey: anonKey || serviceRoleKey,
          Authorization: `Bearer ${userJwt}`,
        },
      })
      if (!userRes.ok) {
        return res.status(401).json({
          error: 'Sessão inválida ou expirada. Faça login novamente.',
        })
      }

      const userData = (await userRes.json().catch(() => ({}))) as { id?: string }
      if (!userData?.id) {
        return res.status(401).json({ error: 'Usuário não autenticado.' })
      }

      const memberRes = await fetch(
        `${supabaseUrl}/rest/v1/organization_members?organization_id=eq.${encodeURIComponent(organizationId)}&user_id=eq.${encodeURIComponent(userData.id)}&select=organization_id,user_id&limit=1`,
        {
          headers: {
            apikey: serviceRoleKey,
            Authorization: `Bearer ${serviceRoleKey}`,
          },
        },
      )
      const memberRows = memberRes.ok ? await memberRes.json().catch(() => []) : []
      if (!Array.isArray(memberRows) || memberRows.length === 0) {
        return res.status(403).json({
          error: 'Usuário sem permissão para cancelar ou estornar pedidos desta empresa.',
        })
      }
    }

    const txRes = await fetch(
      `${supabaseUrl}/rest/v1/marketplace_payment_transactions?order_id=eq.${encodeURIComponent(orderId)}&organization_id=eq.${encodeURIComponent(organizationId)}&order=created_at.desc&limit=1`,
      {
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
        },
      }
    )

    const txRows = txRes.ok ? await txRes.json() : []
    const latestTx = txRows?.[0]

    // 2. Busca credenciais do Mercado Pago da empresa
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

    let refundConfirmed = false

    // 3. Se existe pagamento no Mercado Pago, executa cancelamento ou estorno (refund) na API oficial
    if (latestTx?.mp_payment_id && accessToken) {
      const mpId = latestTx.mp_payment_id

      if (order.payment_status === 'approved' || latestTx.status === 'approved') {
        // Pagamento já aprovado: solicita estorno (POST /v1/payments/{id}/refunds)
        const refundRes = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(String(mpId))}/refunds`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'X-Idempotency-Key': crypto.randomUUID(),
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({}),
        })

        const refundData = await refundRes.json().catch(() => ({}))

        if (!refundRes.ok) {
          // Verifica se já foi estornado anteriormente no Mercado Pago
          const checkRes = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(String(mpId))}`, {
            method: 'GET',
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },
          })
          const checkData = checkRes.ok ? await checkRes.json().catch(() => ({})) : {}

          if (checkData.status === 'refunded' || checkData.status === 'cancelled') {
            refundConfirmed = true
          } else {
            return res.status(refundRes.status).json({
              error:
                refundData.message ||
                refundData.cause?.[0]?.description ||
                'Não foi possível processar o estorno no Mercado Pago. O pedido não foi cancelado para preservar a consistência financeira.',
              details: refundData,
            })
          }
        } else {
          refundConfirmed = true
        }
      } else if (latestTx.status === 'pending' || latestTx.status === 'in_process') {
        // Cobrança ainda pendente: cancela a cobrança no Mercado Pago (PUT /v1/payments/{id})
        await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(String(mpId))}`, {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ status: 'cancelled' }),
        }).catch(() => null)
      }
    } else if (order.payment_status === 'approved') {
      return res.status(422).json({
        error: 'Este pedido possui pagamento aprovado, mas o Access Token da empresa não está disponível para processar o estorno no Mercado Pago.',
      })
    }

    // 4. Executa a RPC transacional cancel_marketplace_order para atualizar pedido, liberar/devolver estoque e gravar histórico
    const cancelRpcRes = await fetch(`${supabaseUrl}/rest/v1/rpc/cancel_marketplace_order`, {
      method: 'POST',
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        p_org_id: organizationId,
        p_order_id: orderId,
        p_reason: reason.trim(),
        p_actor_type: actorType,
        p_actor_name: actorName,
        p_refund_confirmed: refundConfirmed,
      }),
    })

    const cancelData = await cancelRpcRes.json().catch(() => ({}))

    if (!cancelRpcRes.ok || !cancelData?.success) {
      return res.status(400).json({
        error: cancelData?.message || 'Erro ao cancelar pedido no banco de dados.',
      })
    }

    return res.status(200).json({
      success: true,
      orderId,
      orderStatus: 'cancelled',
      paymentStatus: cancelData.paymentStatus,
      refundProcessed: refundConfirmed,
      stockRestored: Boolean(cancelData.stockRestored),
    })
  } catch (err: any) {
    console.error('Erro ao cancelar/estornar pedido:', err)
    return res.status(500).json({
      error: err.message || 'Erro interno ao processar cancelamento/estorno.',
    })
  }
}
