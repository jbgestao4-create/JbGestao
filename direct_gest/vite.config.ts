import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import fs from 'node:fs'

/**
 * Injeta uma estrutura semântica pré-renderizada da landing page dentro de #root no HTML de produção
 * para garantir leitura imediata pelo Googlebot sem depender de execução de JavaScript ou headless browser na Vercel.
 */
function seoPrerenderLandingPlugin(): Plugin {
  const seoSnapshotHtml = `
      <main id="seo-prerender" style="max-width:960px;margin:0 auto;padding:24px;color:#0f172a;background:#f8fafc;font-family:system-ui,-apple-system,sans-serif;">
        <header>
          <h1>Direct Gest — Sistema de Gestão: Controle financeiro, estoque e vendas em um único sistema</h1>
          <p>
            Direct Gest — Sistema de Gestão é um ERP em nuvem para pequenas e médias empresas. Gestão gerencial simples, rápida e inteligente com financeiro, caixa, estoque, vendas, dashboard e relatórios estratégicos. Frente de caixa (PDV) rápido,
            controle de estoque, leitor de código de barras, financeiro, ordens de serviço e emissão fiscal em um único SaaS.
          </p>
        </header>
        <section aria-labelledby="seo-modulos">
          <h2 id="seo-modulos">Módulos do Sistema Direct Gest — Sistema de Gestão</h2>
          <h3>Frente de Caixa (PDV) Ágil e Venda Direta em Segundos</h3>
          <p>Atenda no balcão sem filas com leitura de código de barras, balança, múltiplos meios de pagamento (PIX, Dinheiro, Cartão) e comprovante térmico ou A4.</p>
          <h3>Controle de Estoque e Vendas com Importação de NF-e e Margem</h3>
          <p>Baixa automática no estoque a cada venda, importação de XML de Nota Fiscal, controle de validade, estoque mínimo e cálculo de margem.</p>
          <h3>Gestão Financeira, Controle de Caixa e Leitor de Boletos PDF</h3>
          <p>Abertura e fechamento de caixa por operador, sangrias, suprimentos, leitura inteligente de boletos em PDF e fluxo de caixa.</p>
          <h3>Gestão Financeira e Relatórios Gerenciais, Curva ABC e Equipe</h3>
          <p>Relatórios de faturamento, lucro estimado, Curva ABC e controle granular de permissões por colaborador.</p>
        </section>
        <section aria-labelledby="seo-planos">
          <h2 id="seo-planos">Planos Mensais com 1 Mês Grátis</h2>
          <ul>
            <li>Plano Básico — R$ 99,90/mês</li>
            <li>Plano Básico + PDV sem NF-e — R$ 129,90/mês</li>
            <li>Plano Completo sem emissão de NF-e e NFC-e — R$ 159,90/mês</li>
            <li>Plano Completo com emissão de NF-e e NFC-e — R$ 199,90/mês</li>
          </ul>
        </section>
        <section aria-labelledby="seo-faq">
          <h2 id="seo-faq">Perguntas Frequentes sobre o Direct Gest — Sistema de Gestão</h2>
          <h3>O sistema Direct Gest — Sistema de Gestão funciona 100% online na nuvem?</h3>
          <p>Sim. Funciona direto no navegador de computadores, notebooks, tablets e celulares, sem instalação pesada ou servidor local.</p>
          <h3>O PDV integra com leitor de código de barras, balança e impressora térmica?</h3>
          <p>Sim. Compatível com leitores USB/sem fio, balanças de checkout e impressoras térmicas (58mm/80mm) ou folha A4.</p>
          <h3>Como funciona o controle de estoque e a entrada de notas fiscais?</h3>
          <p>Cada venda dá baixa automática no saldo dos produtos, com suporte a importação de XML de NF-e, estoque mínimo e validade.</p>
          <h3>Como funciona o teste grátis de 1 mês e os planos mensais para empresas?</h3>
          <p>Sua empresa recebe 30 dias corridos grátis nos módulos do plano escolhido sem cobrança no primeiro mês.</p>
          <h3>Posso controlar as permissões de acesso de cada funcionário?</h3>
          <p>Sim. O administrador define permissões por módulo, sub-função e 3 níveis de acesso no estoque.</p>
        </section>
      </main>`

  return {
    name: 'seo-prerender-landing',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace(
        '<div id="root">',
        `<div id="root">\n${seoSnapshotHtml}`,
      )
    },
  }
}

