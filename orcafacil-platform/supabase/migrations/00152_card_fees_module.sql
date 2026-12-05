-- =============================================================================
-- MIGRATION: 00152_card_fees_module.sql
-- DESCRIÇÃO:
--   Estrutura completa multi-tenant para o módulo de Taxas de Cartão em
--   /settings/organization:
--   1. public.card_operators (Operadoras de cartão por organização)
--   2. public.card_operator_fees (Taxas por operadora, bandeira, modalidade,
--      parcelamento e vigência)
--   3. public.card_operator_fee_history (Histórico imutável de alterações)
--   4. public.organization_card_fee_settings (Configuração de repasse de taxa)
--   5. public.sale_card_fee_snapshots (Preservação das condições comerciais
--      aplicadas às vendas no momento da transação)
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. OPERADORAS DE CARTÃO
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.card_operators (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(btrim(name)) > 0),
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  -- Preparação para futuras integrações oficiais via API
  integration_provider TEXT,
  external_merchant_id TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_card_operators_org_name_unique
  ON public.card_operators (organization_id, lower(btrim(name)));

CREATE INDEX IF NOT EXISTS idx_card_operators_org_active
  ON public.card_operators (organization_id, is_active);

DROP TRIGGER IF EXISTS trg_card_operators_updated_at ON public.card_operators;
CREATE TRIGGER trg_card_operators_updated_at
  BEFORE UPDATE ON public.card_operators
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. TAXAS DAS OPERADORAS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.card_operator_fees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  operator_id UUID NOT NULL REFERENCES public.card_operators(id) ON DELETE CASCADE,
  brand TEXT NOT NULL CHECK (
    brand IN ('all', 'visa', 'mastercard', 'elo', 'amex', 'hipercard', 'other')
  ),
  modality TEXT NOT NULL CHECK (
    modality IN ('debit', 'credit_cash', 'credit_installment')
  ),
  installments INTEGER NOT NULL CHECK (installments >= 1),
  percentage_fee NUMERIC(7, 4) NOT NULL CHECK (percentage_fee >= 0 AND percentage_fee <= 100),
  fixed_fee NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (fixed_fee >= 0),
  settlement_term TEXT NOT NULL DEFAULT '30_days',
  settlement_days INTEGER NOT NULL DEFAULT 30 CHECK (settlement_days >= 0),
  valid_from DATE NOT NULL,
  valid_until DATE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_card_fee_valid_dates CHECK (valid_until IS NULL OR valid_until >= valid_from),
  CONSTRAINT chk_card_fee_modality_installments CHECK (
    (modality IN ('debit', 'credit_cash') AND installments = 1)
    OR (modality = 'credit_installment' AND installments >= 1)
  )
);

CREATE INDEX IF NOT EXISTS idx_card_operator_fees_lookup
  ON public.card_operator_fees (organization_id, operator_id, brand, modality, installments, is_active);

CREATE INDEX IF NOT EXISTS idx_card_operator_fees_validity
  ON public.card_operator_fees (organization_id, valid_from, valid_until);

DROP TRIGGER IF EXISTS trg_card_operator_fees_updated_at ON public.card_operator_fees;
CREATE TRIGGER trg_card_operator_fees_updated_at
  BEFORE UPDATE ON public.card_operator_fees
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Validação de regras de negócio no banco:
-- a) Operadora pertence à mesma organização
-- b) Não permitir novos cadastros ou reativação usando operadora inativa
-- c) Não permitir períodos de vigência conflitantes para taxas ativas iguais
CREATE OR REPLACE FUNCTION public.check_card_operator_fee_rules()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_operator RECORD;
  v_conflict_id UUID;
