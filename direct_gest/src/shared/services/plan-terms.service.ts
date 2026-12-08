import { supabase } from '@app/config/supabase'
import { logger } from '@shared/lib/logger'
import type { ServiceResult } from '@shared/types/common'
import {
  SYSTEM_DEFAULT_ACCESS_PLANS,
  PLAN_ALIAS_TO_ID,
} from '@modules/companies/services/access-plan.service'

export interface PlanTermConfig {
  planId: string
  planName: string
  version: string
  title: string
  summary: string
  content: string
  updatedAt: string
  updatedBy?: string | null
}

const STORAGE_KEY = 'jb_system_plan_terms_v3'
const SETTING_KEY = 'plan_terms'

export const DEFAULT_PLAN_TERMS: Record<string, PlanTermConfig> = {
  // 1. Básico (sem PDV)
  '00000000-0000-4000-8000-000000000001': {
    planId: '00000000-0000-4000-8000-000000000001',
    planName: 'Básico',
    version: '3.0',
    title: 'Termos de Adesão e Licença de Software — Plano Básico',
    summary: 'Licenciamento mensal de gestão comercial sem PDV: Vendas Rápidas, Estoque, Clientes, Orçamentos, Serviços, O.S., Caixa, Fornecedores e Relatórios.',
    content: `CONTRATO DE LICENÇA DE USO DE SOFTWARE (SaaS) — PLANO BÁSICO

1. OBJETO DA CONTRATAÇÃO
1.1. O presente instrumento tem por objeto a concessão de licença de uso temporária, não exclusiva e intransferível do software de gestão empresarial no PLANO BÁSICO, compreendendo os recursos de gestão comercial: Vendas Rápidas e Consulta de Vendas, Controle de Estoque com Movimentações e Importação de XML de Fornecedor, Cadastro de Clientes, Orçamentos, Serviços, Ordens de Serviço (O.S.), Fluxo de Caixa Financeiro com Contas a Pagar, Cadastro de Fornecedores, Gestão de Membros da Organização e Relatórios Gerenciais.
1.2. O software é operado exclusivamente sob o modelo Software as a Service (SaaS), hospedado em infraestrutura de nuvem, incluindo rotinas de salvamento automático, segurança e suporte técnico.

2. ESCOPO E LIMITAÇÕES DO PLANO BÁSICO
2.1. O Assinante declara ter ciência de que o PLANO BÁSICO NÃO contempla Frente de Caixa (PDV de Balcão), Emissão Fiscal de Notas Fiscais Eletrônicas (NF-e modelo 55 e NFC-e modelo 65) nem o módulo de Marketplace / Loja Virtual.
2.2. A migração para planos superiores (Completo com PDV e Nota Fiscal, ou Premium com PDV, Nota Fiscal e Marketplace) poderá ser solicitada a qualquer tempo pelo Assinante, mediante ajuste proporcional da mensalidade.

3. VALORES, FORMAS DE PAGAMENTO E PERÍODO DE TESTE
3.1. Pela utilização do PLANO BÁSICO, o Assinante pagará a mensalidade recorrente de R$ 89,90 (oitenta e nove reais e noventa centavos).
3.2. Fica expressamente outorgado ao Assinante o benefício de 30 (trinta) dias de avaliação gratuita (Trial), contados a partir da data de criação da conta. Durante este período de 30 dias não haverá nenhuma cobrança ou emissão de boleto bancário.
3.3. A continuidade do acesso após o término do período de teste fica condicionada à quitação da primeira mensalidade regular, com vencimento programado todo dia 10 (dez) de cada mês, quitável via PIX ou Boleto Bancário.

4. SUSPENSÃO E RETIRADA AUTOMÁTICA DE ACESSO
4.1. O não pagamento da mensalidade no prazo de até 10 (dez) dias corridos após o vencimento implicará a suspensão temporária e preventiva de acesso ao sistema, ressalvado o direito de quitação com encargos moratórios legais (2% de multa e 1% de juros ao mês).
4.2. Regularizado o pagamento, a liberação do acesso é restabelecida automaticamente pelo sistema em até 24 horas úteis.

5. ISENÇÃO TRIBUTÁRIA E RESPONSABILIDADE CIVIL
5.1. A plataforma é uma ferramenta de gestão operacional e controle financeiro interno (obrigação de meio). A apuração de tributos devidos, escrituração contábil e conformidade legal perante o fisco são de inteira responsabilidade do Assinante e de sua assessoria contábil.

6. PROTEÇÃO DE DADOS (LGPD) E SEGURANÇA
6.1. Ambas as partes comprometem-se a cumprir os ditames da Lei Geral de Proteção de Dados (Lei nº 13.709/2018). O Assinante atua como Controlador dos dados inseridos e a fornecedora atua como Operadora da infraestrutura em nuvem, garantindo isolamento por chaves de segurança (Row Level Security).
6.2. Os dados cadastrais e financeiros do Assinante são mantidos sob sigilo absoluto.

7. VIGÊNCIA, RESCISÃO E FORO
7.1. O contrato vigora por prazo indeterminado e pode ser rescindido pelo Assinante a qualquer momento, sem multa rescisória ou período de carência.
7.2. As partes elegem o Foro da comarca da fornecedora para dirimir quaisquer controvérsias oriundas deste instrumento.`,
    updatedAt: new Date().toISOString(),
  },

  // 2. Completo (PDV + Nota Fiscal)
  '00000000-0000-4000-8000-000000000002': {
    planId: '00000000-0000-4000-8000-000000000002',
    planName: 'Completo',
    version: '3.0',
    title: 'Termos de Adesão e Licença de Software — Plano Completo (PDV + Nota Fiscal)',
    summary: 'Gestão completa com Frente de Caixa (PDV), emissão de Notas Fiscais (NF-e / NFC-e), Estoque, Orçamentos, O.S., Financeiro e Migração.',
    content: `CONTRATO DE LICENÇA DE USO DE SOFTWARE (SaaS) — PLANO COMPLETO (PDV + NOTA FISCAL)

1. OBJETO DA CONTRATAÇÃO
1.1. O presente instrumento concede licença temporária e intransferível de uso da suíte de gestão empresarial no PLANO COMPLETO, abrangendo todos os recursos operacionais do Plano Básico somados a:
   a) Frente de Caixa (PDV) ágil para balcão com abertura/fechamento de turnos, sangrias, suprimentos e múltiplos terminais;
   b) Módulo Fiscal completo para emissão, assinatura digital e transmissão de Notas Fiscais Eletrônicas (NF-e modelo 55) e Notas Fiscais de Consumidor Eletrônica (NFC-e modelo 65) perante a SEFAZ;
   c) Migração e importação em lote de cadastros via planilhas Excel e CSV;
   d) Estoque com importação de XML, Orçamentos, Ordens de Serviço (O.S.), Caixa, Fornecedores, Serviços e Relatórios Gerenciais.

2. ESCOPO, CERTIFICADO DIGITAL E LIMITAÇÕES
2.1. O Assinante declara ter ciência de que o PLANO COMPLETO NÃO inclui o módulo de Marketplace / Loja Virtual pública com checkout online (disponível no Plano Premium).
2.2. O Assinante é o único e exclusivo responsável pelo fornecimento, instalação e validade de seu Certificado Digital padrão ICP-Brasil (A1), bem como pela correta parametrização tributária (NCM, CFOP, CST/CSOSN, alíquotas de ICMS, PIS, COFINS e IPI).
2.3. A fornecedora do software atua como intermediadora de transmissão telemática perante a SEFAZ, não prestando consultoria tributária e não respondendo por erros de enquadramento fiscal, autuações ou multas tributárias.

3. MENSALIDADE, TESTE DE 30 DIAS E FATURAMENTO
3.1. A mensalidade recorrente do PLANO COMPLETO é de R$ 189,90 (cento e oitenta e nove reais e noventa centavos), incluindo suporte para transmissão fiscal e atualizações de leiautes XML da SEFAZ.
3.2. É assegurado o período de teste gratuito de 30 (trinta) dias para novas organizações, com isenção total da primeira mensalidade.
3.3. As faturas regulares subsequentes terão vencimento todo dia 10 (dez) de cada mês, mediante pagamento via PIX ou Boleto Bancário.

4. OPERADORES DE CAIXA, CONTINGÊNCIA E SUSPENSÃO
4.1. O Assinante responde de forma objetiva por todas as movimentações, sangrias, emissões fiscais e cancelamentos efetuados por seus operadores cadastrados (art. 932, III, do Código Civil).
4.2. A inadimplência superior a 10 (dez) dias corridos autoriza a suspensão preventiva de acesso aos terminais PDV, emissões fiscais e retaguarda até regularização.

5. LGPD, VIGÊNCIA E FORO
5.1. Guarda legal dos arquivos XML emitidos e tratamento de dados pessoais em estrita conformidade com a Lei Geral de Proteção de Dados (Lei nº 13.709/2018).
5.2. Contrato por prazo indeterminado, cancelável a qualquer momento sem multas. Foro da comarca da sede da fornecedora.`,
    updatedAt: new Date().toISOString(),
  },

  // 3. Premium (PDV + Nota Fiscal + Marketplace)
  '00000000-0000-4000-8000-000000000004': {
    planId: '00000000-0000-4000-8000-000000000004',
    planName: 'Premium',
    version: '3.0',
    title: 'Termos de Adesão e Licença de Software — Plano Premium (PDV + Nota Fiscal + Marketplace)',
    summary: 'Acesso total irrestrito: Gestão ERP completa, Frente de Caixa (PDV), Emissão Fiscal (NF-e / NFC-e) e Marketplace / Loja Virtual com Pix e Boleto.',
    content: `CONTRATO DE LICENÇA DE USO DE SOFTWARE (SaaS) — PLANO PREMIUM (PDV + NOTA FISCAL + MARKETPLACE)

1. OBJETO E ESCOPO INTEGRAL DA LICENÇA
1.1. Concessão de licença integral do software de gestão empresarial no PLANO PREMIUM, compreendendo 100% dos módulos da plataforma:
   a) Todos os módulos do Plano Completo (Gestão Comercial, Estoque, Clientes, Orçamentos, O.S., Serviços, Financeiro/Caixa, Fornecedores, Relatórios e Migração);
   b) Frente de Caixa (PDV) completa para loja física com múltiplos terminais e turnos;
   c) Módulo Fiscal completo para emissão e transmissão de NF-e (modelo 55) e NFC-e (modelo 65) perante a SEFAZ;
   d) Módulo de Marketplace e Loja Virtual Pública integrado ao estoque em tempo real, gestão de pedidos online, personalização da vitrine e checkout com recebimento via Pix e Boleto (integração Mercado Pago).

2. CERTIFICADO DIGITAL, MARKETPLACE E RESPONSABILIDADES
2.1. O Assinante é exclusivamente responsável pelo fornecimento e validade de seu Certificado Digital ICP-Brasil (A1) e pela correta parametrização fiscal dos produtos e operações.
2.2. No módulo de Marketplace / Loja Virtual, o Assinante atua como vendedor direto perante seus consumidores finais, respondendo integralmente por preços, descrições, estoque publicado, prazos de entrega, política de trocas/devoluções (CDC) e taxas cobradas pelo intermediador de pagamentos (Mercado Pago).

3. MENSALIDADE, CONDIÇÕES COMERCIAIS E TESTE
3.1. A mensalidade recorrente do PLANO PREMIUM é de R$ 279,90 (duzentos e setenta e nove reais e noventa centavos), sem cobrança de comissão sobre vendas realizadas na loja virtual pela fornecedora do ERP.
3.2. Período de avaliação gratuita de 30 (trinta) dias garantido na ativação da conta.
3.3. Vencimento mensal todo dia 10 (dez), via PIX ou Boleto Bancário.

4. SUSPENSÃO, CONTINGÊNCIA E DISPONIBILIDADE
4.1. Atrasos superiores a 10 (dez) dias corridos autorizam o bloqueio preventivo do sistema, da vitrine do Marketplace e das transmissões fiscais até regularização.
4.2. A disponibilidade das transmissões fiscais e pagamentos online depende dos respectivos serviços externos (SEFAZ estadual e gateways de pagamento).

5. LGPD, VIGÊNCIA E FORO
5.1. Guarda legal dos arquivos XML emitidos e tratamento seguro de dados de clientes e compradores em estrita conformidade com a LGPD (Lei nº 13.709/2018).
5.2. Contrato por prazo indeterminado, sem fidelidade ou multa rescisória. Foro da comarca da sede da fornecedora.`,
    updatedAt: new Date().toISOString(),
  },

  // Fallback geral
  default: {
    planId: 'default',
    planName: 'Termo Padrão Geral da Plataforma',
    version: '3.0',
    title: 'Termos e Condições Gerais de Uso da Plataforma (SaaS)',
    summary: 'Termos e condições gerais de licenciamento de software em nuvem aplicáveis a todos os planos e contas.',
    content: `TERMOS E CONDIÇÕES GERAIS DE USO E LICENCIAMENTO DE SOFTWARE (SaaS)

1. DISPOSIÇÕES GERAIS
Estes Termos e Condições Gerais constituem um contrato vinculante entre a contratante e a plataforma Direct Gest — Sistema de Gestão. Ao criar uma conta, usufruir do período de teste de 30 dias ou contratar qualquer plano de acesso, você declara ter lido e concordado com as cláusulas deste instrumento.

2. LICENÇA DE USO
A licença é pessoal, temporária, revogável e intransferível, operada sob a modalidade SaaS em nuvem. A titularidade dos direitos autorais e propriedade intelectual sobre a plataforma e seu código-fonte permanecem exclusivamente com a fornecedora.

3. PERÍODO DE DEGUSTAÇÃO E PAGAMENTOS
Novos cadastros possuem 30 (trinta) dias de avaliação gratuita sem cobrança prévia. A continuidade do uso após os 30 dias fica vinculada ao pagamento da assinatura mensal correspondente ao plano adquirido. O não pagamento no prazo de até 10 dias após o vencimento autoriza a suspensão preventiva de acesso.

4. PROTEÇÃO DE DADOS (LGPD) E SEGURANÇA
A fornecedora adota medidas técnicas e organizacionais de segurança para proteção dos registros armazenados, assegurando sigilo e isolamento de banco de dados nos moldes da Lei Federal nº 13.709/2018 (LGPD).

5. CANCELAMENTO E FORO
O cancelamento pode ser efetuado a qualquer momento sem penalidades financeiras. Fica eleito o foro da comarca da operadora da plataforma para solução de litígios.`,
    updatedAt: new Date().toISOString(),
  },
}

