-- 00145_delete_access_plan_min_three.sql
-- Permite remover planos cadastrados na tela "/admin/companies - Gerenciar planos de acesso"
-- e garante que a tela "/#planos" reflita exatamente a mesma quantidade e lista de planos cadastrados.
-- Caso existam empresas vinculadas ao plano removido, desvincula o access_plan_id (ON DELETE SET NULL)
-- preservando os módulos já concedidos à empresa.

DO $$
DECLARE
  v_constraint_name TEXT;
BEGIN
  SELECT tc.constraint_name
  INTO v_constraint_name
  FROM information_schema.table_constraints tc
  JOIN information_schema.key_column_usage kcu
    ON tc.constraint_name = kcu.constraint_name
   AND tc.table_schema = kcu.table_schema
  WHERE tc.table_schema = 'public'
    AND tc.table_name = 'organizations'
    AND tc.constraint_type = 'FOREIGN KEY'
    AND kcu.column_name = 'access_plan_id'
  LIMIT 1;

  IF v_constraint_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.organizations DROP CONSTRAINT %I', v_constraint_name);
  END IF;

  ALTER TABLE public.organizations
    ADD CONSTRAINT organizations_access_plan_id_fkey
    FOREIGN KEY (access_plan_id)
    REFERENCES public.access_plans(id)
    ON DELETE SET NULL;
EXCEPTION
  WHEN duplicate_object THEN
    NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_delete_access_plan(p_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_total_plans INTEGER;
BEGIN
  IF public.is_access_plan_manager() IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'Apenas o proprietário do sistema pode gerenciar planos.'
      USING ERRCODE = '42501';
  END IF;

  SELECT COUNT(*) INTO v_total_plans
  FROM public.access_plans
  WHERE COALESCE(description, '') NOT LIKE '[REMOVIDO]%';

  IF v_total_plans <= 1 THEN
    RAISE EXCEPTION 'O sistema deve manter pelo menos 1 plano cadastrado.'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.organizations
  SET access_plan_id = NULL,
      updated_at = NOW()
  WHERE access_plan_id = p_id;

  DELETE FROM public.access_plans
  WHERE id = p_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Plano não encontrado.'
      USING ERRCODE = 'P0002';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_delete_access_plan(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_access_plan(uuid) TO authenticated;

-- Listagem administrativa e pública com exatamente a mesma ordenação para /admin/companies e /#planos
-- Planos marcados com descrição iniciando com [REMOVIDO] são ocultados
CREATE OR REPLACE FUNCTION public.admin_list_access_plans()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF public.is_access_plan_manager() IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'Apenas o proprietário do sistema pode gerenciar planos.'
      USING ERRCODE = '42501';
  END IF;

  RETURN COALESCE(
    (
      SELECT jsonb_agg(to_jsonb(p) ORDER BY p.is_locked ASC, p.monthly_price ASC, p.name ASC)
      FROM public.access_plans p
      WHERE COALESCE(p.description, '') NOT LIKE '[REMOVIDO]%'
    ),
    '[]'::jsonb
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.public_list_access_plans()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN COALESCE(
    (
      SELECT jsonb_agg(to_jsonb(p) ORDER BY p.is_locked ASC, p.monthly_price ASC, p.name ASC)
      FROM public.access_plans p
      WHERE COALESCE(p.description, '') NOT LIKE '[REMOVIDO]%'
    ),
    '[]'::jsonb
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.public_list_access_plans() TO anon, authenticated;
