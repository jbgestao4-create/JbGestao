import { useState, useEffect } from 'react'
import {
  X,
  BookOpen,
  ExternalLink,
  Copy,
  Check,
  ChevronRight,
  ChevronLeft,
  CheckCircle2,
  AlertTriangle,
  Info,
  ShieldCheck,
  UserPlus,
  Code2,
  Layers,
  Key,
  Webhook,
  ClipboardCheck,
  CheckSquare,
  Square,
  Lock,
  Globe,
} from 'lucide-react'

interface MercadoPagoTutorialModalProps {
  isOpen: boolean
  onClose: () => void
  webhookUrl: string
}

const TOTAL_STEPS = 8

const STEP_SUMMARIES = [
  { number: 1, shortTitle: 'Criar conta', icon: UserPlus },
  { number: 2, shortTitle: 'Painel Developers', icon: Code2 },
  { number: 3, shortTitle: 'Criar aplicação', icon: Layers },
  { number: 4, shortTitle: 'Access Token', icon: Key },
  { number: 5, shortTitle: 'Public Key', icon: ShieldCheck },
  { number: 6, shortTitle: 'Configurar Webhook', icon: Webhook },
  { number: 7, shortTitle: 'Conferir dados', icon: ClipboardCheck },
  { number: 8, shortTitle: 'Finalização', icon: CheckCircle2 },
]

const CHECKLIST_ITEMS = [
  'Minha conta Mercado Pago está criada e ativa.',
  'A aplicação do Direct Gest foi criada.',
  'Estou utilizando credenciais de produção.',
  'Copiei o Access Token.',
  'Copiei a Public Key.',
  'Configurei a URL do Webhook.',
  'Selecionei os eventos corretos.',
  'Copiei a assinatura secreta.',
  'Preenchi os campos correspondentes no Direct Gest.',
]