BEGIN
  SELECT id, organization_id, is_active
  INTO v_operator
  FROM public.card_operators
  WHERE id = NEW.operator_id;

  IF v_operator.id IS NULL THEN
    RAISE EXCEPTION 'Operadora de cartão não encontrada.';
  END IF;

  IF v_operator.organization_id <> NEW.organization_id THEN
    RAISE EXCEPTION 'Operadora de cartão não pertence à organização informada.';
  END IF;

  IF (TG_OP = 'INSERT' OR NEW.is_active = TRUE) AND v_operator.is_active = FALSE THEN
    IF TG_OP = 'INSERT' OR OLD.operator_id <> NEW.operator_id OR OLD.is_active = FALSE THEN
      RAISE EXCEPTION 'Não é permitido cadastrar ou ativar taxas utilizando uma operadora inativa.';
    END IF;
  END IF;

  IF NEW.is_active = TRUE THEN
    SELECT f.id
    INTO v_conflict_id
    FROM public.card_operator_fees f
    WHERE f.organization_id = NEW.organization_id
      AND f.operator_id = NEW.operator_id
      AND f.brand = NEW.brand
      AND f.modality = NEW.modality
      AND f.installments = NEW.installments
      AND f.is_active = TRUE
      AND f.id <> NEW.id
      AND NEW.valid_from <= COALESCE(f.valid_until, '9999-12-31'::date)
      AND COALESCE(NEW.valid_until, '9999-12-31'::date) >= f.valid_from
    LIMIT 1;

    IF v_conflict_id IS NOT NULL THEN
      RAISE EXCEPTION 'Já existe uma taxa ativa com período de vigência conflitante para esta operadora, bandeira, modalidade e parcelamento.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_check_card_operator_fee_rules ON public.card_operator_fees;
CREATE TRIGGER trg_check_card_operator_fee_rules
  BEFORE INSERT OR UPDATE ON public.card_operator_fees
  FOR EACH ROW EXECUTE FUNCTION public.check_card_operator_fee_rules();

-- -----------------------------------------------------------------------------
-- 3. HISTÓRICO IMUTÁVEL DE TAXAS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.card_operator_fee_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  fee_id UUID NOT NULL REFERENCES public.card_operator_fees(id) ON DELETE CASCADE,
  operator_id UUID NOT NULL REFERENCES public.card_operators(id) ON DELETE CASCADE,
  action TEXT NOT NULL CHECK (action IN ('created', 'updated', 'activated', 'inactivated')),
  previous_percentage_fee NUMERIC(7, 4),
  new_percentage_fee NUMERIC(7, 4) NOT NULL,
  previous_fixed_fee NUMERIC(12, 2),
  new_fixed_fee NUMERIC(12, 2) NOT NULL,
  previous_settlement_term TEXT,
  new_settlement_term TEXT NOT NULL,
  previous_valid_from DATE,
  new_valid_from DATE NOT NULL,
  previous_valid_until DATE,
  new_valid_until DATE,
  previous_is_active BOOLEAN,
  new_is_active BOOLEAN NOT NULL,
  changed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  changed_by_name TEXT NOT NULL DEFAULT 'Sistema',
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_card_fee_history_org_changed_at
  ON public.card_operator_fee_history (organization_id, changed_at DESC);

CREATE INDEX IF NOT EXISTS idx_card_fee_history_fee
  ON public.card_operator_fee_history (fee_id, changed_at DESC);

