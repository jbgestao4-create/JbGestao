-- =============================================================================
-- MIGRATION: 00158_adjust_access_plans_basic_completo_premium.sql
-- DESCRIÇÃO:
--   Ajusta a estrutura oficial dos 3 planos de acesso da plataforma com base na
--   média de mercado brasileira de ERPs/PDV/NF-e/Marketplace:
--     1. Básico   (R$ 89,90/mês)  — Gestão completa SEM PDV, sem NF-e/NFC-e e sem Marketplace.
--     2. Completo (R$ 189,90/mês) — Gestão completa COM PDV + Emissão de NF-e/NFC-e, sem Marketplace.
--     3. Premium  (R$ 279,90/mês) — Gestão completa COM PDV + Emissão de NF-e/NFC-e + Marketplace.
--
--   Também sincroniza os módulos em public.organization_dashboard_modules para
--   todas as organizações vinculadas a cada plano e limpa termos legados v2.0
--   em public.system_settings para aplicar os novos termos v3.0.
-- =============================================================================

-- 1. Garante que MOD-13 exista no enum dashboard_module_code (caso ambiente novo)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'dashboard_module_code') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_type t
      JOIN pg_enum e ON t.oid = e.enumtypid
      WHERE t.typname = 'dashboard_module_code' AND e.enumlabel = 'MOD-13'
    ) THEN
      ALTER TYPE public.dashboard_module_code ADD VALUE IF NOT EXISTS 'MOD-13';
    END IF;
  END IF;
END;
$$;

-- 2. Upsert dos 3 planos oficiais (mantendo os UUIDs existentes em produção)
INSERT INTO public.access_plans (
  id,
  name,
  description,
  module_codes,
  monthly_price,
  is_active,
  is_system,
  is_locked,
  updated_at
)
VALUES
  (
    '00000000-0000-4000-8000-000000000001',
    'Básico',
    'Gestão comercial completa sem PDV: vendas rápidas, estoque, clientes, orçamentos, serviços, O.S., caixa, fornecedores e relatórios.',
    ARRAY[
      'MOD-01', 'MOD-01_QUICK_SALE', 'MOD-01_SEARCH',
      'MOD-02', 'MOD-02_CREATE', 'MOD-02_SEARCH', 'MOD-02_MOVEMENTS', 'MOD-02_IMPORT_NFE',
      'MOD-03', 'MOD-03_CREATE', 'MOD-03_SEARCH',
      'MOD-04', 'MOD-04_CREATE', 'MOD-04_SEARCH',
      'MOD-05', 'MOD-05_SESSION', 'MOD-05_MOVEMENTS', 'MOD-05_BILLS',
      'MOD-06', 'MOD-06_CREATE', 'MOD-06_SEARCH',
      'MOD-07', 'MOD-07_DETAILS', 'MOD-07_MEMBERS',
      'MOD-08', 'MOD-08_SALES', 'MOD-08_INVENTORY',
      'MOD-09', 'MOD-09_CREATE', 'MOD-09_SEARCH',
      'MOD-10', 'MOD-10_CREATE', 'MOD-10_SEARCH'
    ],
    89.90,
    true,
    true,
    false,
    now()
  ),
  (
    '00000000-0000-4000-8000-000000000002',
    'Completo',
    'Gestão completa com Frente de Caixa (PDV) e emissão de Notas Fiscais (NF-e e NFC-e), sem Marketplace.',
    ARRAY[
      'MOD-01', 'MOD-01_QUICK_SALE', 'MOD-01_PDV', 'MOD-01_INVOICES', 'MOD-01_SEARCH',
      'MOD-02', 'MOD-02_CREATE', 'MOD-02_SEARCH', 'MOD-02_MOVEMENTS', 'MOD-02_IMPORT_NFE',
      'MOD-03', 'MOD-03_CREATE', 'MOD-03_SEARCH',
      'MOD-04', 'MOD-04_CREATE', 'MOD-04_SEARCH',
      'MOD-05', 'MOD-05_SESSION', 'MOD-05_MOVEMENTS', 'MOD-05_BILLS',
      'MOD-06', 'MOD-06_CREATE', 'MOD-06_SEARCH',
      'MOD-07', 'MOD-07_DETAILS', 'MOD-07_MEMBERS',
      'MOD-08', 'MOD-08_SALES', 'MOD-08_INVENTORY',
      'MOD-09', 'MOD-09_CREATE', 'MOD-09_SEARCH',
      'MOD-10', 'MOD-10_CREATE', 'MOD-10_SEARCH',
      'MOD-11', 'MOD-11_EXECUTE'
    ],
    189.90,
    true,
    true,
    false,
    now()
  ),
  (
    '00000000-0000-4000-8000-000000000004',
    'Premium',
    'Solução completa com Frente de Caixa (PDV), emissão de Notas Fiscais (NF-e e NFC-e) e Marketplace / Loja Virtual com Pix e Boleto.',
    ARRAY[
      'MOD-01', 'MOD-01_QUICK_SALE', 'MOD-01_PDV', 'MOD-01_INVOICES', 'MOD-01_SEARCH',
      'MOD-02', 'MOD-02_CREATE', 'MOD-02_SEARCH', 'MOD-02_MOVEMENTS', 'MOD-02_IMPORT_NFE',
      'MOD-03', 'MOD-03_CREATE', 'MOD-03_SEARCH',
      'MOD-04', 'MOD-04_CREATE', 'MOD-04_SEARCH',
      'MOD-05', 'MOD-05_SESSION', 'MOD-05_MOVEMENTS', 'MOD-05_BILLS',
      'MOD-06', 'MOD-06_CREATE', 'MOD-06_SEARCH',
      'MOD-07', 'MOD-07_DETAILS', 'MOD-07_MEMBERS',
      'MOD-08', 'MOD-08_SALES', 'MOD-08_INVENTORY',
      'MOD-09', 'MOD-09_CREATE', 'MOD-09_SEARCH',
      'MOD-10', 'MOD-10_CREATE', 'MOD-10_SEARCH',
      'MOD-11', 'MOD-11_EXECUTE',
      'MOD-13', 'MOD-13_STORE', 'MOD-13_ORDERS', 'MOD-13_MERCADOPAGO'
    ],
    279.90,
    true,
    true,
    false,
    now()
  )
