// Webhook Oficial do Mercado Pago para Confirmação Automática de Pagamentos PIX
// URL de Produção Vercel: https://directgest.vercel.app/api/mercadopago/webhook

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
  // CORS & Métodos permitidos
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

    // Extrai o ID do pagamento enviado pelo Mercado Pago (body ou query string)
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {})
    const query = req.query || {}

    const action = body.action || query.topic || query.type || 'payment.updated'
    const mpPaymentId = 
      body.data?.id || 
      query['data.id'] || 
      query.id || 
      (body.type === 'payment' ? body.id : null)

    if (!mpPaymentId) {
      return res.status(200).json({ received: true, message: 'Nenhum ID de pagamento recebido na notificação.' })
    }

    const numericPaymentId = Number(mpPaymentId)
    if (!Number.isFinite(numericPaymentId)) {
      return res.status(400).json({ received: false, error: 'ID de pagamento inválido na notificação.' })
    }

    // 1. Obtém o Access Token e Webhook Secret do Mercado Pago (via ambiente ou tabela mercadopago_settings)
    let accessToken = process.env.MERCADO_PAGO_ACCESS_TOKEN || ''
    let webhookSecret = process.env.MERCADO_PAGO_WEBHOOK_SECRET || ''

    if ((!accessToken || !webhookSecret) && supabaseUrl && serviceRoleKey) {
      try {
        const settingsRes = await fetch(`${supabaseUrl}/rest/v1/mercadopago_settings?select=access_token,webhook_secret&limit=1`, {
          headers: {
            apikey: serviceRoleKey,
            Authorization: `Bearer ${serviceRoleKey}`,
          },
        })
        if (settingsRes.ok) {
          const rows = await settingsRes.json()
          if (rows?.[0]?.access_token && !accessToken) {
            accessToken = rows[0].access_token
          }
          if (rows?.[0]?.webhook_secret && !webhookSecret) {
            webhookSecret = rows[0].webhook_secret
          }
        }
      } catch (err) {
        console.error('Erro ao buscar token no Supabase:', err)
      }
    }

    // Valida assinatura x-signature quando webhookSecret estiver configurado
    const signatureValid = verifyMercadoPagoSignature({
      xSignature: req.headers?.['x-signature'] as string | undefined,
      xRequestId: req.headers?.['x-request-id'] as string | undefined,
      dataId: String(mpPaymentId),
      webhookSecret,
    })

    if (!signatureValid) {
      return res.status(401).json({ error: 'Assinatura de webhook inválida.' })
    }

    if (!accessToken) {
      console.warn('Access Token do Mercado Pago não configurado para validar transação:', mpPaymentId)
      return res.status(503).json({ received: false, warning: 'Token do Mercado Pago não configurado no servidor.' })
    }

    // 2. Consulta a API oficial do Mercado Pago para verificar autenticidade e status real
    const mpRes = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(String(mpPaymentId))}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken.trim()}`,
        'Content-Type': 'application/json',
      },
    })

    if (!mpRes.ok) {
      console.error(`Falha ao consultar Mercado Pago para pagamento ${mpPaymentId}: HTTP ${mpRes.status}`)
      return res.status(502).json({ received: false, error: 'Falha ao consultar transação no Mercado Pago.' })
    }

    const mpPayment = await mpRes.json()
    const paymentStatus = mpPayment.status // 'approved', 'pending', 'rejected', 'cancelled'

    // 3. Registra log do webhook no banco de dados para auditoria
    if (supabaseUrl && serviceRoleKey) {
      try {
        await fetch(`${supabaseUrl}/rest/v1/mercadopago_webhook_logs`, {
          method: 'POST',
          headers: {
            apikey: serviceRoleKey,
            Authorization: `Bearer ${serviceRoleKey}`,
            'Content-Type': 'application/json',
            Prefer: 'return=minimal',
          },
          body: JSON.stringify({
            mp_payment_id: numericPaymentId,
            event_type: mpPayment.payment_type_id || 'pix',
            action: action,
            payload: mpPayment,
            processed: paymentStatus === 'approved',
            result_message: `Status Mercado Pago: ${paymentStatus} (${mpPayment.status_detail || ''})`,
          }),
        })
      } catch (logErr) {
        console.error('Erro ao gravar log de webhook:', logErr)
      }

      // 4. Se o status for APROVADO, executa a RPC de liberação automática e instantânea da licença
      if (paymentStatus === 'approved') {
        const approvalRes = await fetch(`${supabaseUrl}/rest/v1/rpc/process_mercadopago_payment_approval`, {
          method: 'POST',
          headers: {
            apikey: serviceRoleKey,
            Authorization: `Bearer ${serviceRoleKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            p_mp_payment_id: numericPaymentId,
            p_raw_data: mpPayment,
            p_status_detail: mpPayment.status_detail || 'accredited',
          }),
        })

        if (!approvalRes.ok) {
          const approvalErr = await approvalRes.text()
          console.error('Erro na RPC de aprovação de pagamento:', approvalErr)
          return res.status(500).json({
            success: false,
            mp_payment_id: numericPaymentId,
            status: paymentStatus,
            liberado: false,
            error: 'Falha ao processar liberação da licença no banco de dados.',
          })
        } else {
          console.log(`[Direct Gest] Pagamento PIX #${mpPaymentId} aprovado e sistema liberado com sucesso.`)
        }
      }
    }

    return res.status(200).json({
      success: true,
      server: 'https://directgest.vercel.app',
      mp_payment_id: numericPaymentId,
      status: paymentStatus,
      liberado: paymentStatus === 'approved',
    })
  } catch (err: any) {
    console.error('Erro geral no webhook:', err)
    return res.status(500).json({ received: false, error: err.message })
  }
}
