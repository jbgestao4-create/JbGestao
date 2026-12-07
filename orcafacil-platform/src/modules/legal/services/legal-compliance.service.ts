import { supabase } from '@app/config/supabase'
import { legalConfig } from '@shared/config/legal'

export type LegalDocumentSlug = 'terms-of-use' | 'privacy-policy' | 'cookie-policy' | 'dpa'
export type AcceptanceMethod = 'signup_checkbox' | 'modal_update' | 'dpa_organization_creation'

export interface LegalDocumentRecord {
  id: string
  slug: LegalDocumentSlug
  version: string
  title: string
  content_hash: string
  effective_at: string
  is_active: boolean
}

export interface UserLegalAcceptanceRecord {
  id: string
  user_id: string
  organization_id: string | null
  document_id: string
  document_slug: LegalDocumentSlug | string
  document_version: string
  accepted_at: string
  ip_address: string | null
  user_agent: string
  acceptance_method: AcceptanceMethod | string
}

export interface PendingLegalUpdate {
  slug: LegalDocumentSlug
  title: string
  requiredVersion: string
  route: string
}

const SLUG_TO_CONFIG_VERSION: Record<'terms-of-use' | 'privacy-policy' | 'dpa', {
  version: string
  title: string
  route: string
}> = {
  'terms-of-use': {
    version: legalConfig.documentsVersion.terms,
    title: 'Termos de Uso e Licença SaaS',
    route: '/legal/termos-de-uso',
  },
  'privacy-policy': {
    version: legalConfig.documentsVersion.privacy,
    title: 'Política de Privacidade (LGPD)',
    route: '/legal/privacidade',
  },
  dpa: {
    version: legalConfig.documentsVersion.dpa,
    title: 'Acordo de Processamento de Dados (DPA)',
    route: '/legal/dpa',
  },
}

function compareSemver(a: string, b: string): number {
  const pa = a.split('.').map((n) => Number.parseInt(n, 10) || 0)
  const pb = b.split('.').map((n) => Number.parseInt(n, 10) || 0)
  const len = Math.max(pa.length, pb.length)
  for (let i = 0; i < len; i++) {
    const va = pa[i] ?? 0
    const vb = pb[i] ?? 0
    if (va > vb) return 1
    if (va < vb) return -1
  }
  return 0
}

function getSafeUserAgent(): string {
  if (typeof navigator === 'undefined') return ''
  return navigator.userAgent || ''
}

export const legalComplianceService = {
  async recordSecurityEvent(
    eventType: string,
    organizationId?: string | null,
    metadata: Record<string, unknown> = {},
  ): Promise<void> {
    try {
      await supabase.rpc('record_security_audit_event', {
        p_event_type: eventType,
        p_organization_id: organizationId ?? null,
        p_metadata: metadata,
        p_user_agent: getSafeUserAgent(),
      })
    } catch {
      // Não interrompe o fluxo principal caso o log de auditoria falhe momentaneamente
    }
  },

  async getUserAcceptances(userId: string): Promise<UserLegalAcceptanceRecord[]> {
    const { data, error } = await supabase
      .from('user_legal_acceptances')
      .select('*')
      .eq('user_id', userId)
      .order('accepted_at', { ascending: false })

    if (error || !data) {
      return []
    }
    return data as UserLegalAcceptanceRecord[]
  },

  async checkPendingLegalUpdates(userId: string): Promise<PendingLegalUpdate[]> {
    const acceptances = await this.getUserAcceptances(userId)
    const pending: PendingLegalUpdate[] = []

    const requiredSlugs: Array<'terms-of-use' | 'privacy-policy' | 'dpa'> = [
      'terms-of-use',
      'privacy-policy',
      'dpa',
    ]

    for (const slug of requiredSlugs) {
      const target = SLUG_TO_CONFIG_VERSION[slug]
      const acceptedForSlug = acceptances.filter((a) => a.document_slug === slug)
      const hasAcceptedCurrentOrNewer = acceptedForSlug.some(
        (a) => compareSemver(a.document_version, target.version) >= 0,
      )

      if (!hasAcceptedCurrentOrNewer) {
        pending.push({
          slug,
          title: target.title,
          requiredVersion: target.version,
          route: target.route,
        })
      }
    }

    return pending
  },

  async recordLegalAcceptances(params: {
    userId: string
    organizationId?: string | null
    slugs?: LegalDocumentSlug[]
    acceptanceMethod: AcceptanceMethod
  }): Promise<{ success: boolean; error?: string }> {
    const slugs = params.slugs ?? ['terms-of-use', 'privacy-policy', 'dpa']
    const userAgent = getSafeUserAgent()

    try {
      const { data: docs, error: docsError } = await supabase
        .from('legal_documents')
        .select('id, slug, version')
        .in('slug', slugs)
        .eq('is_active', true)

      if (docsError || !docs || docs.length === 0) {
        return { success: false, error: 'Documentos legais ativos não encontrados no banco.' }
      }

      const rows = (docs as Array<{ id: string; slug: string; version: string }>).map((doc) => ({
        user_id: params.userId,
        organization_id: params.organizationId ?? null,
        document_id: doc.id,
        document_slug: doc.slug,
        document_version: doc.version,
        user_agent: userAgent,
        acceptance_method: params.acceptanceMethod,
      }))

      const { error: insertError } = await supabase.from('user_legal_acceptances').insert(rows)
      if (insertError) {
        return { success: false, error: insertError.message }
      }

      await this.recordSecurityEvent('legal_documents_accepted', params.organizationId ?? null, {
        acceptance_method: params.acceptanceMethod,
        documents: rows.map((r) => `${r.document_slug}@${r.document_version}`),
      })

      return { success: true }
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Erro ao registrar aceite legal.',
      }
    }
  },
}