export function MercadoPagoTutorialModal({
  isOpen,
  onClose,
  webhookUrl,
}: MercadoPagoTutorialModalProps) {
  const [currentStep, setCurrentStep] = useState(1)
  const [copiedAppName, setCopiedAppName] = useState(false)
  const [copiedWebhookUrl, setCopiedWebhookUrl] = useState(false)
  const [checklist, setChecklist] = useState<boolean[]>(() =>
    new Array(CHECKLIST_ITEMS.length).fill(false),
  )

  useEffect(() => {
    if (!isOpen) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen) return null

  const progressPercentage = Math.round((currentStep / TOTAL_STEPS) * 100)

  const handleCopyAppName = () => {
    void navigator.clipboard.writeText('Direct Gest - Marketplace')
    setCopiedAppName(true)
    setTimeout(() => setCopiedAppName(false), 2500)
  }

  const handleCopyWebhook = () => {
    void navigator.clipboard.writeText(webhookUrl)
    setCopiedWebhookUrl(true)
    setTimeout(() => setCopiedWebhookUrl(false), 2500)
  }

  const handleToggleChecklistItem = (index: number) => {
    setChecklist((prev) => prev.map((val, idx) => (idx === index ? !val : val)))
  }

  const completedChecklistCount = checklist.filter(Boolean).length

  const goNext = () => {
    if (currentStep < TOTAL_STEPS) {
      setCurrentStep((prev) => prev + 1)
    }
  }

  const goPrev = () => {
    if (currentStep > 1) {
      setCurrentStep((prev) => prev - 1)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2 sm:p-4 backdrop-blur-xs animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mp-tutorial-title"
    >
      <div className="relative flex flex-col w-full max-w-4xl max-h-[94vh] bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* CABEÇALHO DO MODAL */}
        <div className="px-5 py-4 sm:px-7 sm:py-5 border-b border-slate-200 dark:border-slate-800 bg-gradient-to-r from-emerald-50/70 via-white to-sky-50/60 dark:from-slate-900 dark:via-slate-900 dark:to-slate-800/70">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shrink-0 shadow-md">
                <BookOpen className="w-5 h-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2
                    id="mp-tutorial-title"
                    className="text-base sm:text-lg font-bold text-slate-900 dark:text-white"
                  >
                    Configuração do Mercado Pago
                  </h2>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300">
                    Etapa {currentStep} de {TOTAL_STEPS}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                  Siga este passo a passo para conectar sua conta do Mercado Pago ao Direct Gest.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-slate-800 transition cursor-pointer shrink-0"
              title="Fechar tutorial (seus dados preenchidos serão mantidos)"
              aria-label="Fechar tutorial"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* BARRA DE PROGRESSO E NAVEGAÇÃO POR ETAPAS */}
          <div className="mt-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-600 dark:text-slate-400">
                Progresso do tutorial
              </span>
              <span className="font-bold text-emerald-700 dark:text-emerald-400">
                {progressPercentage}% concluído
              </span>
            </div>

            <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-300 rounded-full"
                style={{ width: `${progressPercentage}%` }}
              />
            </div>

            {/* Pílulas de etapas clicáveis */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-0.5 scrollbar-thin">
              {STEP_SUMMARIES.map((step) => {
                const isCurrent = step.number === currentStep
                const isCompleted = step.number < currentStep
                return (
                  <button
                    key={step.number}
                    type="button"
                    onClick={() => setCurrentStep(step.number)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition cursor-pointer shrink-0 border ${
                      isCurrent
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                        : isCompleted
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
                    }`}
                  >
                    <span
                      className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-extrabold ${
                        isCurrent
                          ? 'bg-white text-emerald-700'
                          : isCompleted
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {isCompleted ? '✓' : step.number}
                    </span>
                    <span>{step.shortTitle}</span>
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        {/* CONTEÚDO DA ETAPA ATUAL */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-6">
          {/* ============================================================== */}
          {/* ETAPA 1 — Criar uma conta no Mercado Pago                      */}
          {/* ============================================================== */}
          {currentStep === 1 && (
            <div className="space-y-5 animate-in fade-in-50">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    Etapa 1 de 8 — Conta Oficial
                  </span>
                  <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                    Primeiro, crie sua conta no Mercado Pago
                  </h3>
                </div>
                <a
                  href="https://www.mercadopago.com.br/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs shadow-xs transition shrink-0"
                >
                  ACESSAR MERCADO PAGO
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Para receber pagamentos dos seus clientes diretamente pelo <strong>Direct Gest</strong>, você precisa ter uma conta ativa no <strong>Mercado Pago</strong>. É nessa conta que o dinheiro das vendas cairá.
              </p>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Passo a passo */}
                <div className="lg:col-span-7 bg-slate-50 dark:bg-slate-800/50 rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    Passo a passo para criar sua conta:
                  </h4>
                  <ol className="space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">1</span>
                      <span>Abra uma nova aba no seu navegador de internet.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">2</span>
                      <span>
                        Acesse o site oficial:{' '}
                        <a
                          href="https://www.mercadopago.com.br/"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sky-600 dark:text-sky-400 font-bold underline break-all"
                        >
                          https://www.mercadopago.com.br/
                        </a>
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">3</span>
                      <span>Clique no botão <strong className="px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-950 text-sky-900 dark:text-sky-200">Criar conta</strong> (geralmente no canto superior direito da tela).</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">4</span>
                      <span>Selecione a modalidade de cadastro adequada à sua situação (Conta Pessoal ou Conta Empresa/Negócio).</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">5</span>
                      <span>Informe os dados solicitados pelo Mercado Pago.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">6</span>
                      <span>Cadastre seu e-mail e número de telefone celular.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">7</span>
                      <span>Crie uma senha segura de acesso.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">8</span>
                      <span>Realize a confirmação de identidade (envio de foto ou documento), caso seja solicitada.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">9</span>
                      <span>Finalize o cadastro.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">10</span>
                      <span>Entre na conta utilizando os dados cadastrados.</span>
                    </li>
                  </ol>
                </div>

                {/* Ilustração de referência + Orientações */}
                <div className="lg:col-span-5 space-y-4">
                  <div className="rounded-2xl border-2 border-dashed border-sky-200 dark:border-sky-900 bg-sky-50/40 dark:bg-slate-800/70 p-4 space-y-3">
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                      <span>Representação Ilustrativa</span>
                      <span className="px-2 py-0.5 rounded bg-sky-100 dark:bg-sky-950">Mercado Pago</span>
                    </div>
                    <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-3.5 shadow-xs space-y-3">
                      <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
                        <div className="flex items-center gap-1.5">
                          <div className="w-6 h-6 rounded-lg bg-sky-500 text-white flex items-center justify-center font-bold text-xs">MP</div>
                          <span className="text-xs font-bold text-slate-800 dark:text-white">mercadopago.com.br</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-1 rounded text-[10px] font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">Entrar</span>
                          <span className="px-2.5 py-1 rounded text-[10px] font-bold bg-sky-500 text-white ring-2 ring-sky-300">Criar conta</span>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60">
                          <strong className="block text-slate-800 dark:text-slate-200">Para você</strong>
                          <span className="text-[10px] text-slate-500">Conta pessoal</span>
                        </div>
                        <div className="p-2.5 rounded-lg border-2 border-emerald-500 bg-emerald-50/60 dark:bg-emerald-950/30">
                          <strong className="block text-emerald-800 dark:text-emerald-300">Para seu negócio</strong>
                          <span className="text-[10px] text-emerald-700 dark:text-emerald-400">Conta da empresa ✓</span>
                        </div>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 italic text-center">
                      Imagem meramente ilustrativa para ajudar você a localizar o botão &ldquo;Criar conta&rdquo;.
                    </p>
                  </div>

                  <div className="rounded-2xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/80 dark:bg-amber-950/30 p-4 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-300">
                      <Info className="w-4 h-4 text-amber-600 shrink-0" />
                      Orientações importantes:
                    </div>
                    <ul className="list-disc list-inside text-xs text-amber-900/90 dark:text-amber-200/90 space-y-1.5 leading-relaxed">
                      <li><strong>Se já possuir uma conta Mercado Pago</strong>, não precisa criar outra — basta entrar nela.</li>
                      <li>Utilize a <strong>conta da empresa</strong> que receberá os pagamentos.</li>
                      <li><strong>Não utilize uma conta de terceiros.</strong></li>
                      <li>Os dados da conta devem corresponder à empresa responsável pelo recebimento.</li>
                      <li>Caso o Mercado Pago solicite documentos ou validação de identidade, conclua essa etapa antes de continuar.</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* ETAPA 2 — Acessar o Mercado Pago Developers                    */}
          {/* ============================================================== */}
          {currentStep === 2 && (
            <div className="space-y-5 animate-in fade-in-50">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    Etapa 2 de 8 — Ambiente de Integrações
                  </span>
                  <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                    Acesse o painel de desenvolvedores
                  </h3>
                </div>
                <a
                  href="https://www.mercadopago.com.br/developers/pt"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs shadow-xs transition shrink-0"
                >
                  ACESSAR MERCADO PAGO DEVELOPERS
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                O Mercado Pago possui um ambiente específico para criação e gerenciamento de integrações com sistemas externos, chamado <strong>Mercado Pago Developers</strong>. É nesse ambiente que serão geradas as chaves necessárias para conectar sua conta Mercado Pago ao <strong>Direct Gest</strong>.
              </p>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div className="lg:col-span-7 bg-slate-50 dark:bg-slate-800/50 rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    Onde clicar passo a passo:
                  </h4>
                  <ol className="space-y-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">1</span>
                      <span>Abra uma nova aba no navegador.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">2</span>
                      <span>
                        Acesse o endereço:{' '}
                        <a
                          href="https://www.mercadopago.com.br/developers/pt"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sky-600 dark:text-sky-400 font-bold underline break-all"
                        >
                          https://www.mercadopago.com.br/developers/pt
                        </a>
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">3</span>
                      <span>No canto superior direito da tela, clique em <strong className="px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-950 text-sky-900 dark:text-sky-200">Entrar</strong>.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">4</span>
                      <span>Faça login utilizando a <strong>mesma conta Mercado Pago da empresa</strong> (criada ou acessada na Etapa 1).</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">5</span>
                      <span>No topo da página, localize a área chamada <strong className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-900 dark:text-emerald-200">Suas integrações</strong>.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">6</span>
                      <span>Clique em <strong>Suas integrações</strong> para acessar o painel de integrações.</span>
                    </li>
                  </ol>
                </div>

                {/* Ilustração */}
                <div className="lg:col-span-5 space-y-4">
                  <div className="rounded-2xl border-2 border-dashed border-sky-200 dark:border-sky-900 bg-sky-50/40 dark:bg-slate-800/70 p-4 space-y-3">
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                      <span>Representação Ilustrativa</span>
                      <span className="px-2 py-0.5 rounded bg-sky-100 dark:bg-sky-950">Developers</span>
                    </div>
                    <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-3.5 shadow-xs space-y-3">
                      <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
                        <span className="text-[11px] font-bold text-slate-800 dark:text-white">Mercado Pago Developers</span>
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-1 rounded text-[10px] font-bold bg-emerald-600 text-white ring-2 ring-emerald-300">Suas integrações</span>
                        </div>
                      </div>
                      <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
                        <strong className="block text-slate-800 dark:text-white">Painel de Desenvolvedores</strong>
                        <span>Aqui você encontra e gerencia as conexões da sua conta com sistemas externos como o Direct Gest.</span>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 italic text-center">
                      Imagem ilustrativa mostrando o botão &ldquo;Suas integrações&rdquo; no topo do painel.
                    </p>
                  </div>

                  <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 text-xs text-emerald-900 dark:text-emerald-200 space-y-1">
                    <div className="font-bold flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      Não se preocupe com o nome &ldquo;Developers&rdquo;
                    </div>
                    <p className="leading-relaxed text-emerald-800 dark:text-emerald-300">
                      Você não precisará programar nada. Esse painel é apenas o local onde o Mercado Pago guarda as chaves de conexão da sua conta.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* ETAPA 3 — Criar uma aplicação                                  */}
          {/* ============================================================== */}
          {currentStep === 3 && (
            <div className="space-y-5 animate-in fade-in-50">
              <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
                <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  Etapa 3 de 8 — Conexão com o Sistema
                </span>
                <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                  Crie uma aplicação para o Direct Gest
                </h3>
              </div>

              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                De maneira simples, a <strong>aplicação</strong> representa a ponte de conexão entre a conta Mercado Pago da sua empresa e o <strong>Direct Gest</strong>.
              </p>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div className="lg:col-span-7 bg-slate-50 dark:bg-slate-800/50 rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    Passo a passo para criar a aplicação:
                  </h4>
                  <ol className="space-y-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">1</span>
                      <span>Dentro do <strong>Mercado Pago Developers</strong>, entre em <strong className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700">Suas integrações</strong>.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">2</span>
                      <span>Procure a opção para criar uma nova aplicação.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">3</span>
                      <span>Clique no botão <strong className="px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-950 text-sky-900 dark:text-sky-200">Criar aplicação</strong>.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">4</span>
                      <div className="flex-1 space-y-1.5">
                        <span>No campo de nome da aplicação, informe:</span>
                        <div className="flex items-center gap-2 p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700">
                          <code className="text-xs font-bold text-emerald-700 dark:text-emerald-400 flex-1">
                            Direct Gest - Marketplace
                          </code>
                          <button
                            type="button"
                            onClick={handleCopyAppName}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold transition cursor-pointer"
                          >
                            {copiedAppName ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-600" /> Copiado!
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" /> Copiar nome
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">5</span>
                      <span>Selecione o produto ou solução de pagamento compatível com a integração solicitada pelo Direct Gest (Pagamentos online / Checkout Transparente / API).</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">6</span>
                      <span>Preencha os dados adicionais solicitados pelo Mercado Pago.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">7</span>
                      <span>Aceite os termos de uso, quando solicitado.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">8</span>
                      <span>Clique para finalizar a criação da aplicação.</span>
                    </li>
                  </ol>
                </div>

                <div className="lg:col-span-5 space-y-4">
                  {/* Ilustração */}
                  <div className="rounded-2xl border-2 border-dashed border-sky-200 dark:border-sky-900 bg-sky-50/40 dark:bg-slate-800/70 p-4 space-y-3">
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                      <span>Representação Ilustrativa</span>
                      <span className="px-2 py-0.5 rounded bg-sky-100 dark:bg-sky-950">Nova Aplicação</span>
                    </div>
                    <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-3.5 shadow-xs space-y-2.5 text-xs">
                      <div>
                        <span className="text-[10px] font-bold text-slate-400 block">Nome da aplicação</span>
                        <div className="mt-1 px-2.5 py-1.5 rounded-lg border border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/30 font-mono text-[11px] font-bold text-slate-800 dark:text-slate-100">
                          Direct Gest - Marketplace
                        </div>
                      </div>
                      <div className="pt-1 flex justify-end">
                        <span className="px-3 py-1 rounded-lg bg-sky-600 text-white text-[10px] font-bold">
                          Criar aplicação
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-blue-200 dark:border-blue-900/70 bg-blue-50/80 dark:bg-blue-950/30 p-4 text-xs text-blue-900 dark:text-blue-200 space-y-1.5">
                    <div className="font-bold flex items-center gap-1.5">
                      <Info className="w-4 h-4 text-blue-600 shrink-0" />
                      Já possui uma aplicação criada?
                    </div>
                    <p className="leading-relaxed">
                      Se já existir uma aplicação utilizada para conectar o Direct Gest, você poderá selecioná-la na lista em vez de criar outra.
                    </p>
                    <p className="leading-relaxed pt-1 border-t border-blue-200/60 dark:border-blue-800/60">
                      <strong>Importante:</strong> Não escolha produtos de pagamento aleatoriamente. Utilize sempre a solução indicada pelo próprio Direct Gest ou pela documentação fornecida pelo administrador do sistema.
                    </p>
                  </div>

                  <div className="rounded-2xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/80 dark:bg-amber-950/30 p-4 text-xs text-amber-900 dark:text-amber-200 space-y-1">
                    <div className="font-bold flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      Observação importante
                    </div>
                    <p className="leading-relaxed">
                      A criação da aplicação não significa que os pagamentos já estão habilitados. Ainda será necessário gerar as credenciais e configurar o Webhook nas próximas etapas.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* ETAPA 4 — Obter o Access Token                                 */}
          {/* ============================================================== */}
          {currentStep === 4 && (
            <div className="space-y-5 animate-in fade-in-50">
              <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
                <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  Etapa 4 de 8 — Primeira Credencial
                </span>
                <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                  Copie seu Access Token
                </h3>
              </div>

              {/* Destaque do campo correspondente no Direct Gest */}
              <div className="p-3.5 rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Key className="w-5 h-5 text-emerald-600 shrink-0" />
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 block">
                      Campo correspondente no Direct Gest:
                    </span>
                    <strong className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                      Access Token do Mercado Pago da Empresa
                    </strong>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 text-[11px] font-mono font-bold text-emerald-700 dark:text-emerald-300 self-start sm:self-center">
                  Inicia com APP_USR-...
                </span>
              </div>

              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                O <strong>Access Token</strong> é uma chave privada que permite ao <strong>Direct Gest</strong> se comunicar com a conta Mercado Pago da sua empresa para realizar e consultar operações de pagamento com segurança.
              </p>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div className="lg:col-span-7 bg-slate-50 dark:bg-slate-800/50 rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    Passo a passo para copiar seu Access Token:
                  </h4>
                  <ol className="space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">1</span>
                      <span>Dentro do <strong>Mercado Pago Developers</strong>, selecione a aplicação criada para o Direct Gest.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">2</span>
                      <span>No menu lateral esquerdo, entre na opção <strong className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700">Credenciais</strong> (ou <strong>Credenciais de produção</strong>).</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">3</span>
                      <span>Localize as opções de credenciais de <strong>Teste</strong> e <strong>Produção</strong>.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">4</span>
                      <span>Para receber pagamentos reais de clientes, selecione <strong className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-900 dark:text-emerald-200">Produção</strong>.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">5</span>
                      <span>Caso o Mercado Pago solicite a ativação do ambiente de produção, siga as instruções apresentadas na tela.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">6</span>
                      <span>Preencha as informações da empresa solicitadas (como setor ou atividade).</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">7</span>
                      <span>Informe o site da empresa, caso seja solicitado.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">8</span>
                      <span>Conclua a ativação das credenciais de produção.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">9</span>
                      <span>Retorne à área <strong>Credenciais de produção</strong>.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">10</span>
                      <span>Localize o campo <strong className="px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-950 text-sky-900 dark:text-sky-200">Access Token</strong>.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">11</span>
                      <span>Clique no ícone/botão de <strong>Copiar</strong> ao lado do Access Token.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">12</span>
                      <span>Retorne ao <strong>Direct Gest</strong> (nesta tela de configurações).</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">13</span>
                      <span>Cole o conteúdo no campo: <strong className="text-emerald-700 dark:text-emerald-400">Access Token do Mercado Pago da Empresa</strong>.</span>
                    </li>
                  </ol>
                </div>

                <div className="lg:col-span-5 space-y-4">
                  {/* Ilustração */}
                  <div className="rounded-2xl border-2 border-dashed border-sky-200 dark:border-sky-900 bg-sky-50/40 dark:bg-slate-800/70 p-4 space-y-3">
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                      <span>Representação Ilustrativa</span>
                      <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">Credenciais de Produção</span>
                    </div>
                    <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-3.5 shadow-xs space-y-2.5">
                      <div className="text-[11px] text-slate-400 font-semibold">Public Key</div>
                      <div className="px-2.5 py-1.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-mono text-slate-400">
                        APP_USR-xxxxxxxx-xxxx-xxxx...
                      </div>
                      <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-bold flex items-center justify-between pt-1">
                        <span>Access Token (Copie este!)</span>
                        <span className="text-[10px] bg-emerald-100 dark:bg-emerald-950 px-1.5 py-0.5 rounded">Produção</span>
                      </div>
                      <div className="flex items-center justify-between px-2.5 py-2 rounded-lg border-2 border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/30 text-[11px] font-mono font-bold text-slate-800 dark:text-slate-100">
                        <span>APP_USR-••••••••••••••</span>
                        <span className="px-2 py-0.5 rounded bg-emerald-600 text-white font-sans text-[10px]">Copiar</span>
                      </div>
                    </div>
                  </div>

                  {/* Caixa de Atenção Obrigatória */}
                  <div className="rounded-2xl border-2 border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-4 text-xs text-rose-900 dark:text-rose-200 space-y-2">
                    <div className="font-bold flex items-center gap-1.5 text-rose-800 dark:text-rose-300">
                      <Lock className="w-4 h-4 text-rose-600 shrink-0" />
                      Atenção:
                    </div>
                    <p className="leading-relaxed font-medium">
                      <strong>Atenção:</strong> o Access Token é uma informação confidencial. Copie diretamente do Mercado Pago e cole no campo correspondente do Direct Gest.
                    </p>
                    <ul className="list-disc list-inside space-y-1 text-[11px] pt-1 border-t border-rose-200 dark:border-rose-800/70">
                      <li>Para pagamentos reais, utilizar o <strong>Access Token de produção</strong>.</li>
                      <li><strong>Não utilizar</strong> o Access Token de teste em produção.</li>
                      <li><strong>Não compartilhar</strong> essa chave com terceiros.</li>
                      <li>Não enviar essa informação por WhatsApp ou outros canais desnecessários.</li>
                      <li>Nunca publicar essa chave em redes sociais ou repositórios de código.</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* ETAPA 5 — Obter a Public Key                                   */}
          {/* ============================================================== */}
          {currentStep === 5 && (
            <div className="space-y-5 animate-in fade-in-50">
              <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
                <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  Etapa 5 de 8 — Segunda Credencial
                </span>
                <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                  Copie sua Public Key (Chave Pública)
                </h3>
              </div>

              {/* Destaque do campo correspondente no Direct Gest */}
              <div className="p-3.5 rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 block">
                      Campo correspondente no Direct Gest:
                    </span>
                    <strong className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                      Public Key (Chave Pública)
                    </strong>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 text-[11px] font-mono font-bold text-emerald-700 dark:text-emerald-300 self-start sm:self-center">
                  Mesma aplicação de Produção
                </span>
              </div>

              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                A <strong>Public Key (Chave Pública)</strong> é outra identificação fornecida pelo Mercado Pago, utilizada pelo sistema em determinadas operações de pagamento para identificar sua loja.
              </p>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div className="lg:col-span-7 bg-slate-50 dark:bg-slate-800/50 rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    Passo a passo para copiar sua Public Key:
                  </h4>
                  <ol className="space-y-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">1</span>
                      <span>Continue dentro da aplicação criada no <strong>Mercado Pago Developers</strong>.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">2</span>
                      <span>Acesse o menu <strong className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700">Credenciais</strong>.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">3</span>
                      <span>Certifique-se de que está visualizando o ambiente <strong className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-900 dark:text-emerald-200">Produção</strong>.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">4</span>
                      <span>Localize o campo <strong className="px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-950 text-sky-900 dark:text-sky-200">Public Key</strong> (geralmente fica logo acima do Access Token).</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">5</span>
                      <span>Clique no botão de <strong>Copiar</strong> ao lado da Public Key.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">6</span>
                      <span>Retorne ao <strong>Direct Gest</strong>.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">7</span>
                      <span>Cole a informação no campo: <strong className="text-emerald-700 dark:text-emerald-400">Public Key (Chave Pública)</strong>.</span>
                    </li>
                  </ol>
                </div>

                <div className="lg:col-span-5 space-y-4">
                  {/* Ilustração */}
                  <div className="rounded-2xl border-2 border-dashed border-sky-200 dark:border-sky-900 bg-sky-50/40 dark:bg-slate-800/70 p-4 space-y-3">
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                      <span>Representação Ilustrativa</span>
                      <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">Credenciais de Produção</span>
                    </div>
                    <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-3.5 shadow-xs space-y-2.5">
                      <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-bold flex items-center justify-between">
                        <span>Public Key (Copie esta!)</span>
                        <span className="text-[10px] bg-emerald-100 dark:bg-emerald-950 px-1.5 py-0.5 rounded">Produção</span>
                      </div>
                      <div className="flex items-center justify-between px-2.5 py-2 rounded-lg border-2 border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/30 text-[11px] font-mono font-bold text-slate-800 dark:text-slate-100">
                        <span>APP_USR-xxxxxxxx-xxxx...</span>
                        <span className="px-2 py-0.5 rounded bg-emerald-600 text-white font-sans text-[10px]">Copiar</span>
                      </div>
                      <div className="text-[11px] text-slate-400 font-semibold pt-1">Access Token</div>
                      <div className="px-2.5 py-1.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-mono text-slate-400">
                        APP_USR-•••••••••••••• (Já copiado)
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 text-xs text-amber-900 dark:text-amber-200 space-y-1.5">
                    <div className="font-bold flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      IMPORTANTE: Não misture ambientes!
                    </div>
                    <p className="leading-relaxed">
                      A <strong>Public Key</strong> e o <strong>Access Token</strong> precisam pertencer à <strong>mesma aplicação</strong> e ao <strong>mesmo ambiente</strong> (Produção).
                    </p>
                    <p className="leading-relaxed font-semibold">
                      Não misture credenciais de teste e produção.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* ETAPA 6 — Configurar o Webhook                                 */}
          {/* ============================================================== */}
          {currentStep === 6 && (
            <div className="space-y-5 animate-in fade-in-50">
              <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
                <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  Etapa 6 de 8 — Avisos Automáticos de Pagamento
                </span>
                <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                  Configure as notificações de pagamento
                </h3>
              </div>

              {/* Destaque dos campos correspondentes no Direct Gest */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-2xl bg-sky-50/90 dark:bg-sky-950/30 border border-sky-300 dark:border-sky-800">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-400 block">
                    Campo no Direct Gest (Para copiar e levar ao Mercado Pago):
                  </span>
                  <strong className="text-xs font-bold text-slate-900 dark:text-white mt-0.5 block">
                    URL do Webhook do Marketplace (HTTPS Pública para cadastrar no Mercado Pago)
                  </strong>
                </div>
                <div className="p-3.5 rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 block">
                    Campo no Direct Gest (Para colar a chave gerada):
                  </span>
                  <strong className="text-xs font-bold text-slate-900 dark:text-white mt-0.5 block">
                    Assinatura Secreta do Webhook (Webhook Secret - Opcional)
                  </strong>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm text-slate-600 dark:text-slate-300 space-y-1.5">
                <p>
                  <strong>O que é o Webhook?</strong> O Webhook permite que o Mercado Pago envie notificações automáticas ao <strong>Direct Gest</strong> sempre que ocorrerem eventos relacionados aos pagamentos.
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  <strong>Exemplo prático:</strong> Quando um cliente realiza um pagamento via Pix ou Boleto, o Mercado Pago envia uma notificação instantânea ao Direct Gest para que o sistema possa consultar a transação e atualizar o pedido automaticamente como pago.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Parte 1 */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5 shadow-xs">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs">
                      Parte 1
                    </span>
                    <h4 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white">
                      Acessar Webhooks
                    </h4>
                  </div>
                  <ol className="list-decimal list-inside text-xs text-slate-700 dark:text-slate-300 space-y-1.5 leading-relaxed">
                    <li>Entre no <strong>Mercado Pago Developers</strong>.</li>
                    <li>Acesse <strong>Suas integrações</strong>.</li>
                    <li>Selecione a aplicação criada para o Direct Gest.</li>
                    <li>No menu lateral da aplicação, procure a opção <strong className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">Webhooks</strong>.</li>
                    <li>Clique em <strong className="px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-950 text-sky-900 dark:text-sky-200">Configurar notificações</strong>.</li>
                  </ol>
                </div>

                {/* Parte 2 */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5 shadow-xs">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs">
                      Parte 2
                    </span>
                    <h4 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white">
                      Informar a URL do Webhook
                    </h4>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    O Direct Gest já disponibiliza um endereço próprio e pronto para receber as notificações. <strong>Você não precisa desenvolver nem criar esse endereço</strong> — basta copiar a URL oficial da sua organização abaixo:
                  </p>

                  {/* Caixa para copiar a URL diretamente */}
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1.5">
                    <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 block">
                      URL do Webhook do Marketplace disponibilizada pelo Direct Gest:
                    </span>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={webhookUrl}
                        aria-label="URL do Webhook do Marketplace"
                        className="flex-1 h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-mono text-slate-700 dark:text-slate-300"
                      />
                      <button
                        type="button"
                        onClick={handleCopyWebhook}
                        className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] flex items-center gap-1 transition cursor-pointer shrink-0"
                      >
                        {copiedWebhookUrl ? (
                          <>
                            <Check className="w-3.5 h-3.5" /> Copiado!
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" /> Copiar URL
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <ol className="list-decimal list-inside text-xs text-slate-700 dark:text-slate-300 space-y-1 leading-relaxed">
                    <li>Localize o campo <strong>URL do Webhook do Marketplace (HTTPS Pública para cadastrar no Mercado Pago)</strong> na tela <code>/settings/organization</code> (ou copie na caixa acima).</li>
                    <li>Copie o endereço disponibilizado pelo Direct Gest.</li>
                    <li>Retorne ao painel do Mercado Pago na configuração de Webhooks.</li>
                    <li>Localize o campo <strong>URL de produção</strong> (dentro de Modo de produção) e cole o endereço copiado.</li>
                  </ol>
                </div>

                {/* Parte 3 */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5 shadow-xs">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs">
                      Parte 3
                    </span>
                    <h4 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white">
                      Selecionar os eventos
                    </h4>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Os eventos determinam quais avisos serão enviados ao sistema. Selecione os eventos indicados pelo Direct Gest:
                  </p>
                  <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-950 dark:text-emerald-200 space-y-1">
                    <p className="leading-relaxed">
                      Para a integração baseada em pagamentos do Direct Gest, selecione o evento <strong className="px-1.5 py-0.5 rounded bg-emerald-200/70 dark:bg-emerald-900 font-mono">Pagamentos (payment)</strong>. (Para integrações baseadas em Orders API, poderá ser necessário selecionar <code className="font-mono">orders</code>).
                    </p>
                    <p className="text-[11px] text-emerald-800 dark:text-emerald-300 pt-1">
                      <strong>Nota:</strong> Não é necessário marcar todos os eventos da lista — escolha apenas o que corresponde à implementação do Direct Gest e clique em <strong>Salvar</strong>.
                    </p>
                  </div>
                </div>

                {/* Parte 4 */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5 shadow-xs">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs">
                      Parte 4
                    </span>
                    <h4 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white">
                      Obter a Assinatura Secreta
                    </h4>
                  </div>
                  <ol className="list-decimal list-inside text-xs text-slate-700 dark:text-slate-300 space-y-1.5 leading-relaxed">
                    <li>Depois de salvar a configuração do Webhook, procure o campo <strong className="px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-950 text-sky-900 dark:text-sky-200">Assinatura secreta</strong> na mesma tela.</li>
                    <li>Caso exista a opção de visualizar ou copiar a chave, clique nela.</li>
                    <li>Copie a assinatura secreta completa.</li>
                    <li>Retorne ao <strong>Direct Gest</strong>.</li>
                    <li>Cole o conteúdo no campo: <strong className="text-emerald-700 dark:text-emerald-400">Assinatura Secreta do Webhook (Webhook Secret - Opcional)</strong>.</li>
                  </ol>
                </div>
              </div>

              {/* Avisos importantes da Etapa 6 */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3.5 text-xs text-amber-900 dark:text-amber-200 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    Regras importantes sobre a URL e as chaves:
                  </div>
                  <ul className="list-disc list-inside space-y-0.5 text-[11px]">
                    <li><strong>Não invente uma URL</strong> e <strong>não utilize localhost</strong>.</li>
                    <li>A URL deve ser <strong>exatamente a disponibilizada pelo Direct Gest</strong>.</li>
                    <li><strong>Não confunda</strong> a Assinatura Secreta com o Access Token ou com a Public Key.</li>
                  </ul>
                </div>

                <div className="rounded-2xl border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/30 p-3.5 text-xs text-blue-900 dark:text-blue-200 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
                    Por que preencher a Assinatura Secreta?
                  </div>
                  <p className="text-[11px] leading-relaxed">
                    Essa assinatura é utilizada para verificar se as notificações recebidas pelo Direct Gest são legítimas e vieram realmente do Mercado Pago. Embora o campo esteja identificado como opcional, <strong>recomendamos fortemente seu preenchimento</strong> para aumentar a segurança da integração.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* ETAPA 7 — Conferir as informações no Direct Gest                 */}
          {/* ============================================================== */}
          {currentStep === 7 && (
            <div className="space-y-5 animate-in fade-in-50">
              <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
                <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  Etapa 7 de 8 — Conferência Final
                </span>
                <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                  Revise e confira suas credenciais
                </h3>
              </div>

              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Antes de salvar a configuração no <strong>Direct Gest</strong>, confira na tabela abaixo se cada campo foi preenchido com a informação correta coletada no Mercado Pago:
              </p>

              {/* Tabela visual relacionando os campos */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-xs uppercase tracking-wider">
                    <tr>
                      <th className="py-3 px-4 border-b border-slate-200 dark:border-slate-700">
                        Campo no Direct Gest
                      </th>
                      <th className="py-3 px-4 border-b border-slate-200 dark:border-slate-700">
                        Informação que deve ser inserida
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900">
                    <tr>
                      <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                        Access Token do Mercado Pago da Empresa
                      </td>
                      <td className="py-3 px-4 text-emerald-700 dark:text-emerald-400 font-semibold">
                        Access Token de produção
                      </td>
                    </tr>
                    <tr>
                      <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                        Public Key (Chave Pública)
                      </td>
                      <td className="py-3 px-4 text-emerald-700 dark:text-emerald-400 font-semibold">
                        Public Key de produção
                      </td>
                    </tr>
                    <tr>
                      <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                        Assinatura Secreta do Webhook
                      </td>
                      <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                        Assinatura secreta gerada na configuração de Webhooks
                      </td>
                    </tr>
                    <tr>
                      <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                        URL do Webhook do Marketplace
                      </td>
                      <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                        Endereço HTTPS disponibilizado pelo Direct Gest
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Lista de conferência interativa */}
              <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/50 dark:bg-emerald-950/20 p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <ClipboardCheck className="w-4 h-4 text-emerald-600" />
                    Lista de conferência (marque os itens concluídos):
                  </h4>
                  <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                    {completedChecklistCount} de {CHECKLIST_ITEMS.length} marcados
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {CHECKLIST_ITEMS.map((item, idx) => {
                    const isChecked = checklist[idx]
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => handleToggleChecklistItem(idx)}
                        className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-left text-xs transition cursor-pointer ${
                          isChecked
                            ? 'bg-emerald-100/80 dark:bg-emerald-950/70 border-emerald-400 dark:border-emerald-700 text-emerald-950 dark:text-emerald-200 font-semibold'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        {isChecked ? (
                          <CheckSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                        <span>{item}</span>
                      </button>
                    )
                  })}
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-400 pt-1">
                  Revise todas as informações com atenção antes de clicar em <strong>Salvar Configurações</strong> na tela do Direct Gest.
                </p>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* ETAPA 8 — Finalização                                          */}
          {/* ============================================================== */}
          {currentStep === 8 && (
            <div className="space-y-6 animate-in fade-in-50 py-2">
              <div className="text-center max-w-xl mx-auto space-y-3">
                <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center mx-auto shadow-lg">
                  <CheckCircle2 className="w-9 h-9" />
                </div>
                <span className="inline-block text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  Etapa 8 de 8 — Tutorial Concluído
                </span>
                <h3 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                  Pronto! Suas credenciais estão configuradas.
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Parabéns! Você concluiu as etapas necessárias para conectar sua conta Mercado Pago ao Direct Gest.
                </p>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Agora suas credenciais estão prontas para serem utilizadas pelo sistema.
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Caso tenha dificuldades durante alguma etapa, consulte a documentação oficial do Mercado Pago abaixo ou entre em contato com o suporte do Direct Gest.
                </p>
              </div>

              {/* Links Oficiais Obrigatórios */}
              <div className="max-w-2xl mx-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-5 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2">
                  <Globe className="w-4 h-4 text-emerald-600" />
                  Links Oficiais do Mercado Pago para Consulta:
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <a
                    href="https://www.mercadopago.com.br/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-emerald-500 dark:hover:border-emerald-500 transition group"
                  >
                    <div className="min-w-0 pr-2">
                      <strong className="text-xs font-bold text-slate-900 dark:text-white block group-hover:text-emerald-600">
                        Mercado Pago
                      </strong>
                      <span className="text-[11px] text-slate-500 truncate block">
                        https://www.mercadopago.com.br/
                      </span>
                    </div>
                    <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 shrink-0" />
                  </a>

                  <a
                    href="https://www.mercadopago.com.br/developers/pt"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-emerald-500 dark:hover:border-emerald-500 transition group"
                  >
                    <div className="min-w-0 pr-2">
                      <strong className="text-xs font-bold text-slate-900 dark:text-white block group-hover:text-emerald-600">
                        Mercado Pago Developers
                      </strong>
                      <span className="text-[11px] text-slate-500 truncate block">
                        https://www.mercadopago.com.br/developers/pt
                      </span>
                    </div>
                    <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 shrink-0" />
                  </a>

                  <a
                    href="https://www.mercadopago.com.br/developers/pt/docs/your-integrations/credentials"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-emerald-500 dark:hover:border-emerald-500 transition group"
                  >
                    <div className="min-w-0 pr-2">
                      <strong className="text-xs font-bold text-slate-900 dark:text-white block group-hover:text-emerald-600">
                        Documentação de credenciais
                      </strong>
                      <span className="text-[11px] text-slate-500 truncate block">
                        .../docs/your-integrations/credentials
                      </span>
                    </div>
                    <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 shrink-0" />
                  </a>

                  <a
                    href="https://www.mercadopago.com.br/developers/pt/docs/your-integrations/notifications/webhooks"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-emerald-500 dark:hover:border-emerald-500 transition group"
                  >
                    <div className="min-w-0 pr-2">
                      <strong className="text-xs font-bold text-slate-900 dark:text-white block group-hover:text-emerald-600">
                        Documentação de Webhooks
                      </strong>
                      <span className="text-[11px] text-slate-500 truncate block">
                        .../docs/your-integrations/notifications/webhooks
                      </span>
                    </div>
                    <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 shrink-0" />
                  </a>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* RODAPÉ DO MODAL COM NAVEGAÇÃO */}
        <div className="px-5 py-4 sm:px-7 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={goPrev}
            disabled={currentStep === 1}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
          >
            <ChevronLeft className="w-4 h-4" />
            Voltar Etapa
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              Voltar ao Formulário
            </button>

            {currentStep < TOTAL_STEPS ? (
              <button
                type="button"
                onClick={goNext}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition cursor-pointer"
              >
                Próxima Etapa
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                Concluir e Preencher Credenciais
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