/**
 * Executa os endpoints serverless de ../api/*.ts localmente durante `vite dev`
 * para que chamadas `/api/...` em localhost funcionem sem depender de deploy remoto.
 */
function devApiMiddlewarePlugin(): Plugin {
  const apiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../api')

  return {
    name: 'dev-api-middleware',
    apply: 'serve',
    configureServer(server) {
      const env = loadEnv('development', process.cwd(), '')
      for (const [k, v] of Object.entries(env)) {
        if (process.env[k] === undefined) {
          process.env[k] = v
        }
      }

      server.middlewares.use(async (req, res, next) => {
        const urlStr = req.url || ''
        if (!urlStr.startsWith('/api/')) {
          return next()
        }

        const parsedUrl = new URL(urlStr, 'http://localhost')
        const relPath = parsedUrl.pathname.replace(/^\/api\//, '').replace(/[^a-zA-Z0-9/_-]/g, '')
        const targetFile = path.resolve(apiRoot, `${relPath}.ts`)

        if (!targetFile.startsWith(apiRoot) || !fs.existsSync(targetFile)) {
          res.statusCode = 404
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ error: `API route not found: ${parsedUrl.pathname}` }))
          return
        }

        try {
          const chunks: Buffer[] = []
          for await (const chunk of req) {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
          }
          const rawBody = Buffer.concat(chunks).toString('utf8')
          let parsedBody: unknown = rawBody
          if (rawBody && req.headers['content-type']?.includes('application/json')) {
            try {
              parsedBody = JSON.parse(rawBody)
            } catch {
              parsedBody = {}
            }
          }

          const query: Record<string, string> = {}
          parsedUrl.searchParams.forEach((v, k) => {
            query[k] = v
          })

          const apiReq = Object.assign(req, { body: parsedBody, query })
          const apiRes = Object.assign(res, {
            status(code: number) {
              res.statusCode = code
              return apiRes
            },
            json(payload: unknown) {
              if (!res.getHeader('Content-Type')) {
                res.setHeader('Content-Type', 'application/json')
              }
              res.end(JSON.stringify(payload))
              return apiRes
            },
            send(payload: unknown) {
              if (typeof payload === 'object' && payload !== null && !Buffer.isBuffer(payload)) {
                return apiRes.json(payload)
              }
              res.end(payload)
              return apiRes
            },
          })

          const mod = await server.ssrLoadModule(targetFile)
          const handler = mod?.default
          if (typeof handler !== 'function') {
            res.statusCode = 500
            res.end(JSON.stringify({ error: 'Invalid API handler' }))
            return
          }

          await handler(apiReq, apiRes)
        } catch (err: any) {
          res.statusCode = 500
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ error: err?.message || 'Internal dev API error' }))
        }
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  // Restringe a injeção automática de variáveis no bundle exclusivamente ao prefixo VITE_SUPABASE_
  // Isso impede que variáveis de sistema da Vercel (VITE_VERCEL_GIT_COMMIT_*, VITE_VERCEL_DEPLOYMENT_ID, etc.)
  // sejam expostas no objeto import.meta.env do cliente.
  envPrefix: 'VITE_SUPABASE_',
  plugins: [
    react(),
    tailwindcss(),
    devApiMiddlewarePlugin(),
    seoPrerenderLandingPlugin(),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@app': fileURLToPath(new URL('./src/app', import.meta.url)),
      '@modules': fileURLToPath(new URL('./src/modules', import.meta.url)),
      '@shared': fileURLToPath(new URL('./src/shared', import.meta.url)),
    },
  },
  build: {
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('@supabase')) {
              return 'vendor-supabase'
            }
            if (id.includes('lucide-react')) {
              return 'vendor-icons'
            }
            if (id.includes('xlsx')) {
              return 'vendor-xlsx'
            }
            if (id.includes('jspdf') || id.includes('html2canvas')) {
              return 'vendor-pdf'
            }
            if (
              /[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/.test(
                id,
              )
            ) {
              return 'vendor-react'
            }
          }
        },
      },
    },
  },
})
