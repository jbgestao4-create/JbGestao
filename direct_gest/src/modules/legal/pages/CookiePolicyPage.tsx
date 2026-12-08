import { LegalLayout, type LegalSectionAnchor } from '../components/LegalLayout'
import { legalConfig } from '@shared/config/legal'

const ANCHORS: LegalSectionAnchor[] = [
  { id: 'o-que-sao', label: '1. O que são Cookies e Storage' },
  { id: 'categorias', label: '2. Categorias Utilizadas' },
  { id: 'gerenciamento', label: '3. Como Gerenciar e Revogar' },
  { id: 'contato', label: '4. Contato do Encarregado (DPO)' },
]

export function CookiePolicyPage() {
  return (
    <LegalLayout
      title="Política de Cookies e Tecnologias de Armazenamento"
      subtitle={`Explicação transparente sobre cookies, localStorage e sessionStorage utilizados pelo ${legalConfig.platformName}, conforme o Guia Orientativo de Cookies da ANPD.`}
      badgeText="Guia Orientativo ANPD · Transparência & Consentimento Opt-In"
      version={legalConfig.documentsVersion.cookies}
      anchors={ANCHORS}
    >
      <section id="o-que-sao" className="scroll-mt-24 space-y-3">
        <h2 className="text-lg font-bold text-slate-900">
          1. O que são Cookies, localStorage e sessionStorage
        </h2>
        <p>
          Cookies e tecnologias equivalentes de armazenamento local no navegador (
          <code>localStorage</code> e <code>sessionStorage</code>) são pequenos registros salvos no
          seu dispositivo para viabilizar o funcionamento técnico da aplicação, manter sua sessão
          autenticada com segurança e, apenas quando autorizado por você, gerar métricas de uso e
          desempenho.
        </p>
        <p>
          O <strong>{legalConfig.platformName}</strong> utiliza tokens de sessão do{' '}
          <strong>Supabase Auth</strong> em armazenamento local para manter sua autenticação ativa
          entre recarregamentos e abas do navegador, além de identificadores técnicos estritamente
          necessários à proteção contra fraudes e controle de sessão simultânea.
        </p>
      </section>

      <section id="categorias" className="scroll-mt-24 space-y-3 border-t border-slate-100 pt-6">
        <h2 className="text-lg font-bold text-slate-900">
          2. Categorias de Armazenamento Utilizadas
        </h2>
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs sm:text-sm border-collapse">
            <thead className="bg-slate-100 text-slate-800 font-semibold">
              <tr>
                <th className="p-3 border-b border-slate-200">Categoria</th>
                <th className="p-3 border-b border-slate-200">Exemplos e Finalidade</th>
                <th className="p-3 border-b border-slate-200">Regime de Consentimento</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              <tr>
                <td className="p-3 font-medium text-slate-900">
                  Estritamente Necessários
                </td>
                <td className="p-3">
                  Tokens de autenticação (Supabase Auth), token de sessão única, preferência de
                  tema/organização ativa e registro da sua escolha de cookies (
                  <code>directgest_cookie_consent_v1</code>).
                </td>
                <td className="p-3 font-semibold text-emerald-700">
                  Sempre ativos (dispensam consentimento prévio — legítimo interesse / execução de
                  serviço)
                </td>
              </tr>
              <tr>
                <td className="p-3 font-medium text-slate-900">
                  Analíticos e Desempenho
                </td>
                <td className="p-3">
                  Medição agregada de navegação, tempo de carregamento e diagnóstico de usabilidade
                  para melhoria contínua dos módulos.
                </td>
                <td className="p-3 font-semibold text-blue-700">
                  Exigem consentimento prévio (Opt-In). Bloqueados até sua aprovação.
                </td>
              </tr>
              <tr>
                <td className="p-3 font-medium text-slate-900">
                  Funcionais e Marketing
                </td>
                <td className="p-3">
                  Personalização de campanhas, avisos promocionais e métricas de conversão de
                  anúncios.
                </td>
                <td className="p-3 font-semibold text-blue-700">
                  Exigem consentimento prévio (Opt-In). Bloqueados até sua aprovação.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section id="gerenciamento" className="scroll-mt-24 space-y-3 border-t border-slate-100 pt-6">
        <h2 className="text-lg font-bold text-slate-900">
          3. Como Gerenciar ou Revogar seu Consentimento
        </h2>
        <p>
          Em conformidade com as diretrizes da ANPD, nenhum script analítico ou de marketing é
          ativado antes do seu consentimento expresso. Você pode aceitar todos, rejeitar os não
          essenciais ou personalizar cada categoria com a mesma facilidade.
        </p>
        <p>
          Para alterar ou revogar suas escolhas a qualquer momento, clique no link{' '}
          <strong>&ldquo;Preferências de Cookies&rdquo;</strong> disponível no rodapé da plataforma
          ou configure diretamente as permissões de armazenamento e cookies do seu navegador.
        </p>
      </section>

      <section id="contato" className="scroll-mt-24 space-y-3 border-t border-slate-100 pt-6">
        <h2 className="text-lg font-bold text-slate-900">4. Contato do Encarregado (DPO)</h2>
        <p>
          Dúvidas sobre esta Política de Cookies podem ser enviadas para{' '}
          <a
            href={`mailto:${legalConfig.dpoEmail}`}
            className="text-blue-600 hover:underline font-semibold"
          >
            {legalConfig.dpoEmail}
          </a>{' '}
          ({legalConfig.dpoName}).
        </p>
      </section>
    </LegalLayout>
  )
}
