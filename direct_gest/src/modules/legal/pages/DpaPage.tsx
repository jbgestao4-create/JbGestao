import { LegalLayout, type LegalSectionAnchor } from '../components/LegalLayout'
import { legalConfig } from '@shared/config/legal'

const ANCHORS: LegalSectionAnchor[] = [
  { id: 'objeto-papeis', label: '1. Objeto e Papéis (Art. 39 LGPD)' },
  { id: 'obrigacoes-tenant', label: '2. Obrigações do Tenant (Controlador)' },
  { id: 'obrigacoes-operador', label: '3. Obrigações do Direct Gest (Operador)' },
  { id: 'seguranca-rls', label: '4. Segurança e Isolamento Multi-Tenant' },
  { id: 'incidentes', label: '5. Incidentes (Res. ANPD nº 15/2024)' },
  { id: 'suboperadores-termino', label: '6. Suboperadores e Término do Contrato' },
]

export function DpaPage() {
  return (
    <LegalLayout
      title="Acordo de Processamento de Dados (DPA)"
      subtitle={`Contrato acessório vinculante entre o Tenant (Controlador) e o ${legalConfig.platformName} (Operador), nos termos do Art. 39 da LGPD e Resoluções da ANPD.`}
      badgeText="Data Processing Agreement (DPA) · Art. 39 LGPD & Res. ANPD nº 15/2024"
      version={legalConfig.documentsVersion.dpa}
      anchors={ANCHORS}
    >
      <section id="objeto-papeis" className="scroll-mt-24 space-y-3">
        <h2 className="text-lg font-bold text-slate-900">
          1. Objeto, Escopo e Qualificação das Partes
        </h2>
        <p>
          Este Acordo de Processamento de Dados (<strong>DPA</strong>) integra os Termos de Uso do{' '}
          <strong>{legalConfig.platformName}</strong> e regula o tratamento de dados pessoais de
          terceiros (clientes finais, contatos e fornecedores) inseridos pelo Tenant nos módulos de{' '}
          <strong>Clientes</strong>, <strong>Orçamentos e Vendas</strong>, <strong>Estoque</strong>{' '}
          e nos demais módulos disponíveis no <strong>{legalConfig.platformName}</strong>.
        </p>
        <p>
          Para tais operações, a Organização contratante (<strong>Tenant</strong>) figura como{' '}
          <strong>Controladora</strong> e <strong>{legalConfig.legalName}</strong> ({legalConfig.taxIdLabel}:{' '}
          {legalConfig.taxId}) figura exclusivamente como <strong>Operadora</strong>, nos termos
          do Art. 5º, VII e Art. 39 da Lei nº 13.709/2018 (LGPD).
        </p>
      </section>

      <section
        id="obrigacoes-tenant"
        className="scroll-mt-24 space-y-3 border-t border-slate-100 pt-6"
      >
        <h2 className="text-lg font-bold text-slate-900">
          2. Obrigações do Tenant (Controlador)
        </h2>
        <ul className="list-disc pl-6 space-y-1.5">
          <li>
            Garantir que possui base legal válida (Art. 7º ou Art. 11 da LGPD) antes de cadastrar
            dados pessoais de seus clientes finais, emitir propostas comerciais ou enviar links de
            orçamentos no {legalConfig.platformName};
          </li>
          <li>
            Fornecer aos seus clientes finais as informações de transparência exigidas pelo Art. 9º
            da LGPD e atender diretamente às requisições de titulares sob sua responsabilidade;
          </li>
          <li>
            Configurar adequadamente os papéis e permissões dos membros de sua equipe na
            plataforma, evitando compartilhamento indevido de credenciais;
          </li>
          <li>
            Não inserir dados pessoais excessivos ou desnecessários à finalidade do orçamento,
            venda, atendimento ou agendamento.
          </li>
        </ul>
      </section>

      <section
        id="obrigacoes-operador"
        className="scroll-mt-24 space-y-3 border-t border-slate-100 pt-6"
      >
        <h2 className="text-lg font-bold text-slate-900">
          3. Obrigações do {legalConfig.platformName} (Operador)
        </h2>
        <ul className="list-disc pl-6 space-y-1.5">
          <li>
            Tratar os dados pessoais inseridos pelo Tenant <strong>exclusivamente</strong> conforme
            as instruções automatizadas do sistema e finalidades contratadas, sendo vedado o uso
            para finalidades próprias, venda de bases ou compartilhamento comercial;
          </li>
          <li>
            Garantir que todos os colaboradores e prestadores com acesso à infraestrutura estejam
            submetidos a dever formal de confidencialidade e sigilo;
          </li>
          <li>
            Prestar cooperação técnica ao Tenant para atendimento de requisições de titulares
            (mediante ferramentas de exportação JSON/CSV e exclusão disponíveis no painel).
          </li>
        </ul>
      </section>

      <section
        id="seguranca-rls"
        className="scroll-mt-24 space-y-3 border-t border-slate-100 pt-6"
      >
        <h2 className="text-lg font-bold text-slate-900">
          4. Medidas Técnicas de Segurança e Isolamento Multi-Tenant (RLS)
        </h2>
        <p>
          O Operador adota controles técnicos e administrativos compatíveis com o estado da técnica,
          incluindo:
        </p>
        <ul className="list-disc pl-6 space-y-1.5">
          <li>
            Isolamento lógico estrito entre Tenants no banco de dados PostgreSQL por meio de{' '}
            <strong>Row Level Security (RLS)</strong> vinculado a <code>organization_id</code> e ao
            usuário autenticado;
          </li>
          <li>
            Criptografia em trânsito via TLS e criptografia em repouso gerenciada em nuvem;
          </li>
          <li>
            Links externos com tokens/UUIDs não sequenciais e minimização de exposição pública;
          </li>
          <li>
            Registros imutáveis de auditoria de segurança (<code>security_audit_logs</code>).
          </li>
        </ul>
      </section>

      <section id="incidentes" className="scroll-mt-24 space-y-3 border-t border-slate-100 pt-6">
        <h2 className="text-lg font-bold text-slate-900">
          5. Notificação de Incidentes de Segurança (Resolução CD/ANPD nº 15/2024)
        </h2>
        <p>
          Em caso de incidente de segurança confirmado que possa acarretar risco ou dano relevante
          aos dados pessoais tratados em nome do Tenant, o Operador comunicará o Tenant em prazo
          hábil e compatível com a <strong>Resolução CD/ANPD nº 15/2024</strong> (observado o
          prazo regulatório de até 3 dias úteis para ciência/comunicação aplicável ao Controlador),
          informando a natureza dos dados afetados, medidas de contenção adotadas e recomendações de
          mitigação.
        </p>
      </section>

      <section
        id="suboperadores-termino"
        className="scroll-mt-24 space-y-3 border-t border-slate-100 pt-6"
      >
        <h2 className="text-lg font-bold text-slate-900">
          6. Suboperadores Autorizados e Devolução/Eliminação ao Término
        </h2>
        <p>
          O Tenant autoriza a utilização dos suboperadores de infraestrutura essenciais (Supabase
          Inc. para banco de dados/autenticação e Vercel Inc. / Cloudflare Inc. para
          hospedagem/CDN), todos vinculados por acordos de proteção de dados e cláusulas-padrão de
          transferência internacional (Res. CD/ANPD nº 19/2024).
        </p>
        <p>
          Ao término do contrato, o Tenant poderá exportar integralmente sua base em formato aberto
          (JSON/CSV) durante o período de carência (30 a 90 dias), após o qual os dados
          operacionais serão eliminados ou anonimizados de forma segura, ressalvadas as hipóteses
          legais de guarda obrigatória (Art. 16 da LGPD e Art. 15 do Marco Civil da Internet).
        </p>
      </section>
    </LegalLayout>
  )
}
