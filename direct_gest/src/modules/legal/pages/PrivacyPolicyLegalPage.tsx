import { LegalLayout, type LegalSectionAnchor } from '../components/LegalLayout'
import { legalConfig } from '@shared/config/legal'

const ANCHORS: LegalSectionAnchor[] = [
  { id: 'controlador-dpo', label: '1. Controlador e DPO' },
  { id: 'dupla-qualificacao', label: '2. Controladora vs. Operadora' },
  { id: 'tabela-dados', label: '3. Dados, Finalidades e Bases Legais' },
  { id: 'transferencia-internacional', label: '4. Transferência Internacional' },
  { id: 'retencao-descarte', label: '5. Tabela de Retenção e Descarte' },
  { id: 'direitos-titulares', label: '6. Direitos dos Titulares (Art. 18)' },
  { id: 'cessao-societaria', label: '7. Cessão Societária (PF → CNPJ)' },
]

export function PrivacyPolicyLegalPage() {
  return (
    <LegalLayout
      title="Política de Privacidade e Proteção de Dados Pessoais"
      subtitle={`Transparência sobre coleta, uso, compartilhamento internacional, retenção e direitos dos titulares no ${legalConfig.platformName}, em conformidade com a LGPD e Resoluções da ANPD.`}
      badgeText="LGPD (Lei nº 13.709/2018) · Res. ANPD nº 02/2022, nº 15/2024 e nº 19/2024"
      version={legalConfig.documentsVersion.privacy}
      anchors={ANCHORS}
    >
      <section id="controlador-dpo" className="scroll-mt-24 space-y-3">
        <h2 className="text-lg font-bold text-slate-900">
          1. Identificação do Controlador e Encarregado (DPO)
        </h2>
        <p>
          O tratamento de dados pessoais relacionados à conta de acesso, autenticação, assinatura e
          segurança da plataforma <strong>{legalConfig.platformName}</strong> é realizado sob
          responsabilidade de:
        </p>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs sm:text-sm space-y-1">
          <p>
            <strong>Controlador:</strong> {legalConfig.legalName} ({legalConfig.taxIdLabel}:{' '}
            {legalConfig.taxId})
          </p>
          <p>
            <strong>Endereço para Notificações:</strong> {legalConfig.address}
          </p>
          <p>
            <strong>Encarregado pelo Tratamento de Dados Pessoais (DPO — Art. 41, LGPD / Res. CD/ANPD nº 02/2022):</strong>{' '}
            {legalConfig.dpoName}
          </p>
          <p>
            <strong>Canal Exclusivo de Privacidade:</strong>{' '}
            <a
              href={`mailto:${legalConfig.dpoEmail}`}
              className="text-blue-600 hover:underline font-semibold"
            >
              {legalConfig.dpoEmail}
            </a>
          </p>
        </div>
      </section>

      <section
        id="dupla-qualificacao"
        className="scroll-mt-24 space-y-3 border-t border-slate-100 pt-6"
      >
        <h2 className="text-lg font-bold text-slate-900">
          2. Dupla Qualificação na LGPD: Controladora vs. Operadora
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs sm:text-sm">
          <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 space-y-1.5">
            <h3 className="font-bold text-blue-900">
              A) {legalConfig.platformName} como CONTROLADORA
            </h3>
            <p>
              Atuamos como <strong>Controladores</strong> quanto aos dados cadastrais, de
              autenticação (<code>auth</code>), membros da organização (<code>organizations</code>),
              planos/faturamento (<code>access-control</code>), aceites jurídicos e logs de acesso/segurança
              dos usuários da plataforma.
            </p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-1.5">
            <h3 className="font-bold text-emerald-900">
              B) {legalConfig.platformName} como OPERADORA
            </h3>
            <p>
              Nos módulos de <strong>Clientes</strong>, <strong>Orçamentos e Vendas</strong>,{' '}
              <strong>Estoque</strong> e demais módulos do {legalConfig.platformName}, atuamos
              exclusivamente como{' '}
              <strong>Operadores</strong> de dados pessoais de clientes finais, fornecedores e
              terceiros inseridos pelo Tenant, que é o único <strong>Controlador</strong> perante
              seus respectivos titulares (regido pelo nosso DPA).
            </p>
          </div>
        </div>
      </section>

      <section id="tabela-dados" className="scroll-mt-24 space-y-3 border-t border-slate-100 pt-6">
        <h2 className="text-lg font-bold text-slate-900">
          3. Categorias de Dados, Finalidades e Bases Legais (Art. 7º da LGPD)
        </h2>
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs sm:text-sm border-collapse">
            <thead className="bg-slate-100 text-slate-800 font-semibold">
              <tr>
                <th className="p-3 border-b border-slate-200">Categoria de Dados</th>
                <th className="p-3 border-b border-slate-200">Finalidade Específica</th>
                <th className="p-3 border-b border-slate-200">Base Legal (Art. 7º LGPD)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              <tr>
                <td className="p-3 font-medium text-slate-900">
                  Identificação e Credenciais (Nome, e-mail, telefone, senha criptografada)
                </td>
                <td className="p-3">
                  Criação de conta, autenticação segura, gestão de membros e suporte técnico.
                </td>
                <td className="p-3">Execução de contrato (Art. 7º, V)</td>
              </tr>
              <tr>
                <td className="p-3 font-medium text-slate-900">
                  Dados Cadastrais e Faturamento (Razão social/nome, CPF/CNPJ, plano)
                </td>
                <td className="p-3">
                  Provisionamento de tenant, cobrança recorrente, emissão fiscal e prevenção à fraude.
                </td>
                <td className="p-3">
                  Execução de contrato (Art. 7º, V) e Obrigação legal (Art. 7º, II)
                </td>
              </tr>
              <tr>
                <td className="p-3 font-medium text-slate-900">
                  Logs de Acesso e Segurança (ID usuário, IP, User-Agent, timestamp UTC, eventos)
                </td>
                <td className="p-3">
                  Rastreabilidade de aceites, proteção contra acessos indevidos e guarda legal.
                </td>
                <td className="p-3">
                  Cumprimento de obrigação legal — Art. 15 do Marco Civil (Art. 7º, II) e Legítimo
                  interesse (Art. 7º, IX)
                </td>
              </tr>
              <tr>
                <td className="p-3 font-medium text-slate-900">
                  Cookies Analíticos e de Marketing (quando habilitados)
                </td>
                <td className="p-3">
                  Métricas de desempenho, melhoria de usabilidade e comunicações opcionais.
                </td>
                <td className="p-3">Consentimento prévio opt-in (Art. 7º, I)</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section
        id="transferencia-internacional"
        className="scroll-mt-24 space-y-3 border-t border-slate-100 pt-6"
      >
        <h2 className="text-lg font-bold text-slate-900">
          4. Transferência Internacional de Dados e Suboperadores (Art. 33 LGPD &amp; Res. CD/ANPD nº 19/2024)
        </h2>
        <p>
          Para garantir alta disponibilidade, escalabilidade e segurança, o{' '}
          <strong>{legalConfig.platformName}</strong> utiliza infraestrutura de nuvem internacional
          fornecida por suboperadores especializados:
        </p>
        <ul className="list-disc pl-6 space-y-1.5">
          <li>
            <strong>Supabase Inc.:</strong> Banco de dados PostgreSQL com isolamento multi-tenant via
            Row Level Security (RLS), autenticação e funções de borda;
          </li>
          <li>
            <strong>Vercel Inc. / Cloudflare Inc.:</strong> Hospedagem da aplicação web, rede de
            distribuição de conteúdo (CDN) e proteção contra ataques DDoS/WAF.
          </li>
        </ul>
        <p>
          Nos termos do Art. 33 da LGPD e da <strong>Resolução CD/ANPD nº 19/2024</strong>, a
          transferência internacional é respaldada por <strong>Cláusulas-Padrão Contratuais</strong>{' '}
          e Acordos de Processamento de Dados (DPAs) celebrados com os provedores, somados a
          medidas técnicas rigorosas: criptografia em trânsito (TLS 1.2/1.3), criptografia em repouso
          (AES-256), segregação lógica por <code>organization_id</code> e controle de acesso por
          menor privilégio.
        </p>
      </section>

      <section
        id="retencao-descarte"
        className="scroll-mt-24 space-y-3 border-t border-slate-100 pt-6"
      >
        <h2 className="text-lg font-bold text-slate-900">5. Tabela de Retenção e Descarte</h2>
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs sm:text-sm border-collapse">
            <thead className="bg-slate-100 text-slate-800 font-semibold">
              <tr>
                <th className="p-3 border-b border-slate-200">Tipo de Registro</th>
                <th className="p-3 border-b border-slate-200">Prazo de Retenção</th>
                <th className="p-3 border-b border-slate-200">Fundamento e Destino</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              <tr>
                <td className="p-3 font-medium text-slate-900">
                  Dados Operacionais do Tenant (Clientes, Orçamentos, Estoque)
                </td>
                <td className="p-3">
                  Durante a vigência da conta + janela de carência de 30 a 90 dias após solicitação
                  de encerramento
                </td>
                <td className="p-3">
                  Eliminação definitiva ou anonimização irreversível após o prazo de exportação.
                </td>
              </tr>
              <tr>
                <td className="p-3 font-medium text-slate-900">
                  Logs de Acesso e Auditoria de Segurança (<code>security_audit_logs</code>)
                </td>
                <td className="p-3">
                  Mínimo de <strong>6 (seis) meses</strong> (até 12 meses para prevenção à fraude)
                </td>
                <td className="p-3">
                  Obrigação legal — Art. 15 do Marco Civil da Internet (Lei nº 12.965/2014).
                </td>
              </tr>
              <tr>
                <td className="p-3 font-medium text-slate-900">
                  Registros Fiscais, Faturamento e Aceites Contratuais
                </td>
                <td className="p-3">
                  <strong>5 (cinco) anos</strong> após o término do exercício/contrato
                </td>
                <td className="p-3">
                  Obrigação legal tributária (CTN/Legislação Fiscal) e defesa regular de direitos
                  (Art. 16, I e II, LGPD).
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section
        id="direitos-titulares"
        className="scroll-mt-24 space-y-3 border-t border-slate-100 pt-6"
      >
        <h2 className="text-lg font-bold text-slate-900">
          6. Direitos dos Titulares (Art. 18 da LGPD) e Como Exercê-los
        </h2>
        <p>
          O titular de dados pessoais pode exercer, gratuitamente e mediante requisição formal, os
          direitos de confirmação de existência de tratamento, acesso, correção de dados
          incompletos ou desatualizados, anonimização, bloqueio ou eliminação, portabilidade
          (exportação estruturada em JSON), informação sobre compartilhamentos e revogação de
          consentimento.
        </p>
        <p>
          Dentro da plataforma, o Usuário ou Administrador do Tenant pode acessar diretamente a área{' '}
          <strong>Configurações → Privacidade e Dados (LGPD)</strong> para exportar seus dados em
          JSON, consultar o histórico de documentos aceitos ou solicitar o encerramento da conta.
          Para solicitações adicionais ou dúvidas, contate nosso DPO em{' '}
          <a
            href={`mailto:${legalConfig.dpoEmail}`}
            className="text-blue-600 hover:underline font-semibold"
          >
            {legalConfig.dpoEmail}
          </a>
          .
        </p>
      </section>

      <section
        id="cessao-societaria"
        className="scroll-mt-24 space-y-3 border-t border-slate-100 pt-6"
      >
        <h2 className="text-lg font-bold text-slate-900">
          7. Cláusula Expressa de Cessão Societária Automática (PF → CNPJ)
        </h2>
        <p>
          Em caso de transição da operação da Pessoa Física fundadora para Pessoa Jurídica (CNPJ)
          constituída para gerir o <strong>{legalConfig.platformName}</strong>, o Titular autoriza
          previamente a transferência integral da posição de Controladora/Operadora e da respectiva
          base de dados para a nova sociedade empresária, mantendo-se integralmente preservadas
          todas as finalidades, bases legais, medidas de segurança e garantias previstas nesta
          Política de Privacidade.
        </p>
      </section>
    </LegalLayout>
  )
}
