// Endpoint serverless para criação de cobrança individual (Pix ou Boleto Bancário)
// no Mercado Pago usando EXCLUSIVAMENTE as credenciais configuradas pela empresa do pedido.
// Respeita o isolamento multi-tenant e recalcula/valida o valor diretamente do pedido no banco.

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Credentials', 'true')
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,POST')
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version, Authorization, X-Idempotency-Key'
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
      paymentMethod,
      payer,
    } = body

    if (!organizationId || !orderId) {
      return res.status(400).json({
        error: 'Parâmetros obrigatórios ausentes: organizationId e orderId.',
      })
    }

    const method = paymentMethod === 'boleto' ? 'boleto' : 'pix'

    if (!supabaseUrl || !serviceRoleKey) {
      return res.status(500).json({
        error: 'Configuração de servidor Supabase ausente para validar o pedido.',
      })
    }

    // 1. Busca as configurações do Mercado Pago EXCLUSIVAS da empresa (NÃO usa credencial global do admin)
    const orgSettingsRes = await fetch(
      `${supabaseUrl}/rest/v1/organization_mercadopago_settings?organization_id=eq.${encodeURIComponent(organizationId)}&select=*&limit=1`,
      {
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
        },
      }
    )

    if (!orgSettingsRes.ok) {
      return res.status(500).json({
        error: 'Não foi possível verificar as configurações de pagamento da empresa.',
      })
    }

    const settingsRows = await orgSettingsRes.json()
    const orgMpSettings = settingsRows?.[0]

    if (!orgMpSettings || !orgMpSettings.is_active || !orgMpSettings.access_token || orgMpSettings.access_token.trim().length < 10) {
      return res.status(422).json({
        error: 'O pagamento online está temporariamente indisponível para esta empresa.',
        code: 'PAYMENT_GATEWAY_UNAVAILABLE',
      })
    }

    const accessToken = (orgMpSettings.access_token as string).trim()
    const baseWebhookUrl =
      (orgMpSettings.notification_url as string)?.trim() ||
      'https://directgest.vercel.app/api/mercadopago/marketplace-webhook'
    const notificationUrl = baseWebhookUrl.includes('?')
      ? `${baseWebhookUrl}&orgId=${encodeURIComponent(organizationId)}`
      : `${baseWebhookUrl}?orgId=${encodeURIComponent(organizationId)}`

    // 2. Busca o pedido diretamente no banco de dados (não confia em valores enviados pelo navegador)
    const orderRes = await fetch(
      `${supabaseUrl}/rest/v1/marketplace_orders?id=eq.${encodeURIComponent(orderId)}&organization_id=eq.${encodeURIComponent(organizationId)}&select=*&limit=1`,
      {
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
        },
      }
    )

    if (!orderRes.ok) {
      return res.status(500).json({ error: 'Erro ao consultar dados do pedido.' })
    }

    const orderRows = await orderRes.json()
    const order = orderRows?.[0]

    if (!order) {
      return res.status(404).json({
        error: 'Pedido não encontrado para esta empresa.',
      })
    }

    if (order.order_status === 'cancelled') {
      return res.status(400).json({
        error: 'Este pedido foi cancelado e não pode receber novas cobranças.',
      })
    }

    if (order.payment_status === 'approved') {
      return res.status(400).json({
        error: 'O pagamento deste pedido já foi aprovado.',
      })
    }

    // 3. Verifica se já existe uma transação pendente e dentro da validade para a mesma modalidade (evita duplicidade)
    const existingTxRes = await fetch(
      `${supabaseUrl}/rest/v1/marketplace_payment_transactions?order_id=eq.${encodeURIComponent(orderId)}&organization_id=eq.${encodeURIComponent(organizationId)}&payment_method=eq.${method}&status=eq.pending&order=created_at.desc&limit=1`,
      {
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
        },
      }
    )

    if (existingTxRes.ok) {
      const existingTxs = await existingTxRes.json()
      const existingTx = existingTxs?.[0]
      if (existingTx && existingTx.mp_payment_id) {
        const notExpired = !existingTx.expires_at || new Date(existingTx.expires_at).getTime() > Date.now() + 60000
        if (notExpired) {
          return res.status(200).json({
            success: true,
            reused: true,
            transactionId: existingTx.id,
            mpPaymentId: existingTx.mp_payment_id,
            paymentMethod: existingTx.payment_method,
            amount: Number(existingTx.amount),
            status: existingTx.status,
            statusDetail: existingTx.status_detail,
            qrCode: existingTx.qr_code || '',
            qrCodeBase64: existingTx.qr_code_base64 || '',
            ticketUrl: existingTx.ticket_url || '',
            boletoUrl: existingTx.boleto_url || existingTx.ticket_url || '',
            boletoBarcode: existingTx.boleto_barcode || '',
            expiresAt: existingTx.expires_at,
          })
        }
      }
    }

    // 4. Monta payload oficial da API v1/payments do Mercado Pago com chave de idempotência do cliente (ou fallback)
    const rawClientKey =
      (typeof body.idempotencyKey === 'string' && body.idempotencyKey.trim()) ||
      (typeof req.headers?.['x-idempotency-key'] === 'string' && req.headers['x-idempotency-key'].trim()) ||
      ''
    const idempotencyKey = rawClientKey || crypto.randomUUID()

    // Se o cliente reenviou com a mesma chave, verifica se já existe transação criada no banco
    if (rawClientKey) {
      const existingTxRes = await fetch(
        `${supabaseUrl}/rest/v1/marketplace_payment_transactions?organization_id=eq.${encodeURIComponent(organizationId)}&idempotency_key=eq.${encodeURIComponent(idempotencyKey)}&select=*&limit=1`,
        {
          headers: {
            apikey: serviceRoleKey,
            Authorization: `Bearer ${serviceRoleKey}`,
          },
        },
      )
      if (existingTxRes.ok) {
        const existingTxRows = await existingTxRes.json().catch(() => [])
        const existingTx = existingTxRows?.[0]
        if (existingTx) {
          return res.status(200).json({
            success: true,
            idempotentReplay: true,
            transactionId: existingTx.id,
            mpPaymentId: existingTx.mp_payment_id,
            paymentMethod: existingTx.payment_method || method,
            amount: Number(existingTx.amount ?? order.total),
            status: existingTx.status,
            statusDetail: existingTx.status_detail || '',
            qrCode: existingTx.qr_code || '',
            qrCodeBase64: existingTx.qr_code_base64 || '',
            ticketUrl: existingTx.ticket_url || '',
            boletoUrl: existingTx.boleto_url || existingTx.ticket_url || '',
            boletoBarcode: existingTx.boleto_barcode || '',
            expiresAt: existingTx.expires_at,
          })
        }
      }
    }
    const officialAmount = Number(Number(order.total).toFixed(2))
    const rawName = (payer?.name || order.customer_name || 'Cliente').trim()
    const nameParts = rawName.split(/\s+/)
    const firstName = nameParts[0] || 'Cliente'
    const lastName = nameParts.slice(1).join(' ') || 'Comprador'
    const cleanDoc = (payer?.document || order.customer_document || '').replace(/[^0-9A-Za-z]/g, '')
    const docType = cleanDoc.length > 11 ? 'CNPJ' : 'CPF'
    const payerEmail = (payer?.email || order.customer_email || 'comprador@directgest.com.br').trim()

    const postalCode = (payer?.postalCode || order.customer_postal_code || '01001000').replace(/\D/g, '') || '01001000'
    const streetName = (payer?.street || order.customer_street || order.customer_address || 'Rua Principal').trim() || 'Rua Principal'
    const streetNumber = (payer?.addressNumber || order.customer_address_number || 'SN').trim() || 'SN'
    const neighborhood = (payer?.neighborhood || order.customer_neighborhood || 'Centro').trim() || 'Centro'
    const city = (payer?.city || order.customer_city || 'São Paulo').trim() || 'São Paulo'
    const federalUnit = ((payer?.state || order.customer_state || 'SP').trim().toUpperCase().slice(0, 2)) || 'SP'

    const expirationDate =
      method === 'boleto'
        ? new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString()
        : new Date(Date.now() + 30 * 60 * 1000).toISOString()

    const mpPayload: any = {
      transaction_amount: officialAmount,
      description: `Pedido #${order.order_number} - Marketplace`,
      payment_method_id: method === 'boleto' ? 'bolbradesco' : 'pix',
      date_of_expiration: expirationDate,
      external_reference: `${organizationId}:${order.id}`,
      metadata: {
        organization_id: organizationId,
        order_id: order.id,
        order_number: order.order_number,
        source: 'directgest_marketplace',
      },
      payer: {
        email: payerEmail,
        first_name: firstName,
        last_name: lastName,
        identification: {
          type: docType,
          number: cleanDoc,
        },
        address: {
          zip_code: postalCode,
          street_name: streetName,
          street_number: streetNumber,
          neighborhood,
          city,
          federal_unit: federalUnit,
        },
      },
    }

    if (notificationUrl.startsWith('https://')) {
      mpPayload.notification_url = notificationUrl
    }

    // 5. Envia requisição para a API oficial do Mercado Pago
    const mpRes = await fetch('https://api.mercadopago.com/v1/payments', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'X-Idempotency-Key': idempotencyKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(mpPayload),
    })

    const mpData = await mpRes.json().catch(() => ({}))

    if (!mpRes.ok) {
      let friendlyError =
        mpData.message ||
        mpData.cause?.[0]?.description ||
        `Não foi possível gerar a cobrança via ${method === 'boleto' ? 'Boleto' : 'Pix'} no Mercado Pago.`

      const rawMpJson = JSON.stringify(mpData)
      if (rawMpJson.includes('Unauthorized use of live credentials')) {
        friendlyError =
          'As credenciais de Produção do Mercado Pago desta loja ainda não foram ativadas no painel Mercado Pago Developers, ou pertencem a um usuário de teste.'
      } else if (
        rawMpJson.includes('without key enabled for QR') ||
        rawMpJson.includes('Collector user without key')
      ) {
        friendlyError =
          'A conta do Mercado Pago desta empresa não possui uma Chave PIX cadastrada/habilitada para gerar QR Code. Acesse a conta do Mercado Pago vinculada ao Access Token, cadastre e ative uma Chave PIX (ou utilize credenciais de Produção de uma conta com PIX ativo).'
      }

      return res.status(mpRes.status).json({
        error: friendlyError,
        details: mpData,
      })
    }

    const txData = mpData.point_of_interaction?.transaction_data
    const qrCode = txData?.qr_code || ''
    const qrCodeBase64 = txData?.qr_code_base64 || ''
    const ticketUrl = txData?.ticket_url || mpData.transaction_details?.external_resource_url || ''
    const boletoUrl = mpData.transaction_details?.external_resource_url || ticketUrl || ''
    const boletoBarcode = mpData.barcode?.content || mpData.transaction_details?.digitable_line || ''
    const finalExpiresAt = mpData.date_of_expiration || expirationDate

    // 6. Persiste a transação na tabela marketplace_payment_transactions
    const insertTxRes = await fetch(`${supabaseUrl}/rest/v1/marketplace_payment_transactions`, {
      method: 'POST',
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
      },
      body: JSON.stringify({
        organization_id: organizationId,
        order_id: order.id,
        customer_id: order.customer_id,
        mp_payment_id: mpData.id,
        idempotency_key: idempotencyKey,
        payment_method: method,
        status: mpData.status === 'approved' ? 'approved' : mpData.status === 'in_process' ? 'in_process' : 'pending',
        status_detail: mpData.status_detail || 'pending_waiting_payment',
        amount: officialAmount,
        qr_code: qrCode || null,
        qr_code_base64: qrCodeBase64 || null,
        ticket_url: ticketUrl || null,
        boleto_url: boletoUrl || null,
        boleto_barcode: boletoBarcode || null,
        external_reference: `${organizationId}:${order.id}`,
        payer_name: rawName,
        payer_email: payerEmail,
        payer_document: cleanDoc,
        expires_at: finalExpiresAt,
        raw_response: mpData,
      }),
    })

    const insertedRows = insertTxRes.ok ? await insertTxRes.json().catch(() => []) : []
    const createdTxId = insertedRows?.[0]?.id || idempotencyKey

    // Atualiza método de pagamento do pedido caso o cliente tenha trocado ao gerar nova cobrança
    await fetch(
      `${supabaseUrl}/rest/v1/marketplace_orders?id=eq.${encodeURIComponent(order.id)}&organization_id=eq.${encodeURIComponent(organizationId)}`,
      {
        method: 'PATCH',
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          payment_method: method,
          payment_status: 'pending',
          updated_at: new Date().toISOString(),
        }),
      }
    )

    // Registra na linha do tempo do pedido que a cobrança foi gerada
    await fetch(`${supabaseUrl}/rest/v1/marketplace_order_status_history`, {
      method: 'POST',
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        organization_id: organizationId,
        order_id: order.id,
        previous_order_status: order.order_status,
        new_order_status: order.order_status,
        previous_payment_status: order.payment_status,
        new_payment_status: 'pending',
        title: method === 'boleto' ? 'Boleto bancário gerado' : 'Cobrança Pix gerada',
        description: `Transação #${mpData.id} criada no Mercado Pago no valor de R$ ${officialAmount.toFixed(2)}.`,
        actor_type: 'customer',
        actor_name: rawName,
      }),
    })

    return res.status(200).json({
      success: true,
      transactionId: createdTxId,
      mpPaymentId: mpData.id,
      paymentMethod: method,
      amount: officialAmount,
      status: mpData.status || 'pending',
      statusDetail: mpData.status_detail || '',
      qrCode,
      qrCodeBase64,
      ticketUrl,
      boletoUrl,
      boletoBarcode,
      expiresAt: finalExpiresAt,
    })
  } catch (err: any) {
    console.error('Erro em marketplace-create-payment:', err)
    return res.status(500).json({
      error: err.message || 'Erro interno ao gerar cobrança no Mercado Pago.',
    })
  }
}
