import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  ArrowLeft,
  Cookie,
  FileCheck2,
  FileText,
  Printer,
  Shield,
  ShieldCheck,
} from 'lucide-react'
import { BrandLogo } from '@shared/components/BrandLogo'
import { Button } from '@shared/components/ui/Button'
import { legalConfig } from '@shared/config/legal'

export interface LegalSectionAnchor {
  id: string
  label: string
}

interface LegalLayoutProps {
  title: string
  subtitle: string
  badgeText: string
  version: string
  anchors: LegalSectionAnchor[]
  children: ReactNode
}

const LEGAL_NAV_ITEMS = [
  {
    to: '/legal/termos-de-uso',
    label: 'Termos de Uso',
    icon: FileText,
  },
  {
    to: '/legal/privacidade',
    label: 'Política de Privacidade',
    icon: Shield,
  },
  {
    to: '/legal/cookies',
    label: 'Política de Cookies',
    icon: Cookie,
  },
  {
    to: '/legal/dpa',
    label: 'DPA (Processamento de Dados)',
    icon: FileCheck2,
  },
] as const

export function LegalLayout({
  title,
  subtitle,
  badgeText,
  version,
  anchors,
  children,
}: LegalLayoutProps) {
  const location = useLocation()

  return (
    <main className="min-h-screen bg-[#F8FAFC] text-slate-800 print:bg-white">
      {/* Cabeçalho fixo */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs print:static print:border-b-2 print:border-slate-900">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Link to="/" className="shrink-0">
              <BrandLogo />
            </Link>
            <span className="hidden sm:inline-block h-5 w-px bg-slate-200" />
            <span className="hidden sm:inline-block text-xs font-semibold uppercase tracking-wider text-slate-500">
              Central Jurídica &amp; Conformidade LGPD
            </span>
          </div>

          <div className="flex items-center gap-2.5 print:hidden">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => window.print()}
              className="gap-1.5 text-xs"
            >
              <Printer className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Imprimir / Salvar PDF</span>
            </Button>
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#F5820D] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-700"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Voltar ao Sistema
            </Link>
          </div>
        </div>
      </header>

      {/* Hero / Banner Superior */}
      <section className="bg-[#0F172A] py-10 text-white print:bg-white print:py-4 print:text-slate-900">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 space-y-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-blue-400/30 bg-blue-500/10 px-3 py-1 text-xs font-semibold text-blue-300 print:border-slate-300 print:text-slate-700">
                <ShieldCheck className="h-4 w-4" />
                {badgeText}
              </div>
              <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
              <p className="mt-1.5 max-w-3xl text-xs sm:text-sm text-slate-300 print:text-slate-600">
                {subtitle}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300 print:text-slate-700">
                <span>
                  Versão: <strong className="text-white print:text-slate-900">v{version}</strong>
                </span>
                <span>·</span>
                <span>
                  Vigência:{' '}
                  <strong className="text-white print:text-slate-900">
                    {legalConfig.effectiveDate}
                  </strong>
                </span>
                <span>·</span>
                <span>
                  Operador/Controlador:{' '}
                  <strong className="text-white print:text-slate-900">
                    {legalConfig.legalName}
                  </strong>{' '}
                  ({legalConfig.taxIdLabel}: {legalConfig.taxId})
                </span>
              </div>
            </div>
          </div>

          {/* Navegação entre os 4 documentos legais */}
          <nav
            aria-label="Documentos legais"
            className="flex flex-wrap gap-2 pt-1 print:hidden"
          >
            {LEGAL_NAV_ITEMS.map((item) => {
              const Icon = item.icon
              const isActive = location.pathname === item.to
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'border border-slate-700 bg-slate-800/80 text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </Link>
              )
            })}
          </nav>
        </div>
      </section>

      {/* Corpo com Índice Lateral + Conteúdo */}
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Índice de Navegação Lateral */}
          <aside className="lg:col-span-3 print:hidden">
            <div className="sticky top-24 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                Índice do Documento
              </h2>
              <ul className="space-y-1.5 text-xs">
                {anchors.map((anchor) => (
                  <li key={anchor.id}>
                    <a
                      href={`#${anchor.id}`}
                      className="block rounded-lg px-2.5 py-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                    >
                      {anchor.label}
                    </a>
                  </li>
                ))}
              </ul>

              <div className="mt-5 border-t border-slate-100 pt-4 text-[11px] text-slate-500 space-y-1">
                <p className="font-semibold text-slate-700">Canal do DPO (LGPD)</p>
                <p className="break-all">
                  <a
                    href={`mailto:${legalConfig.dpoEmail}`}
                    className="text-blue-600 hover:underline font-medium"
                  >
                    {legalConfig.dpoEmail}
                  </a>
                </p>
                <p>Foro: {legalConfig.jurisdictionCity}</p>
              </div>
            </div>
          </aside>

          {/* Conteúdo Jurídico */}
          <article className="lg:col-span-9 print:col-span-12 space-y-6 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs leading-relaxed text-sm text-slate-700 print:border-0 print:p-0 print:shadow-none">
            {children}
          </article>
        </div>
      </div>

      {/* Rodapé Legal */}
      <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500 print:mt-8">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3">
          <span>
            © {new Date().getFullYear()} {legalConfig.platformName} — {legalConfig.legalName} (
            {legalConfig.taxIdLabel}: {legalConfig.taxId})
          </span>
          <div className="flex flex-wrap items-center justify-center gap-4 print:hidden">
            <Link to="/legal/termos-de-uso" className="hover:text-slate-900 hover:underline">
              Termos de Uso
            </Link>
            <Link to="/legal/privacidade" className="hover:text-slate-900 hover:underline">
              Privacidade
            </Link>
            <Link to="/legal/cookies" className="hover:text-slate-900 hover:underline">
              Cookies
            </Link>
            <Link to="/legal/dpa" className="hover:text-slate-900 hover:underline">
              DPA
            </Link>
          </div>
        </div>
      </footer>
    </main>
  )
}
