-- =============================================================================
-- MIGRATION: 00151_sync_access_plan_modules_to_orgs.sql
-- DESCRIÇÃO:
--   1. Atualiza admin_save_access_plan para propagar automaticamente as
--      alterações de module_codes para todas as empresas vinculadas ao plano
--      (public.organization_dashboard_modules).
--   2. Sincroniza imediatamente todas as empresas que possuem access_plan_id
--      com os módulos faltantes de seu plano atual (ex.: MOD-01_PDV).
--   3. Garante publicação Realtime em public.organization_dashboard_modules
--      para atualização instantânea das permissões nos clientes logados.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.admin_save_access_plan(
  p_id uuid,
  p_name text,
  p_description text,
  p_module_codes text[],
  p_is_active boolean,
  p_monthly_price numeric DEFAULT NULL::numeric
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
DECLARE
  saved_plan public.access_plans;
  v_clean_codes text[] := COALESCE(p_module_codes, ARRAY[]::text[]);
  v_org_id uuid;
BEGIN
  IF public.is_access_plan_manager() IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'Apenas o proprietário do sistema pode gerenciar planos.'
      USING ERRCODE = '42501';
  END IF;

  IF p_name IS NULL OR char_length(btrim(p_name)) NOT BETWEEN 2 AND 100 THEN
    RAISE EXCEPTION 'O nome do plano deve ter entre 2 e 100 caracteres.'
      USING ERRCODE = '22023';
  END IF;
  IF p_description IS NOT NULL AND char_length(p_description) > 500 THEN
    RAISE EXCEPTION 'A descrição do plano não pode ultrapassar 500 caracteres.'
      USING ERRCODE = '22023';
  END IF;
  IF p_monthly_price IS NOT NULL AND (p_monthly_price < 0 OR p_monthly_price > 99999999) THEN
    RAISE EXCEPTION 'Valor mensal do plano inválido.'
      USING ERRCODE = '22023';
  END IF;

  IF p_id IS NULL THEN
    INSERT INTO public.access_plans (name, description, module_codes, is_active, monthly_price)
    VALUES (
      btrim(p_name),
      COALESCE(p_description, ''),
      v_clean_codes,
      COALESCE(p_is_active, false),
      COALESCE(p_monthly_price, 149.90)
    )
    RETURNING * INTO saved_plan;
  ELSE
    UPDATE public.access_plans
    SET name = btrim(p_name),
        description = COALESCE(p_description, ''),
        module_codes = v_clean_codes,
        is_active = CASE WHEN is_locked THEN false ELSE COALESCE(p_is_active, false) END,
        monthly_price = COALESCE(p_monthly_price, monthly_price),
        updated_at = now()
    WHERE id = p_id AND NOT is_locked
    RETURNING * INTO saved_plan;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Plano não encontrado ou protegido contra alterações.'
        USING ERRCODE = '42501';
    END IF;

    -- Propaga os módulos atualizados do plano para todas as empresas vinculadas a este plano
    FOR v_org_id IN
      SELECT o.id FROM public.organizations o WHERE o.access_plan_id = saved_plan.id
    LOOP
      DELETE FROM public.organization_dashboard_modules odm
      WHERE odm.organization_id = v_org_id
        AND NOT (odm.module_code = ANY(v_clean_codes));

      IF array_length(v_clean_codes, 1) IS NOT NULL THEN
        INSERT INTO public.organization_dashboard_modules (organization_id, module_code)
        SELECT v_org_id, unnest(v_clean_codes)
        ON CONFLICT DO NOTHING;
      END IF;
    END LOOP;
  END IF;

  RETURN to_jsonb(saved_plan);
END;
$function$;

-- Backfill imediato: garante que todas as empresas vinculadas a um plano possuam todos os módulos do seu plano
INSERT INTO public.organization_dashboard_modules (organization_id, module_code)
SELECT o.id, m.code
FROM public.organizations o
JOIN public.access_plans ap ON ap.id = o.access_plan_id
CROSS JOIN LATERAL unnest(COALESCE(ap.module_codes, ARRAY[]::text[])) AS m(code)
WHERE ap.module_codes IS NOT NULL
ON CONFLICT DO NOTHING;

-- Habilita Realtime em organization_dashboard_modules (se ainda não estiver na publicação)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'organization_dashboard_modules'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.organization_dashboard_modules;
  END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';