ON CONFLICT (id) DO UPDATE
SET name = EXCLUDED.name,
    description = EXCLUDED.description,
    module_codes = EXCLUDED.module_codes,
    monthly_price = EXCLUDED.monthly_price,
    is_active = EXCLUDED.is_active,
    is_system = EXCLUDED.is_system,
    is_locked = EXCLUDED.is_locked,
    updated_at = now();

-- 3. Migra qualquer organização que ainda referencie o plano legado 0003 para Completo (0002) e remove o legado 0003
UPDATE public.organizations
SET access_plan_id = '00000000-0000-4000-8000-000000000002',
    updated_at = now()
WHERE access_plan_id = '00000000-0000-4000-8000-000000000003';

DELETE FROM public.access_plans
WHERE id = '00000000-0000-4000-8000-000000000003';

-- 4. Sincroniza exatamente os módulos em public.organization_dashboard_modules para todas as empresas vinculadas aos 3 planos
DO $$
DECLARE
  v_rec RECORD;
BEGIN
  FOR v_rec IN
    SELECT o.id AS org_id, ap.module_codes
    FROM public.organizations o
    JOIN public.access_plans ap ON ap.id = o.access_plan_id
    WHERE ap.id IN (
      '00000000-0000-4000-8000-000000000001',
      '00000000-0000-4000-8000-000000000002',
      '00000000-0000-4000-8000-000000000004'
    )
  LOOP
    DELETE FROM public.organization_dashboard_modules odm
    WHERE odm.organization_id = v_rec.org_id
      AND NOT (odm.module_code = ANY(v_rec.module_codes));

    INSERT INTO public.organization_dashboard_modules (organization_id, module_code)
    SELECT v_rec.org_id, unnest(v_rec.module_codes)
    ON CONFLICT DO NOTHING;
  END LOOP;
END;
$$;

-- 5. Remove termos legados (versão 2.0 com nomes antigos de planos) de system_settings para aplicar os novos termos v3.0
DELETE FROM public.system_settings
WHERE key = 'plan_terms'
  AND (
    value -> '00000000-0000-4000-8000-000000000002' ->> 'planName' = 'Básico + PDV sem NF-e'
    OR value ? '00000000-0000-4000-8000-000000000003'
  );

NOTIFY pgrst, 'reload schema';