-- -----------------------------------------------------------------------------
-- 4. CONFIGURAÇÃO DE REPASSE DE TAXAS POR ORGANIZAÇÃO
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.organization_card_fee_settings (
  organization_id UUID PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  fee_pass_through_mode TEXT NOT NULL DEFAULT 'merchant_absorbs' CHECK (
    fee_pass_through_mode IN ('merchant_absorbs', 'pass_to_customer')
  ),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_org_card_fee_settings_updated_at ON public.organization_card_fee_settings;
CREATE TRIGGER trg_org_card_fee_settings_updated_at
  BEFORE UPDATE ON public.organization_card_fee_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. SNAPSHOT DE TAXAS APLICADAS EM VENDAS (PRESERVAÇÃO HISTÓRICA)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sale_card_fee_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  sale_id UUID,
  fee_id UUID REFERENCES public.card_operator_fees(id) ON DELETE RESTRICT,
  operator_id UUID REFERENCES public.card_operators(id) ON DELETE RESTRICT,
  operator_name TEXT NOT NULL,
  brand TEXT NOT NULL,
  modality TEXT NOT NULL,
  installments INTEGER NOT NULL CHECK (installments >= 1),
  percentage_fee NUMERIC(7, 4) NOT NULL CHECK (percentage_fee >= 0),
  fixed_fee NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (fixed_fee >= 0),
  settlement_term TEXT NOT NULL,
  settlement_days INTEGER NOT NULL DEFAULT 0 CHECK (settlement_days >= 0),
  fee_pass_through_mode TEXT NOT NULL CHECK (
    fee_pass_through_mode IN ('merchant_absorbs', 'pass_to_customer')
  ),
  gross_amount NUMERIC(12, 2) NOT NULL CHECK (gross_amount >= 0),
  charged_amount NUMERIC(12, 2) NOT NULL CHECK (charged_amount >= 0),
  fee_amount NUMERIC(12, 2) NOT NULL CHECK (fee_amount >= 0),
  net_amount NUMERIC(12, 2) NOT NULL CHECK (net_amount >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sale_card_fee_snapshots_org_sale
  ON public.sale_card_fee_snapshots (organization_id, sale_id);

CREATE INDEX IF NOT EXISTS idx_sale_card_fee_snapshots_fee
  ON public.sale_card_fee_snapshots (fee_id);

-- Impede exclusão definitiva de taxas já utilizadas em vendas
CREATE OR REPLACE FUNCTION public.prevent_delete_used_card_fee()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.sale_card_fee_snapshots s
    WHERE s.fee_id = OLD.id
  ) THEN
    RAISE EXCEPTION 'Não é possível excluir definitivamente uma taxa que já foi utilizada em vendas. Inative-a em vez de excluir.';
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_delete_used_card_fee ON public.card_operator_fees;
CREATE TRIGGER trg_prevent_delete_used_card_fee
  BEFORE DELETE ON public.card_operator_fees
  FOR EACH ROW EXECUTE FUNCTION public.prevent_delete_used_card_fee();

-- -----------------------------------------------------------------------------
-- 6. ROW LEVEL SECURITY (RLS) E PERMISSÕES MULTI-TENANT
-- -----------------------------------------------------------------------------
ALTER TABLE public.card_operators ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.card_operator_fees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.card_operator_fee_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_card_fee_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_card_fee_snapshots ENABLE ROW LEVEL SECURITY;

-- Função auxiliar local para verificar acesso de leitura na organização
CREATE OR REPLACE FUNCTION public.can_read_org_card_fees(p_org_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_members om
    WHERE om.organization_id = p_org_id
      AND om.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1
    FROM public.system_settings
    WHERE key = 'system_owner_user_id'
      AND (value->>'user_id')::uuid = auth.uid()
  )
  OR auth.email() = 'controlesoft@outlook.com';
$$;

-- Função auxiliar local para verificar permissão de gestão (admin/owner/system owner)
CREATE OR REPLACE FUNCTION public.can_manage_org_card_fees(p_org_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_members om
    WHERE om.organization_id = p_org_id
      AND om.user_id = auth.uid()
      AND om.role::text IN ('owner', 'admin', 'proprietario')
  )
  OR EXISTS (
    SELECT 1
    FROM public.system_settings
    WHERE key = 'system_owner_user_id'
      AND (value->>'user_id')::uuid = auth.uid()
  )
  OR auth.email() = 'controlesoft@outlook.com';
$$;

-- Políticas: card_operators
DROP POLICY IF EXISTS "card_operators_select" ON public.card_operators;
CREATE POLICY "card_operators_select" ON public.card_operators
  FOR SELECT TO authenticated
  USING (public.can_read_org_card_fees(organization_id));

DROP POLICY IF EXISTS "card_operators_insert" ON public.card_operators;
CREATE POLICY "card_operators_insert" ON public.card_operators
  FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_org_card_fees(organization_id));

DROP POLICY IF EXISTS "card_operators_update" ON public.card_operators;
CREATE POLICY "card_operators_update" ON public.card_operators
  FOR UPDATE TO authenticated
  USING (public.can_manage_org_card_fees(organization_id))
  WITH CHECK (public.can_manage_org_card_fees(organization_id));

DROP POLICY IF EXISTS "card_operators_delete" ON public.card_operators;
CREATE POLICY "card_operators_delete" ON public.card_operators
  FOR DELETE TO authenticated
  USING (public.can_manage_org_card_fees(organization_id));

-- Políticas: card_operator_fees
DROP POLICY IF EXISTS "card_operator_fees_select" ON public.card_operator_fees;
CREATE POLICY "card_operator_fees_select" ON public.card_operator_fees
  FOR SELECT TO authenticated
  USING (public.can_read_org_card_fees(organization_id));

DROP POLICY IF EXISTS "card_operator_fees_insert" ON public.card_operator_fees;
CREATE POLICY "card_operator_fees_insert" ON public.card_operator_fees
  FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_org_card_fees(organization_id));

