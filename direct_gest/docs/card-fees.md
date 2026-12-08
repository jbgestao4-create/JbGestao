# Módulo de Taxas de Cartão (`/settings/organization`)

Documentação técnica da funcionalidade **Taxas de Cartão**, implementada como aba dentro de `/settings/organization` (`OrganizationSettingsPage.tsx`).

## 1. Arquitetura e Arquivos

- **Migração SQL:** `supabase/migrations/00152_card_fees_module.sql`
- **Domínio e Cálculos:** `src/modules/organizations/domain/card-fees.ts`
- **Preparação de Integrações e Importação:** `src/modules/organizations/domain/card-fee-integrations.ts`
- **Testes Unitários:** `src/modules/organizations/domain/card-fees.test.ts`
- **Serviço Supabase:** `src/modules/organizations/services/card-fees.service.ts`
- **Componentes de UI:**
  - `src/modules/organizations/components/OrganizationCardFeesSection.tsx`
  - `src/modules/organizations/components/CardOperatorModal.tsx`
  - `src/modules/organizations/components/CardFeeFormModal.tsx`
  - `src/modules/organizations/components/CardFeeSimulatorPanel.tsx`
  - `src/modules/organizations/components/CardFeeHistoryPanel.tsx`

## 2. Estrutura do Banco de Dados (Multi-tenant + RLS)

Todas as tabelas possuem `organization_id` referenciando `public.organizations(id)` e Row Level Security (RLS) restrita aos membros da organização (leitura) e administradores/proprietários (escrita):

1. `public.card_operators`: Operadoras de cartão por organização (ex.: Cielo, Stone, Rede, Getnet, PagSeguro, Mercado Pago), com índice único case-insensitive por `(organization_id, lower(btrim(name)))` e campos preparatórios (`integration_provider`, `external_merchant_id`).
2. `public.card_operator_fees`: Taxas por operadora, bandeira (`all`, `visa`, `mastercard`, `elo`, `amex`, `hipercard`, `other`), modalidade (`debit`, `credit_cash`, `credit_installment`), quantidade de parcelas (`>= 1`), taxa percentual (`NUMERIC(7,4)`), taxa fixa (`NUMERIC(12,2)`), prazo de recebimento e vigência (`valid_from`, `valid_until`).
   - Trigger `trg_check_card_operator_fee_rules` impede cadastro/ativação com operadora inativa e impede períodos de vigência conflitantes para taxas ativas iguais.
   - Trigger `trg_prevent_delete_used_card_fee` impede exclusão definitiva de taxas já referenciadas em vendas.
3. `public.card_operator_fee_history`: Histórico imutável (`UPDATE` e `DELETE` bloqueados via RLS e `REVOKE`) armazenando taxa anterior, nova taxa, data da alteração, usuário responsável e vigência.
4. `public.organization_card_fee_settings`: Configuração do modo de repasse da taxa (`merchant_absorbs` ou `pass_to_customer`).
5. `public.sale_card_fee_snapshots`: Snapshot imutável das condições comerciais aplicadas no momento de cada venda, garantindo que alterações futuras de taxa não modifiquem cálculos retroativos.

## 3. Regras de Cálculo e Resolução de Taxas

### Resolução (`resolveApplicableCardFee`)
1. Filtra taxas ativas e vigentes na data de referência (`valid_from <= ref <= valid_until`) para a operadora, modalidade e parcelamento.
2. Prioriza a taxa específica da bandeira informada.
3. Utiliza `"all"` (**Todas as bandeiras**) somente quando não houver taxa específica para a bandeira selecionada.

### Cálculo Financeiro (`calculateCardFeeSimulation`)
- **Empresa absorve a taxa (`merchant_absorbs`):**
  - `taxa_percentual_valor = round2(valor_venda * (taxa_percentual / 100))`
  - `taxa_total = round2(taxa_percentual_valor + taxa_fixa)`
  - `valor_liquido = max(0, round2(valor_venda - taxa_total))`
- **Repassar a taxa ao cliente (`pass_to_customer`):**
  - Calcula o valor bruto a cobrar para que a empresa receba o valor líquido desejado:
  - `valor_cobrado = round2((valor_desejado + taxa_fixa) / (1 - taxa_percentual / 100))`

## 4. Integrações Futuras e Importação

O arquivo `card-fee-integrations.ts` define a interface `CardOperatorFeeSyncAdapter` e a validação `validateCardFeeImportRows` para suportar futuras integrações oficiais via API e importação em lote (CSV/Excel), mantendo o cadastro manual independente.
