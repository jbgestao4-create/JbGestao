-- 00146_add_marketplace_plan_permission.sql
-- Acrescenta a permissão de Marketplace (MOD-13 e sub-recursos MOD-13_STORE, MOD-13_ORDERS, MOD-13_MERCADOPAGO)
-- na parte de Recursos do Plano, garantindo que empresas com o plano contendo Marketplace possam utilizá-lo.

-- 1. Garante que MOD-13 exista no enum dashboard_module_code
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_enum e ON t.oid = e.enumtypid
    WHERE t.typname = 'dashboard_module_code' AND e.enumlabel = 'MOD-13'
  ) THEN
    ALTER TYPE public.dashboard_module_code ADD VALUE IF NOT EXISTS 'MOD-13';
  END IF;
END;
$$;

-- 2. Acrescenta MOD-13 e seus sub-recursos nos planos Completos padrão (0003 e 0004)
UPDATE public.access_plans
SET module_codes = (
  SELECT ARRAY(
    SELECT DISTINCT unnest(
      module_codes || ARRAY['MOD-13', 'MOD-13_STORE', 'MOD-13_ORDERS', 'MOD-13_MERCADOPAGO']
    )
  )
),
updated_at = NOW()
WHERE id IN (
  '00000000-0000-4000-8000-000000000003',
  '00000000-0000-4000-8000-000000000004'
);

-- 3. Propaga a permissão MOD-13 para as empresas que já estão vinculadas a planos que possuem MOD-13
INSERT INTO public.organization_dashboard_modules (organization_id, module_code)
SELECT o.id, m.code
FROM public.organizations o
JOIN public.access_plans ap ON ap.id = o.access_plan_id
CROSS JOIN unnest(ARRAY['MOD-13', 'MOD-13_STORE', 'MOD-13_ORDERS', 'MOD-13_MERCADOPAGO']) AS m(code)
WHERE 'MOD-13' = ANY(ap.module_codes)
ON CONFLICT DO NOTHING;

-- 4. Função auxiliar que verifica se a empresa possui a permissão de Marketplace liberada no plano
CREATE OR REPLACE FUNCTION public.organization_has_marketplace_permission(p_org_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_has_restrictions BOOLEAN;
BEGIN
  IF p_org_id IS NULL THEN
    RETURN FALSE;
  END IF;

  -- Verifica se a organização possui módulos configurados na tabela organization_dashboard_modules
  SELECT EXISTS (
    SELECT 1 FROM public.organization_dashboard_modules
    WHERE organization_id = p_org_id
  ) INTO v_has_restrictions;

  -- Se não houver restrição alguma cadastrada (legado), permite por padrão
  IF NOT v_has_restrictions THEN
    RETURN TRUE;
  END IF;

  RETURN EXISTS (
    SELECT 1 FROM public.organization_dashboard_modules
    WHERE organization_id = p_org_id
      AND (module_code = 'MOD-13' OR module_code LIKE 'MOD-13_%')
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.organization_has_marketplace_permission(UUID) TO anon, authenticated, service_role;

-- 5. Atualiza can_access_organization_marketplace para exigir que a empresa tenha o plano com Marketplace (ou seja Proprietário do Sistema)
CREATE OR REPLACE FUNCTION public.can_access_organization_marketplace(p_org_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_role public.organization_role;
  v_is_sys_owner BOOLEAN := false;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN FALSE;
  END IF;

  BEGIN
    v_is_sys_owner := public.is_system_owner(auth.uid());
  EXCEPTION WHEN OTHERS THEN
    v_is_sys_owner := false;
  END;

  IF v_is_sys_owner THEN
    RETURN TRUE;
  END IF;

  IF NOT public.is_org_member(p_org_id, auth.uid()) THEN
    RETURN FALSE;
  END IF;

  -- Verifica se o plano/recursos da empresa possui o Marketplace habilitado
  IF NOT public.organization_has_marketplace_permission(p_org_id) THEN
    RETURN FALSE;
  END IF;

  v_role := public.get_user_organization_role(p_org_id, auth.uid());
  IF v_role IN ('owner', 'admin') THEN
    RETURN TRUE;
  END IF;

  RETURN EXISTS (
    SELECT 1 FROM public.organization_member_dashboard_modules pm
    WHERE pm.organization_id = p_org_id
      AND pm.user_id = auth.uid()
      AND pm.module_code IN ('MOD-13', 'MOD-01', 'MOD-02')
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.can_access_organization_marketplace(UUID) TO authenticated;