function getLocalTerms(): Record<string, PlanTermConfig> {
  if (typeof window === 'undefined') return DEFAULT_PLAN_TERMS
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_PLAN_TERMS
    const parsed = JSON.parse(raw) as Record<string, PlanTermConfig>
    return { ...DEFAULT_PLAN_TERMS, ...parsed }
  } catch {
    return DEFAULT_PLAN_TERMS
  }
}

function setLocalTerms(terms: Record<string, PlanTermConfig>): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(terms))
  } catch {
    // ignore
  }
}

export const planTermsService = {
  /**
   * Retorna todos os termos configurados por plano, mesclando Supabase, LocalStorage e padrões.
   */
  async getAllTerms(): Promise<Record<string, PlanTermConfig>> {
    const local = getLocalTerms()

    try {
      const { data, error } = await supabase
        .from('system_settings')
        .select('*')
        .eq('key', SETTING_KEY)
        .single()

      if (!error && data?.value && typeof data.value === 'object') {
        const remote = data.value as Record<string, PlanTermConfig>
        const merged = { ...DEFAULT_PLAN_TERMS, ...local, ...remote }
        setLocalTerms(merged)
        return merged
      }
    } catch (err) {
      logger.warn('Falha ao obter termos dos planos do Supabase, usando local', { error: String(err) })
    }

    return local
  },

  /**
   * Retorna o termo exato vinculado a um plano específico (por id ou nome).
   */
  async getTermForPlan(planIdOrName?: string | null): Promise<PlanTermConfig> {
    const all = await this.getAllTerms()

    if (!planIdOrName) {
      return all.default || DEFAULT_PLAN_TERMS.default
    }

    const search = planIdOrName.trim().toLowerCase()
    const resolvedId = PLAN_ALIAS_TO_ID[search] || planIdOrName

    // 1. Busca por ID direto ou alias resolvido
    if (all[resolvedId]) {
      return all[resolvedId]
    }
    if (all[planIdOrName]) {
      return all[planIdOrName]
    }
    const foundEntry = Object.values(all).find((t) => {
      const tName = t.planName.trim().toLowerCase()
      return tName === search || tName.includes(search) || search.includes(tName)
    })

    if (foundEntry) {
      return foundEntry
    }

    // 3. Fallback inteligente pelos planos padrão do sistema
    const sysPlan = SYSTEM_DEFAULT_ACCESS_PLANS.find(
      (p) => p.id === planIdOrName || p.name.trim().toLowerCase() === search,
    )
    if (sysPlan && all[sysPlan.id]) {
      return all[sysPlan.id]
    }

    return all.default || DEFAULT_PLAN_TERMS.default
  },

  /**
   * Salva as alterações no termo de um determinado plano.
   */
  async saveTermForPlan(
    planId: string,
    termUpdate: Partial<PlanTermConfig>,
    updatedBy?: string | null,
  ): Promise<ServiceResult<PlanTermConfig>> {
    try {
      const current = await this.getAllTerms()
      const existing = current[planId] || DEFAULT_PLAN_TERMS[planId] || DEFAULT_PLAN_TERMS.default

      const updated: PlanTermConfig = {
        ...existing,
        ...termUpdate,
        planId,
        updatedAt: new Date().toISOString(),
        updatedBy: updatedBy ?? existing.updatedBy ?? null,
      }

      current[planId] = updated
      setLocalTerms(current)

      // Persiste no Supabase
      try {
        await supabase.from('system_settings').upsert({
          key: SETTING_KEY,
          value: current,
          updated_at: updated.updatedAt,
          updated_by: null,
        })
      } catch (dbErr) {
        logger.warn('Não foi possível persistir termo no Supabase (salvo localmente)', { error: String(dbErr) })
      }

      return { success: true, data: updated }
    } catch (err: any) {
      logger.error('Erro ao salvar termo do plano', err)
      return { success: false, error: 'Falha ao salvar as alterações do termo.' }
    }
  },

  /**
   * Restaura o termo de um plano para o modelo padrão oficial.
   */
  async resetTermToDefault(planId: string, updatedBy?: string | null): Promise<ServiceResult<PlanTermConfig>> {
    const defaultTemplate = DEFAULT_PLAN_TERMS[planId] || DEFAULT_PLAN_TERMS.default
    return this.saveTermForPlan(planId, defaultTemplate, updatedBy)
  },
}
