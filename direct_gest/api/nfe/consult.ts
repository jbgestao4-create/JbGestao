// Backend endpoint para consulta segura de NF-e por chave de acesso (44 dígitos).
// Executa validação, verificação de permissão multi-tenant, checagem de duplicidade
// e comunicação com o provedor fiscal configurado sem expor credenciais ao frontend.

type FiscalProviderId = 'focus_nfe' | 'nfe_io' | 'fiscal_api' | 'consulta_danfe'

interface FiscalConsultMetadata {
  accessKey: string
  invoiceNumber?: string
  series?: string
  issuedAt?: string
  totalAmount?: number
  status?: string
  protocol?: string
  supplierName?: string
  supplierDocument?: string
}

type ProviderConsultResult =
  | {
      outcome: 'found_xml'
      xmlContent: string
      metadata: FiscalConsultMetadata
    }
  | {
      outcome: 'xml_unavailable'
      metadata: FiscalConsultMetadata
      reason: string
      pdfBase64?: string
    }
  | {
      outcome: 'not_found'
    }
  | {
      outcome: 'unauthorized'
      reason: string
    }
  | {
      outcome: 'error'
      reason: string
    }

function computeNfeCheckDigit(key43: string): number {
  let weight = 2
  let sum = 0
  for (let i = key43.length - 1; i >= 0; i--) {
    sum += Number(key43[i]) * weight
    weight = weight === 9 ? 2 : weight + 1
  }
  const remainder = sum % 11
  return remainder < 2 ? 0 : 11 - remainder
}

function isValidAccessKey(key: string): boolean {
  if (!/^\d{44}$/.test(key)) return false
  if (/^(\d)\1{43}$/.test(key)) return false
  const model = key.slice(20, 22)
  if (model !== '55' && model !== '65') return false
  return computeNfeCheckDigit(key.slice(0, 43)) === Number(key[43])
}

async function consultFocusNfe(
  accessKey: string,
  token: string,
  customUrl?: string,
): Promise<ProviderConsultResult> {
  const baseUrl = (customUrl || 'https://api.focusnfe.com.br').replace(/\/+$/, '')
  const authHeader = `Basic ${Buffer.from(`${token}:`).toString('base64')}`

  const metaRes = await fetch(`${baseUrl}/v2/nfe_recebidas/${encodeURIComponent(accessKey)}`, {
    method: 'GET',
    headers: {
      Authorization: authHeader,
      Accept: 'application/json',
    },
  })

  if (metaRes.status === 404) {
    return { outcome: 'not_found' }
  }
  if (metaRes.status === 401 || metaRes.status === 403) {
    return {
      outcome: 'unauthorized',
      reason: 'Credenciais ou certificado digital não autorizados no provedor Focus NFe.',
    }
  }
  if (!metaRes.ok) {
    console.error('Focus NFe metadata error:', metaRes.status)
    return { outcome: 'error', reason: 'Falha na comunicação com o provedor Focus NFe.' }
  }

  const metaJson = (await metaRes.json().catch(() => ({}))) as Record<string, any>
  const metadata: FiscalConsultMetadata = {
    accessKey,
    invoiceNumber: metaJson.numero ? String(metaJson.numero) : String(Number(accessKey.slice(25, 34))),
    series: metaJson.serie ? String(metaJson.serie) : String(Number(accessKey.slice(22, 25))),
    issuedAt: metaJson.data_emissao ? String(metaJson.data_emissao).slice(0, 10) : undefined,
    totalAmount: typeof metaJson.valor_total === 'number' ? metaJson.valor_total : Number(metaJson.valor_total || 0),
    status: metaJson.situacao ? String(metaJson.situacao) : undefined,
    protocol: metaJson.protocolo ? String(metaJson.protocolo) : undefined,
    supplierName: metaJson.nome_emitente ? String(metaJson.nome_emitente) : undefined,
    supplierDocument: metaJson.documento_emitente ? String(metaJson.documento_emitente) : accessKey.slice(6, 20),
  }

  const xmlRes = await fetch(`${baseUrl}/v2/nfe_recebidas/${encodeURIComponent(accessKey)}.xml`, {
    method: 'GET',
    headers: {
      Authorization: authHeader,
      Accept: 'application/xml, text/xml',
    },
  })

  if (xmlRes.ok) {
    const xmlContent = await xmlRes.text()
    if (xmlContent && (xmlContent.includes('<nfeProc') || xmlContent.includes('<NFe'))) {
      return { outcome: 'found_xml', xmlContent, metadata }
    }
  }

  return {
    outcome: 'xml_unavailable',
    metadata,
    reason:
      'O XML completo ainda não foi liberado pela SEFAZ (pode exigir ciência/manifestação do destinatário ou certificado A1).',
  }
}

