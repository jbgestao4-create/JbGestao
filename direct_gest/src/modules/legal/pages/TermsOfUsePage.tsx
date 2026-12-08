import { LegalLayout, type LegalSectionAnchor } from '../components/LegalLayout'
import { legalConfig } from '@shared/config/legal'

const ANCHORS: LegalSectionAnchor[] = [
  { id: 'identificacao', label: '1. Identificação e Objeto' },
  { id: 'escopo-modular', label: '2. Escopo Modular e Licença SaaS' },
  { id: 'cadastro-membros', label: '3. Cadastro, Contas e Membros' },
  { id: 'planos-cobranca', label: '4. Planos, Trial, CDC e Inadimplência' },
  { id: 'isencao-responsabilidade', label: '5. Isenção e Limitação de Responsabilidade' },
  { id: 'propriedade-intelectual', label: '6. Propriedade Intelectual e Dados' },
  { id: 'cessao-societaria', label: '7. Cessão Societária (PF → CNPJ)' },
  { id: 'vigencia-foro', label: '8. Vigência, Rescisão e Foro' },
]

export function TermsOfUsePage() {
  return (
    <LegalLayout
      title="Termos de Uso e Licença de Software SaaS"
      subtitle={`Condições gerais de licenciamento, uso modular, faturamento, responsabilidades operacionais e proteção jurídica da plataforma ${legalConfig.platformName}.`}
      badgeText="Contrato de Licenciamento SaaS · CDC (Lei nº 8.078/1990) & Marco Civil"
      version={legalConfig.documentsVersion.terms}
      anchors={ANCHORS}
    >
      <section id="identificacao" className="scroll-mt-24 space-y-3">
        <h2 className="text-lg font-bold text-slate-900">1. Identificação da Contratada e Objeto</h2>
        <p>
          Estes Termos de Uso regulam o acesso e a utilização da plataforma SaaS{' '}
          <strong>{legalConfig.platformName}</strong>, disponibilizada e operada por{' '}
          <strong>{legalConfig.legalName}</strong> ({legalConfig.taxIdLabel}:{' '}
          <strong>{legalConfig.taxId}</strong>), com endereço para notificações em{' '}
          <strong>{legalConfig.address}</strong> e canal de suporte em{' '}
          <a
            href={`mailto:${legalConfig.supportEmail}`}
            className="text-blue-600 hover:underline font-medium"
          >
            {legalConfig.supportEmail}
          </a>
          .
        </p>
        <p>
          Ao criar uma conta, acessar ou utilizar qualquer módulo da plataforma, o Usuário ou a
          Organização contratante (doravante denominada <strong>&ldquo;Tenant&rdquo;</strong> ou{' '}
          <strong>&ldquo;Contratante&rdquo;</strong>) declara ter lido, compreendido e aceito
          integralmente estes Termos, a Política de Privacidade e o Acordo de Processamento de Dados
          (DPA).
        </p>
      </section>

      <section id="escopo-modular" className="scroll-mt-24 space-y-3 border-t border-slate-100 pt-6">
        <h2 className="text-lg font-bold text-slate-900">
          2. Escopo Modular e Licença de Uso SaaS
        </h2>
        <p>
          O {legalConfig.platformName} é uma plataforma multi-tenant modular voltada a profissionais
          autônomos, prestadores de serviços e pequenos negócios, oferecendo conforme o plano
          contratado (<code>access-control</code>):
        </p>
        <ul className="list-disc pl-6 space-y-1.5">
          <li>
            <strong>Gestão de Clientes (<code>customers</code>):</strong> Cadastro centralizado e
            compartilhado entre os módulos autorizados da organização.
          </li>
          <li>
            <strong>Orçamentos e Propostas ({legalConfig.platformName}):</strong> Emissão, gestão e
            compartilhamento de orçamentos, propostas comerciais e portal de aprovação do cliente.
          </li>
          <li>
            <strong>Estoque e Fornecedores (<code>inventory</code>):</strong> Controle de produtos,
            fornecedores, saldos e movimentações de estoque.
          </li>
          <li>
            <strong>Módulos Complementares e Expansões Futuras:</strong> Demais módulos habilitados
            no plano (como caixa, vendas, ordens de serviço) e futuros módulos de expansão, incluindo{' '}
            <strong>AgendaPro (<code>agendapro</code>)</strong> para agendamentos e{' '}
            <strong>EstoqueLeve (<code>estoqueleve</code>)</strong> para gestão independente de
            estoque, sujeitos às mesmas regras de segurança e proteção de dados.
          </li>
        </ul>
        <p>
          A Contratada concede ao Tenant uma <strong>licença de uso revogável, não exclusiva,
          intransferível e temporária</strong> (modelo Software as a Service — SaaS), condicionada à
          adimplência e ao cumprimento integral destes Termos.
        </p>
      </section>

      <section id="cadastro-membros" className="scroll-mt-24 space-y-3 border-t border-slate-100 pt-6">
        <h2 className="text-lg font-bold text-slate-900">
          3. Cadastro, Guarda de Credenciais e Gestão de Membros
        </h2>
        <p>
          O Usuário obriga-se a fornecer informações cadastrais verídicas, completas e atualizadas,
          mantendo sigilo absoluto sobre suas credenciais de acesso (e-mail, senha e tokens de
          sessão).
        </p>
        <p>
          O Administrador/Proprietário da Organização (<code>organizations</code>) é{' '}
          <strong>integralmente responsável</strong> pelos convites enviados a colaboradores ou
          membros da equipe, pela definição de papéis e permissões de acesso (<code>access-control</code>)
          e por todos os atos, inclusões, alterações, exportações ou exclusões praticados por seus
          membros dentro do ambiente da organização.
        </p>
      </section>

      <section id="planos-cobranca" className="scroll-mt-24 space-y-3 border-t border-slate-100 pt-6">
        <h2 className="text-lg font-bold text-slate-900">
          4. Planos, Período de Avaliação (Trial), Direito de Arrependimento e Inadimplência
        </h2>
        <ul className="list-disc pl-6 space-y-2">
          <li>
            <strong>Período de Avaliação (Trial):</strong> Quando ofertado, o período gratuito de
            avaliação permite testar os módulos liberados antes da primeira cobrança recorrente. Ao
            término do período de avaliação sem contratação paga, o acesso aos módulos pagos será
            suspenso.
          </li>
          <li>
            <strong>Faturamento Recorrente:</strong> Os planos pagos são cobrados de forma
            recorrente (mensal ou conforme ciclo contratado), com valores e limites de módulos
            descritos na contratação.
          </li>
          <li>
            <strong>Direito de Arrependimento (Art. 49 do CDC):</strong> Nas contratações realizadas
            à distância em que o Contratante se enquadre como consumidor final nos termos do Código
            de Defesa do Consumidor (Lei nº 8.078/1990), é assegurado o direito de arrependimento no
            prazo de <strong>7 (sete) dias corridos</strong> contados da contratação inicial paga,
            com reembolso integral dos valores pagos no período.
          </li>
          <li>
            <strong>Inadimplência e Período de Graça (Modo Somente-Leitura):</strong> Em caso de
            atraso no pagamento, após notificação e transcorrido o prazo de tolerância aplicável, a
            organização poderá ser colocada em <strong>modo somente-leitura</strong> por um período
            de graça mínimo de <strong>30 (trinta) dias</strong> para que o Tenant realize a
            exportação integral de seus dados operacionais antes da suspensão total ou eliminação
            definitiva da base.
          </li>
        </ul>
      </section>

      <section
        id="isencao-responsabilidade"
        className="scroll-mt-24 space-y-3 border-t border-slate-100 pt-6"
      >
        <h2 className="text-lg font-bold text-slate-900">
          5. Isenção e Limitação de Responsabilidade
        </h2>
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs sm:text-sm text-amber-950 space-y-2">
          <p className="font-bold">
            CLÁUSULA ESSENCIAL DE LIMITAÇÃO DE RESPONSABILIDADE OPERACIONAL E TÉCNICA:
          </p>
          <p>
            O <strong>{legalConfig.platformName}</strong> é exclusivamente uma ferramenta tecnológica
            de apoio à gestão operacional e administrativa. A Contratada{' '}
            <strong>
              NÃO presta consultoria contábil, tributária, fiscal, financeira ou jurídica
            </strong>
            .
          </p>
        </div>
        <p>
          O Usuário e o Tenant são os <strong>únicos e exclusivos responsáveis</strong>:
        </p>
        <ul className="list-disc pl-6 space-y-1.5">
          <li>
            Pela exatidão dos preços, descontos, margens, cálculos tributários, alíquotas, prazos de
            entrega, garantias e condições comerciais inseridos nos orçamentos e propostas emitidos no{' '}
            {legalConfig.platformName} ou nos demais módulos;
          </li>
          <li>
            Pelo cumprimento integral dos serviços, vendas, obrigações consumeristas, garantias
            legais e entrega de produtos negociados com seus clientes finais;
          </li>
          <li>
            Pela licitude do compartilhamento de links públicos de propostas, mensagens via WhatsApp,
            e-mails ou comunicações enviadas a terceiros, sendo estritamente vedado o envio de
            mensagens não solicitadas (<em>spam</em>), conteúdo ilícito, fraudulento ou violador de
            direitos de terceiros.
          </li>
        </ul>
        <p>
          A Contratada não se responsabiliza por lucros cessantes, perda de negócios, falhas de
          conectividade do usuário ou indisponibilidades decorrentes de força maior ou provedores de
          telecomunicação, limitando-se eventual responsabilidade civil direta ao valor total
          efetivamente pago pelo Tenant nos últimos 3 (três) meses anteriores ao evento.
        </p>
      </section>

      <section
        id="propriedade-intelectual"
        className="scroll-mt-24 space-y-3 border-t border-slate-100 pt-6"
      >
        <h2 className="text-lg font-bold text-slate-900">
          6. Propriedade Intelectual e Titularidade dos Dados
        </h2>
        <p>
          Todo o código-fonte, arquitetura, layout, banco de dados estrutural, marcas, logotipos e
          documentação do <strong>{legalConfig.platformName}</strong> pertencem exclusivamente à
          Contratada, sendo vedada engenharia reversa, cópia, redistribuição ou sublicenciamento.
        </p>
        <p>
          Em contrapartida, todos os dados comerciais, cadastros de clientes, orçamentos, produtos e
          registros operacionais inseridos pelo Tenant pertencem exclusivamente ao Tenant, podendo
          ser exportados a qualquer momento em formato aberto (JSON/CSV) diretamente na plataforma.
        </p>
      </section>

      <section
        id="cessao-societaria"
        className="scroll-mt-24 space-y-3 border-t border-slate-100 pt-6"
      >
        <h2 className="text-lg font-bold text-slate-900">
          7. Cláusula Expressa de Cessão Societária Automática (Transição PF → CNPJ)
        </h2>
        <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-xs sm:text-sm text-slate-800 space-y-2">
          <p>
            Caso a operação da plataforma esteja inicialmente vinculada à Pessoa Física fundadora (
            <code>entityType = &quot;PF&quot;</code>), o Usuário e o Tenant{' '}
            <strong>autorizam expressa e irrevogavelmente a cessão societária automática</strong>{' '}
            da titularidade da plataforma <strong>{legalConfig.platformName}</strong>, deste
            contrato, dos direitos de licenciamento, da relação comercial e da base de dados para a{' '}
            <strong>Pessoa Jurídica (CNPJ)</strong> que vier a ser constituída para operar o
            ecossistema {legalConfig.platformName}.
          </p>
          <p>
            A referida transferência societária ocorrerá de pleno direito, sem qualquer ônus
            adicional ao Usuário, mantendo-se integralmente inalteradas todas as obrigações
            contratuais, níveis de serviço, garantias de segurança da informação e compromissos de
            proteção de dados previstos nestes Termos, na Política de Privacidade e no DPA.
          </p>
        </div>
      </section>

      <section id="vigencia-foro" className="scroll-mt-24 space-y-3 border-t border-slate-100 pt-6">
        <h2 className="text-lg font-bold text-slate-900">8. Vigência, Rescisão e Foro de Eleição</h2>
        <p>
          Estes Termos vigoram por prazo indeterminado enquanto durar a conta do Usuário ou a
          assinatura do Tenant. O cancelamento pode ser solicitado a qualquer momento nas
          configurações da conta, respeitado o ciclo já faturado e as retenções legais obrigatórias.
        </p>
        <p>
          Estes Termos são regidos pelas leis da República Federativa do Brasil. Fica eleito o Foro
          da Comarca de <strong>{legalConfig.jurisdictionCity}</strong> para dirimir quaisquer
          controvérsias decorrentes deste instrumento, ressalvado o foro de domicílio do consumidor
          quando aplicável o Art. 101, I, do CDC.
        </p>
      </section>
    </LegalLayout>
  )
}
