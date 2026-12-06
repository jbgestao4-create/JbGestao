# Importação de NF-e por Leitor de Código de Barras (DANFE)

## Visão Geral

O módulo de Estoque (`/orcafacil/inventory`) permite importar Notas Fiscais Eletrônicas (NF-e) de três formas:
1. **Arquivo XML** (upload/arraste do XML oficial da NF-e).
2. **Arquivo PDF** (upload/arraste do DANFE em PDF).
3. **Leitor de Código de Barras (DANFE)** — leitura dos 44 dígitos da chave de acesso via leitor USB (HID) ou digitação manual.

## Como funciona o Leitor USB (HID)

- Leitores USB convencionais atuam como teclado (HID) enviando os 44 dígitos para o campo focado e, normalmente, um `ENTER` ao final.
- O componente `NfeBarcodeScannerStep` (`src/modules/inventory/components/NfeBarcodeScannerStep.tsx`):
  - Mantém o foco automático no campo de entrada (`Aguardando leitura do código de barras...`).
  - Filtra apenas dígitos numéricos (`0-9`).
  - Dispara a validação Módulo 11 e consulta automaticamente ao receber os 44 dígitos.
  - Ignora o `ENTER` subsequente do leitor para evitar consultas duplicadas.

## Provedor Fiscal e Limitações da SEFAZ

A integração é desacoplada por meio do endpoint serverless `/api/nfe/consult` (`api/nfe/consult.ts`) e do serviço `fiscalInvoiceService` (`src/modules/inventory/services/fiscal-invoice.service.ts`).

Provedores suportados:
- **Focus NFe (`focus_nfe`)** — padrão recomendado, pois utiliza a API de **NF-es Recebidas (Distribuição DFe)** (`/v2/nfe_recebidas/{chave}.xml`) para recuperar o XML completo com itens, quantidades, NCM, EAN e valores.
- **NFe.io (`nfe_io`)** — consulta via `/v2/productinvoices/{chave}/xml`.
- **FiscalAPI (`fiscal_api`)** — consulta via `{FISCAL_API_URL}/nfe/{chave}/xml`.

### Limitações importantes da SEFAZ
- O download do XML completo via Distribuição DFe exige que a empresa possua **certificado digital (A1)** configurado no provedor fiscal e, em alguns casos, **Ciência/Manifestação do Destinatário**.
- Quando o provedor identificar a nota mas o XML completo não estiver disponível, a interface exibe aviso claro e preserva a chave de 44 dígitos para importação manual do arquivo XML.

## Variáveis de Ambiente (Backend)

Configure no servidor (Vercel / `.env.local` de backend — **nunca** com prefixo `VITE_`):

```env
FISCAL_PROVIDER=focus_nfe
FISCAL_API_URL=
FISCAL_API_TOKEN=seu_token_aqui
```

## Segurança e Banco de Dados

- Credenciais fiscais ficam exclusivamente no backend (`/api/nfe/consult`).
- A tabela `public.nfe_invoice_imports` (migration `00154_nfe_invoice_imports.sql`) registra o histórico de consultas/importações com **RLS multi-tenant** e índice único parcial `nfe_invoice_imports_org_access_key_imported_idx` (`organization_id, access_key` onde `status = 'imported'`), impedindo entradas duplicadas da mesma NF-e no estoque.
- Nenhuma movimentação de estoque ocorre durante a consulta; a entrada só é efetivada após conferência e clique explícito em **Confirmar entrada no estoque**.