async function consultNfeIo(
  accessKey: string,
  token: string,
  customUrl?: string,
): Promise<ProviderConsultResult> {
  const baseUrl = (customUrl || 'https://api.nfe.io/v2').replace(/\/+$/, '')

  const metaRes = await fetch(`${baseUrl}/productinvoices/${encodeURIComponent(accessKey)}`, {
    method: 'GET',
    headers: {
      Authorization: token,
      Accept: 'application/json',
    },
  })

  if (metaRes.status === 404) return { outcome: 'not_found' }
  if (metaRes.status === 401 || metaRes.status === 403) {
    return { outcome: 'unauthorized', reason: 'Acesso não autorizado na API NFe.io.' }
  }
  if (!metaRes.ok) {
    console.error('NFe.io metadata error:', metaRes.status)
    return { outcome: 'error', reason: 'Falha na comunicação com o provedor NFe.io.' }
  }

  const metaJson = (await metaRes.json().catch(() => ({}))) as Record<string, any>
  const metadata: FiscalConsultMetadata = {
    accessKey,
    invoiceNumber: metaJson.number ? String(metaJson.number) : String(Number(accessKey.slice(25, 34))),
    series: metaJson.serie ? String(metaJson.serie) : String(Number(accessKey.slice(22, 25))),
    issuedAt: metaJson.issuedOn ? String(metaJson.issuedOn).slice(0, 10) : undefined,
    totalAmount: Number(metaJson.totalAmount || 0),
    status: metaJson.status ? String(metaJson.status) : undefined,
    supplierName: metaJson.issuer?.name ? String(metaJson.issuer.name) : undefined,
    supplierDocument: metaJson.issuer?.federalTaxNumber
      ? String(metaJson.issuer.federalTaxNumber)
      : accessKey.slice(6, 20),
  }

  const xmlRes = await fetch(`${baseUrl}/productinvoices/${encodeURIComponent(accessKey)}/xml`, {
    method: 'GET',
    headers: {
      Authorization: token,
      Accept: 'application/xml, text/xml',
    },
  })

  if (xmlRes.ok) {
    const xmlContent = await xmlRes.text()
    if (xmlContent && (xmlContent.includes('<nfeProc') || xmlContent.includes('<NFe'))) {
      return { outcome: 'found_xml', xmlContent, metadata }
    }
  }

  return {
    outcome: 'xml_unavailable',
    metadata,
    reason: 'XML completo indisponível para esta NF-e no provedor NFe.io.',
  }
}

