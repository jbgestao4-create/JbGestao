/**
 * Configuração jurídica centralizada da plataforma ControleSoft.
 *
 * Permite operação imediata em fase pré-CNPJ (Pessoa Física / Beta) e
 * transição instantânea para Pessoa Jurídica (CNPJ) apenas alterando
 * variáveis de ambiente VITE_LEGAL_* e VITE_DPO_*, sem reescrever textos.
 */

export type LegalEntityType = 'PF' | 'PJ'

export interface LegalDocumentsVersion {
  readonly terms: string
  readonly privacy: string
  readonly cookies: string
  readonly dpa: string
}

export interface LegalConfig {
  readonly platformName: 'ControleSoft'
  readonly entityType: LegalEntityType
  readonly isLegalEntityPJ: boolean
  readonly legalName: string
  readonly taxId: string
  readonly taxIdLabel: 'CPF' | 'CNPJ'
  readonly address: string
  readonly jurisdictionCity: string
  readonly dpoName: string
  readonly dpoEmail: string
  readonly supportEmail: string
  readonly documentsVersion: LegalDocumentsVersion
  readonly effectiveDateIso: string
  readonly effectiveDate: string
}

function readEnvString(value: string | undefined, fallback: string): string {
  const trimmed = (value ?? '').trim()
  return trimmed.length > 0 ? trimmed : fallback
}

function resolveEntityType(raw: string | undefined): LegalEntityType {
  const normalized = (raw ?? '').trim().toUpperCase()
  return normalized === 'PJ' ? 'PJ' : 'PF'
}

const EFFECTIVE_DATE_ISO = '2026-12-07'

function formatEffectiveDatePtBr(isoDate: string): string {
  try {
    const [year, month, day] = isoDate.split('-').map(Number)
    if (!year || !month || !day) return '07/12/2026'
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      timeZone: 'America/Sao_Paulo',
    }).format(new Date(Date.UTC(year, month - 1, day, 12, 0, 0)))
  } catch {
    return '07/12/2026'
  }
}

const entityType = resolveEntityType(import.meta.env.VITE_LEGAL_ENTITY_TYPE)
const isPJ = entityType === 'PJ'

export const legalConfig: LegalConfig = {
  platformName: 'ControleSoft',
  entityType,
  isLegalEntityPJ: isPJ,
  legalName: readEnvString(
    import.meta.env.VITE_LEGAL_NAME,
    isPJ
      ? 'ControleSoft Tecnologia Ltda. (em atualização cadastral)'
      : 'Fundador e Operador Responsável pelo ControleSoft (Fase Pré-CNPJ)',
  ),
  taxId: readEnvString(
    import.meta.env.VITE_LEGAL_TAX_ID,
    isPJ ? 'CNPJ em atualização cadastral' : 'CPF protegido — disponível mediante solicitação formal ao DPO',
  ),
  taxIdLabel: isPJ ? 'CNPJ' : 'CPF',
  address: readEnvString(
    import.meta.env.VITE_LEGAL_ADDRESS,
    'Endereço para notificações eletrônicas via canal oficial do Encarregado (DPO)',
  ),
  jurisdictionCity: readEnvString(import.meta.env.VITE_LEGAL_FORUM_CITY, 'Belo Horizonte/MG'),
  dpoName: readEnvString(
    import.meta.env.VITE_DPO_NAME,
    'Encarregado pelo Tratamento de Dados Pessoais (DPO) — ControleSoft',
  ),
  dpoEmail: readEnvString(import.meta.env.VITE_DPO_EMAIL, 'privacidade@controlesoft.com.br'),
  supportEmail: readEnvString(import.meta.env.VITE_SUPPORT_EMAIL, 'suporte@controlesoft.com.br'),
  documentsVersion: {
    terms: '1.0.0',
    privacy: '1.0.0',
    cookies: '1.0.0',
    dpa: '1.0.0',
  },
  effectiveDateIso: EFFECTIVE_DATE_ISO,
  effectiveDate: formatEffectiveDatePtBr(EFFECTIVE_DATE_ISO),
} as const