DROP POLICY IF EXISTS "card_operator_fees_update" ON public.card_operator_fees;
CREATE POLICY "card_operator_fees_update" ON public.card_operator_fees
  FOR UPDATE TO authenticated
  USING (public.can_manage_org_card_fees(organization_id))
  WITH CHECK (public.can_manage_org_card_fees(organization_id));

DROP POLICY IF EXISTS "card_operator_fees_delete" ON public.card_operator_fees;
CREATE POLICY "card_operator_fees_delete" ON public.card_operator_fees
  FOR DELETE TO authenticated
  USING (public.can_manage_org_card_fees(organization_id));

-- Políticas: card_operator_fee_history (imutável: somente SELECT e INSERT)
DROP POLICY IF EXISTS "card_fee_history_select" ON public.card_operator_fee_history;
CREATE POLICY "card_fee_history_select" ON public.card_operator_fee_history
  FOR SELECT TO authenticated
  USING (public.can_read_org_card_fees(organization_id));

DROP POLICY IF EXISTS "card_fee_history_insert" ON public.card_operator_fee_history;
CREATE POLICY "card_fee_history_insert" ON public.card_operator_fee_history
  FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_org_card_fees(organization_id));

DROP POLICY IF EXISTS "card_fee_history_no_update" ON public.card_operator_fee_history;
CREATE POLICY "card_fee_history_no_update" ON public.card_operator_fee_history
  FOR UPDATE TO authenticated, anon
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS "card_fee_history_no_delete" ON public.card_operator_fee_history;
CREATE POLICY "card_fee_history_no_delete" ON public.card_operator_fee_history
  FOR DELETE TO authenticated, anon
  USING (false);

REVOKE UPDATE, DELETE ON public.card_operator_fee_history FROM anon, authenticated;

-- Políticas: organization_card_fee_settings
DROP POLICY IF EXISTS "org_card_fee_settings_select" ON public.organization_card_fee_settings;
CREATE POLICY "org_card_fee_settings_select" ON public.organization_card_fee_settings
  FOR SELECT TO authenticated
  USING (public.can_read_org_card_fees(organization_id));

DROP POLICY IF EXISTS "org_card_fee_settings_insert" ON public.organization_card_fee_settings;
CREATE POLICY "org_card_fee_settings_insert" ON public.organization_card_fee_settings
  FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_org_card_fees(organization_id));

DROP POLICY IF EXISTS "org_card_fee_settings_update" ON public.organization_card_fee_settings;
CREATE POLICY "org_card_fee_settings_update" ON public.organization_card_fee_settings
  FOR UPDATE TO authenticated
  USING (public.can_manage_org_card_fees(organization_id))
  WITH CHECK (public.can_manage_org_card_fees(organization_id));

-- Políticas: sale_card_fee_snapshots (imutável após gravação da venda)
DROP POLICY IF EXISTS "sale_card_fee_snapshots_select" ON public.sale_card_fee_snapshots;
CREATE POLICY "sale_card_fee_snapshots_select" ON public.sale_card_fee_snapshots
  FOR SELECT TO authenticated
  USING (public.can_read_org_card_fees(organization_id));

DROP POLICY IF EXISTS "sale_card_fee_snapshots_insert" ON public.sale_card_fee_snapshots;
CREATE POLICY "sale_card_fee_snapshots_insert" ON public.sale_card_fee_snapshots
  FOR INSERT TO authenticated
  WITH CHECK (public.can_read_org_card_fees(organization_id));

DROP POLICY IF EXISTS "sale_card_fee_snapshots_no_update" ON public.sale_card_fee_snapshots;
CREATE POLICY "sale_card_fee_snapshots_no_update" ON public.sale_card_fee_snapshots
  FOR UPDATE TO authenticated, anon
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS "sale_card_fee_snapshots_no_delete" ON public.sale_card_fee_snapshots;
CREATE POLICY "sale_card_fee_snapshots_no_delete" ON public.sale_card_fee_snapshots
  FOR DELETE TO authenticated, anon
  USING (false);

REVOKE UPDATE, DELETE ON public.sale_card_fee_snapshots FROM anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.card_operators TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.card_operator_fees TO authenticated;
GRANT SELECT, INSERT ON public.card_operator_fee_history TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.organization_card_fee_settings TO authenticated;
GRANT SELECT, INSERT ON public.sale_card_fee_snapshots TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_read_org_card_fees(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_manage_org_card_fees(UUID) TO authenticated;

COMMIT;