async function consultFiscalApi(
  accessKey: string,
  token: string,
  customUrl?: string,
): Promise<ProviderConsultResult> {
  if (!customUrl) {
    return { outcome: 'error', reason: 'FISCAL_API_URL não configurada para o provedor fiscal_api.' }
  }
  const baseUrl = customUrl.replace(/\/+$/, '')

  const metaRes = await fetch(`${baseUrl}/nfe/${encodeURIComponent(accessKey)}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  })

  if (metaRes.status === 404) return { outcome: 'not_found' }
  if (metaRes.status === 401 || metaRes.status === 403) {
    return { outcome: 'unauthorized', reason: 'Acesso não autorizado na FiscalAPI.' }
  }
  if (!metaRes.ok) {
    console.error('FiscalAPI metadata error:', metaRes.status)
    return { outcome: 'error', reason: 'Falha na comunicação com o provedor FiscalAPI.' }
  }

  const metaJson = (await metaRes.json().catch(() => ({}))) as Record<string, any>
  const metadata: FiscalConsultMetadata = {
    accessKey,
    invoiceNumber: metaJson.numero ? String(metaJson.numero) : String(Number(accessKey.slice(25, 34))),
    series: metaJson.serie ? String(metaJson.serie) : String(Number(accessKey.slice(22, 25))),
    issuedAt: metaJson.dataEmissao ? String(metaJson.dataEmissao).slice(0, 10) : undefined,
    totalAmount: Number(metaJson.valorTotal || 0),
    status: metaJson.status ? String(metaJson.status) : undefined,
    supplierName: metaJson.emitente?.nome ? String(metaJson.emitente.nome) : undefined,
    supplierDocument: metaJson.emitente?.cnpj ? String(metaJson.emitente.cnpj) : accessKey.slice(6, 20),
  }

  const xmlRes = await fetch(`${baseUrl}/nfe/${encodeURIComponent(accessKey)}/xml`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/xml, text/xml',
    },
  })

  if (xmlRes.ok) {
    const xmlContent = await xmlRes.text()
    if (xmlContent && (xmlContent.includes('<nfeProc') || xmlContent.includes('<NFe'))) {
      return { outcome: 'found_xml', xmlContent, metadata }
    }
  }

  return {
    outcome: 'xml_unavailable',
    metadata,
    reason: 'XML completo indisponível na FiscalAPI.',
  }
}

async function consultConsultaDanfe(
  accessKey: string,
  token?: string,
  customUrl?: string,
): Promise<ProviderConsultResult> {
  const endpointUrl = (customUrl || 'https://consultadanfe.com/api/v1/consulta').replace(/\/+$/, '')
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  }
  if (token && token.trim()) {
    headers['X-Api-Key'] = token.trim()
  }

  const res = await fetch(endpointUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      chave: accessKey,
      format: 'json',
    }),
  })

  if (res.status === 404) {
    return { outcome: 'not_found' }
  }
  if (res.status === 401 || res.status === 403) {
    return {
      outcome: 'unauthorized',
      reason: 'Acesso não autorizado na API gratuita Consulta DANFE.',
    }
  }

  const json = (await res.json().catch(() => ({}))) as Record<string, any>
  if (!res.ok) {
    const errMsg = String(json?.message || json?.error || '').trim()
    if (res.status === 400 || errMsg.toLowerCase().includes('não encontrada') || errMsg.toLowerCase().includes('nao encontrada')) {
      return { outcome: 'not_found' }
    }
    console.error('Consulta DANFE error:', res.status, errMsg)
    return {
      outcome: 'error',
      reason: errMsg || 'Falha na comunicação com a API gratuita Consulta DANFE.',
    }
  }

  const pdfBase64 = typeof json.pdf_base64 === 'string' ? json.pdf_base64 : undefined
  const yy = accessKey.slice(2, 4)
  const mm = accessKey.slice(4, 6)

  const metadata: FiscalConsultMetadata = {
    accessKey,
    invoiceNumber: String(Number(accessKey.slice(25, 34))),
    series: String(Number(accessKey.slice(22, 25))),
    issuedAt: yy && mm ? `20${yy}-${mm}-01` : undefined,
    supplierDocument: accessKey.slice(6, 20),
    status: json.status ? String(json.status) : 'consulted',
  }

  return {
    outcome: 'xml_unavailable',
    metadata,
    pdfBase64,
    reason: pdfBase64
      ? 'A API gratuita Consulta DANFE localizou a nota e gerou o PDF do DANFE, porém não fornece o XML completo (exigência da SEFAZ para certificado digital A1). Baixe o PDF ou importe o XML manualmente.'
      : 'A API gratuita Consulta DANFE localizou a nota, mas o XML completo não está disponível sem certificado digital A1. Importe o XML manualmente.',
  }
}

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Credentials', 'true')
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS')
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version, Authorization',
  )

  if (req.method === 'OPTIONS') {
    return res.status(200).end()
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ code: 'METHOD_NOT_ALLOWED', message: 'Método não permitido.' })
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {})
    const accessKey = String(body.accessKey || '').replace(/\D/g, '')
    const organizationId = String(body.organizationId || '').trim()

    if (!organizationId) {
      return res.status(400).json({ code: 'BAD_REQUEST', message: 'Organização não informada.' })
    }

    if (!isValidAccessKey(accessKey)) {
      return res.status(400).json({
        code: 'INVALID_ACCESS_KEY',
        message: 'Chave de acesso inválida. Verifique o código de barras da nota fiscal e tente novamente.',
      })
    }

    // Autenticação do usuário via Supabase JWT
    const authHeader = req.headers.authorization || ''
    const userJwt = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''
    const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || ''
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || ''
    const anonKey = process.env.VITE_SUPABASE_ANON_KEY || ''

    if (!supabaseUrl || !userJwt) {
      return res.status(401).json({
        code: 'UNAUTHORIZED',
        message: 'Sessão inválida ou expirada. Faça login novamente.',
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
        code: 'UNAUTHORIZED',
        message: 'Não foi possível validar o usuário autenticado.',
      })
    }

    const userData = (await userRes.json()) as { id?: string }
    const userId = userData?.id
    if (!userId) {
      return res.status(401).json({ code: 'UNAUTHORIZED', message: 'Usuário não autenticado.' })
    }

    // Verifica vínculo com a empresa e checa se a NF-e já foi importada no tenant
    const dbKey = serviceRoleKey || anonKey
    const dbAuth = serviceRoleKey ? `Bearer ${serviceRoleKey}` : `Bearer ${userJwt}`

    const memberRes = await fetch(
      `${supabaseUrl}/rest/v1/organization_members?organization_id=eq.${encodeURIComponent(organizationId)}&user_id=eq.${encodeURIComponent(userId)}&select=organization_id,user_id&limit=1`,
      {
        headers: {
          apikey: dbKey,
          Authorization: dbAuth,
        },
      },
    )

    if (!memberRes.ok) {
      const errBody = await memberRes.text().catch(() => '')
      console.error('Erro ao validar vínculo em organization_members:', memberRes.status, errBody)
      return res.status(403).json({
        code: 'FORBIDDEN',
        message: 'Não foi possível validar suas permissões nesta empresa.',
      })
    }

    const memberRows = (await memberRes.json()) as Array<{ organization_id: string; user_id: string }>
    if (!memberRows || memberRows.length === 0) {
      return res.status(403).json({
        code: 'FORBIDDEN',
        message: 'Usuário sem acesso a esta empresa.',
      })
    }

    const dupRes = await fetch(
      `${supabaseUrl}/rest/v1/nfe_invoice_imports?organization_id=eq.${encodeURIComponent(organizationId)}&access_key=eq.${encodeURIComponent(accessKey)}&status=eq.imported&select=id,invoice_number,imported_at&limit=1`,
      {
        headers: {
          apikey: dbKey,
          Authorization: dbAuth,
        },
      },
    )

    if (dupRes.ok) {
      const dupRows = (await dupRes.json()) as Array<{ id: string }>
      if (dupRows && dupRows.length > 0) {
        return res.status(409).json({
          code: 'ALREADY_IMPORTED',
          message: 'Essa nota fiscal já foi utilizada em uma entrada de estoque.',
        })
      }
    }

    // Consulta configuração global do provedor fiscal (banco via /admin/system-settings ou variáveis de ambiente)
    let provider = ((process.env.FISCAL_PROVIDER || 'focus_nfe').trim().toLowerCase() ||
      'focus_nfe') as FiscalProviderId
    let fiscalToken = (process.env.FISCAL_API_TOKEN || '').trim()
    let fiscalUrl = (process.env.FISCAL_API_URL || '').trim() || undefined

    try {
      const fiscalCfgRes = await fetch(`${supabaseUrl}/rest/v1/rpc/server_get_fiscal_api_settings`, {
        method: 'POST',
        headers: {
          apikey: dbKey,
          Authorization: dbAuth,
          'Content-Type': 'application/json',
        },
        body: '{}',
      })
      if (fiscalCfgRes.ok) {
        const cfg = (await fiscalCfgRes.json()) as {
          provider?: string
          api_token?: string
          api_url?: string
          is_active?: boolean
        } | null
        if (cfg && cfg.is_active !== false) {
          const dbProvider = (cfg.provider || 'focus_nfe').trim().toLowerCase()
          const hasToken = Boolean(cfg.api_token && cfg.api_token.trim())
          if (dbProvider === 'consulta_danfe') {
            provider = 'consulta_danfe'
            fiscalToken = (cfg.api_token || '').trim()
            fiscalUrl = cfg.api_url?.trim() || undefined
          } else if (hasToken) {
            if (dbProvider === 'focus_nfe' || dbProvider === 'nfe_io' || dbProvider === 'fiscal_api') {
              provider = dbProvider
            }
            fiscalToken = cfg.api_token!.trim()
            fiscalUrl = cfg.api_url?.trim() || undefined
          }
        }
      }
    } catch (cfgErr) {
      console.warn('Falha ao consultar server_get_fiscal_api_settings, usando variáveis de ambiente:', cfgErr)
    }

    if (provider !== 'consulta_danfe' && !fiscalToken) {
      return res.status(503).json({
        code: 'PROVIDER_NOT_CONFIGURED',
        provider,
        message:
          'Integração fiscal ainda não configurada no servidor (FISCAL_API_TOKEN ausente). Você pode importar o XML manualmente.',
      })
    }

    let result: ProviderConsultResult
    if (provider === 'consulta_danfe') {
      result = await consultConsultaDanfe(accessKey, fiscalToken, fiscalUrl)
    } else if (provider === 'nfe_io') {
      result = await consultNfeIo(accessKey, fiscalToken, fiscalUrl)
    } else if (provider === 'fiscal_api') {
      result = await consultFiscalApi(accessKey, fiscalToken, fiscalUrl)
    } else {
      result = await consultFocusNfe(accessKey, fiscalToken, fiscalUrl)
    }

    if (result.outcome === 'found_xml') {
      return res.status(200).json({
        status: 'found_xml',
        provider,
        xmlContent: result.xmlContent,
        metadata: result.metadata,
      })
    }

    if (result.outcome === 'xml_unavailable') {
      return res.status(200).json({
        status: 'xml_unavailable',
        provider,
        metadata: result.metadata,
        pdfBase64: result.pdfBase64,
        message: result.reason,
        reason: result.reason,
      })
    }

    if (result.outcome === 'not_found') {
      return res.status(404).json({
        code: 'NOT_FOUND',
        provider,
        message: 'Não encontramos uma nota fiscal para essa chave de acesso.',
      })
    }

    if (result.outcome === 'unauthorized') {
      return res.status(403).json({
        code: 'AUTHORIZATION_ERROR',
        provider,
        message:
          'Não foi possível acessar o documento fiscal. Verifique as permissões e autorizações necessárias para consultar essa NF-e.',
      })
    }

    return res.status(502).json({
      code: 'PROVIDER_ERROR',
      provider,
      message: 'Não foi possível consultar a nota fiscal neste momento. Tente novamente mais tarde.',
    })
  } catch (error) {
    console.error('Erro interno em /api/nfe/consult:', error)
    return res.status(500).json({
      code: 'INTERNAL_ERROR',
      message: 'Não foi possível consultar a nota fiscal neste momento. Tente novamente mais tarde.',
    })
  }
}
