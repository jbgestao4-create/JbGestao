// Webhook Oficial do Mercado Pago para o Marketplace (Multi-tenant por Empresa)
// URL: https://directgest.vercel.app/api/mercadopago/marketplace-webhook
//
// Responsabilidades:
// 1. Identificar a transação e a empresa responsável
// 2. Validar a assinatura x-signature do Mercado Pago quando webhook_secret estiver configurado
// 3. Consultar a situação real do pagamento diretamente na API oficial do Mercado Pago (nunca confiar apenas no payload)
// 4. Validar que a transação pertence à empresa do pedido (isolamento multi-tenant)
// 5. Executar a RPC transacional idempotente process_marketplace_payment_webhook (atualiza pagamento, pedido e baixa estoque)
// 6. Registrar log completo em marketplace_webhook_logs

import crypto from 'crypto'

function verifyMercadoPagoSignature(params: {
  xSignature?: string
  xRequestId?: string
  dataId: string
  webhookSecret: string
}): boolean {
  const { xSignature, xRequestId, dataId, webhookSecret } = params
  if (!webhookSecret || !webhookSecret.trim()) return true
  if (!xSignature) return false

  try {
    const parts = xSignature.split(',')
    let ts = ''
    let v1 = ''
    for (const part of parts) {
      const [k, v] = part.split('=')
      if (k?.trim() === 'ts') ts = v?.trim() || ''
      if (k?.trim() === 'v1') v1 = v?.trim() || ''
    }
    if (!ts || !v1) return false

    const manifest = `id:${dataId};request-id:${xRequestId || ''};ts:${ts};`
    const hmac = crypto.createHmac('sha256', webhookSecret.trim()).update(manifest).digest('hex')
    const hmacBuf = Buffer.from(hmac, 'utf8')
    const v1Buf = Buffer.from(v1, 'utf8')
    return hmacBuf.length === v1Buf.length && crypto.timingSafeEqual(hmacBuf, v1Buf)
  } catch {
    return false
  }
}

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Credentials', 'true')
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,POST')
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version, Authorization, x-signature, x-request-id'
  )

  if (req.method === 'OPTIONS') {
    return res.status(200).end()
  }

  try {
    const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || ''
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || ''

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {})
    const query = req.query || {}

    const action = body.action || query.topic || query.type || 'payment.updated'
    const mpPaymentId =
      body.data?.id ||
      query['data.id'] ||
      query.id ||
      (body.type === 'payment' ? body.id : null)

    if (!mpPaymentId) {
      return res.status(200).json({
        received: true,
        message: 'Nenhum ID de pagamento presente na notificação.',
      })
    }

    if (!supabaseUrl || !serviceRoleKey) {
      return res.status(200).json({
        received: true,
        error: 'Variáveis do Supabase ausentes no servidor.',
      })
    }

    // 1. Localiza a transação no banco pelo mp_payment_id para identificar com precisão a empresa e o pedido
    const txRes = await fetch(
      `${supabaseUrl}/rest/v1/marketplace_payment_transactions?mp_payment_id=eq.${encodeURIComponent(String(mpPaymentId))}&select=*&limit=1`,
      {
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
        },
      }
    )

    const txRows = txRes.ok ? await txRes.json() : []
    const txRecord = txRows?.[0]

    const organizationId = txRecord?.organization_id || query.orgId || null
    const orderId = txRecord?.order_id || null

    if (!organizationId) {
      await fetch(`${supabaseUrl}/rest/v1/marketplace_webhook_logs`, {
        method: 'POST',
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          mp_payment_id: Number(mpPaymentId) || null,
          event_id: String(body.id || ''),
          event_type: String(body.type || 'payment'),
          action: String(action),
          signature_valid: false,
          processed: false,
          result_message: 'Transação não localizada no Marketplace para identificar a empresa responsável.',
          payload: body,
        }),
      })

      return res.status(200).json({
        received: true,
        message: 'Transação não pertence ao Marketplace ou empresa não identificada.',
      })
    }

    // 2. Busca as credenciais do Mercado Pago da empresa responsável
    const settingsRes = await fetch(
      `${supabaseUrl}/rest/v1/organization_mercadopago_settings?organization_id=eq.${encodeURIComponent(organizationId)}&select=*&limit=1`,
      {
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
        },
      }
    )

    const settingsRows = settingsRes.ok ? await settingsRes.json() : []
    const orgSettings = settingsRows?.[0]

    if (!orgSettings || !orgSettings.access_token) {
      return res.status(200).json({
        received: true,
        warning: 'Credenciais do Mercado Pago não encontradas para a empresa.',
      })
    }

    // 3. Valida assinatura de origem (x-signature) se a empresa tiver configurado webhook_secret
    const xSignature = req.headers?.['x-signature'] as string | undefined
    const xRequestId = req.headers?.['x-request-id'] as string | undefined
    const signatureValid = verifyMercadoPagoSignature({
      xSignature,
      xRequestId,
      dataId: String(mpPaymentId),
      webhookSecret: orgSettings.webhook_secret || '',
    })

    if (!signatureValid) {
      await fetch(`${supabaseUrl}/rest/v1/marketplace_webhook_logs`, {
        method: 'POST',
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          organization_id: organizationId,
          order_id: orderId,
          mp_payment_id: Number(mpPaymentId),
          event_id: String(body.id || ''),
          event_type: String(body.type || 'payment'),
          action: String(action),
          signature_valid: false,
          processed: false,
          result_message: 'Assinatura x-signature inválida para o webhook_secret da empresa.',
          payload: body,
        }),
      })

      return res.status(401).json({
        error: 'Assinatura de webhook inválida.',
      })
    }

    // 4. Consulta a situação real da transação na API oficial do Mercado Pago
    const mpRes = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(String(mpPaymentId))}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${(orgSettings.access_token as string).trim()}`,
        'Content-Type': 'application/json',
      },
    })

    if (!mpRes.ok) {
      await fetch(`${supabaseUrl}/rest/v1/marketplace_webhook_logs`, {
        method: 'POST',
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          organization_id: organizationId,
          order_id: orderId,
          mp_payment_id: Number(mpPaymentId),
          event_id: String(body.id || ''),
          event_type: 'payment',
          action: String(action),
          signature_valid: true,
          processed: false,
          result_message: `Falha ao validar transação na API oficial do Mercado Pago (HTTP ${mpRes.status}).`,
          payload: body,
        }),
      })

      return res.status(502).json({
        received: false,
        error: 'Não foi possível validar o pagamento na API do Mercado Pago.',
      })
    }

    const mpPayment = await mpRes.json()

    // 5. Confirma o isolamento multi-tenant via external_reference / metadata
    const externalRef = String(mpPayment.external_reference || '')
    const [refOrgId, refOrderId] = externalRef.includes(':') ? externalRef.split(':') : [null, null]
    const resolvedOrderId = orderId || mpPayment.metadata?.order_id || refOrderId

    if (refOrgId && refOrgId !== organizationId) {
      await fetch(`${supabaseUrl}/rest/v1/marketplace_webhook_logs`, {
        method: 'POST',
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          organization_id: organizationId,
          order_id: resolvedOrderId,
          mp_payment_id: Number(mpPaymentId),
          event_type: 'security_violation',
          action: String(action),
          signature_valid: false,
          processed: false,
          result_message: `Bloqueado: external_reference (${refOrgId}) diverge da empresa (${organizationId}).`,
          payload: mpPayment,
        }),
      })

      return res.status(403).json({
        error: 'Violação de isolamento entre empresas bloqueada.',
      })
    }

    if (!resolvedOrderId) {
      return res.status(200).json({
        received: true,
        message: 'Pedido vinculado não identificado na transação.',
      })
    }

    // 6. Executa a RPC transacional idempotente para atualizar pagamento, pedido e estoque
    const rpcRes = await fetch(`${supabaseUrl}/rest/v1/rpc/process_marketplace_payment_webhook`, {
      method: 'POST',
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        p_org_id: organizationId,
        p_order_id: resolvedOrderId,
        p_mp_payment_id: Number(mpPaymentId),
        p_mp_status: mpPayment.status,
        p_mp_status_detail: mpPayment.status_detail || null,
        p_raw_payment: mpPayment,
      }),
    })

    const rpcData = rpcRes.ok ? await rpcRes.json().catch(() => ({})) : { success: false }

    // 7. Registra log de auditoria do webhook
    await fetch(`${supabaseUrl}/rest/v1/marketplace_webhook_logs`, {
      method: 'POST',
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        organization_id: organizationId,
        order_id: resolvedOrderId,
        mp_payment_id: Number(mpPaymentId),
        event_id: String(body.id || ''),
        event_type: mpPayment.payment_type_id || mpPayment.payment_method_id || 'payment',
        action: String(action),
        signature_valid: true,
        processed: Boolean(rpcData?.success),
        idempotency_hash: `${mpPaymentId}:${mpPayment.status}:${mpPayment.status_detail || ''}`,
        result_message: rpcData?.idempotent
          ? `Idempotente: ${rpcData.message}`
          : `Processado com status ${mpPayment.status} (${mpPayment.status_detail || ''})`,
        payload: mpPayment,
      }),
    })

    if (!rpcRes.ok) {
      return res.status(500).json({
        success: false,
        mpPaymentId: Number(mpPaymentId),
        status: mpPayment.status,
        orderId: resolvedOrderId,
        processed: false,
        error: 'Falha ao processar atualização do pedido no banco de dados.',
      })
    }

    return res.status(200).json({
      success: true,
      mpPaymentId: Number(mpPaymentId),
      status: mpPayment.status,
      orderId: resolvedOrderId,
      processed: Boolean(rpcData?.success),
    })
  } catch (err: any) {
    console.error('Erro no webhook do Marketplace:', err)
    return res.status(500).json({
      received: false,
      error: err.message || 'Erro interno no processamento do webhook.',
    })
  }
}
