-- Migration 00150: Corrige cálculo de último acesso das empresas e endurece record_user_screen_time

-- 1. Endurecer record_user_screen_time para evitar spoofing de user_id/org_id
CREATE OR REPLACE FUNCTION public.record_user_screen_time(
  p_seconds INT DEFAULT 0,
  p_user_id UUID DEFAULT NULL,
  p_org_id UUID DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_auth_uid UUID := auth.uid();
  v_uid UUID := COALESCE(v_auth_uid, p_user_id);
  v_secs BIGINT := GREATEST(0, COALESCE(p_seconds, 0));
  v_can_update_org BOOLEAN := FALSE;
BEGIN
  IF v_uid IS NOT NULL THEN
    INSERT INTO public.profiles (id, display_name, screen_time_seconds, last_access_at)
    VALUES (v_uid, 'Usuário', v_secs, NOW())
    ON CONFLICT (id) DO UPDATE
    SET
      screen_time_seconds = COALESCE(public.profiles.screen_time_seconds, 0) + v_secs,
      last_access_at = NOW();
  END IF;

  IF p_org_id IS NOT NULL THEN
    IF v_auth_uid IS NULL THEN
      v_can_update_org := TRUE;
    ELSE
      SELECT EXISTS (
        SELECT 1
        FROM public.organization_members om
        WHERE om.organization_id = p_org_id
          AND om.user_id = v_auth_uid
      ) INTO v_can_update_org;
    END IF;

    IF v_can_update_org THEN
      UPDATE public.organizations
      SET last_access_at = NOW()
      WHERE id = p_org_id;
    END IF;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.record_user_screen_time(INT, UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_user_screen_time(INT, UUID, UUID) TO authenticated;

-- 2. Corrigir admin_get_all_organizations para usar GREATEST entre todas as fontes de acesso
CREATE OR REPLACE FUNCTION public.admin_get_all_organizations()
RETURNS TABLE(
  id uuid,
  name text,
  slug text,
  is_active boolean,
  trial_ends_at timestamp with time zone,
  created_at timestamp with time zone,
  admin_email text,
  admin_name text,
  cnpj text,
  address text,
  responsible text,
  notes text,
  members_count bigint,
  modules text[],
  access_plan_id uuid,
  access_plan_name text,
  access_plan_description text,
  last_access_at timestamp with time zone,
  logged_users_count bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth', 'pg_temp'
AS $function$
BEGIN
  IF public.is_access_plan_manager() IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'Apenas o proprietário do sistema pode consultar empresas cadastradas.'
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    o.id,
    o.name,
    o.slug,
    o.is_active,
    o.trial_ends_at,
    o.created_at,
    COALESCE(o.admin_email, '')::text,
    COALESCE(o.admin_name, 'Administrador')::text,
    COALESCE(o.cnpj, '')::text,
    COALESCE(o.address, '')::text,
    COALESCE(o.responsible, '')::text,
    COALESCE(o.notes, '')::text,
    COUNT(DISTINCT om.user_id),
    COALESCE(array_agg(DISTINCT odm.module_code) FILTER (WHERE odm.module_code IS NOT NULL), '{}'),
    o.access_plan_id,
    ap.name,
    ap.description,
    NULLIF(
      GREATEST(
        COALESCE(o.last_access_at, '-infinity'::timestamptz),
        COALESCE(MAX(p.last_access_at), '-infinity'::timestamptz),
        COALESCE(MAX(uas.last_heartbeat), '-infinity'::timestamptz),
        COALESCE(MAX(u.last_sign_in_at), '-infinity'::timestamptz)
      ),
      '-infinity'::timestamptz
    ) AS last_access_at,
    COUNT(DISTINCT uas.user_id) FILTER (WHERE uas.last_heartbeat > (NOW() - INTERVAL '60 seconds')) AS logged_users_count
  FROM public.organizations o
  LEFT JOIN public.organization_members om ON om.organization_id = o.id
  LEFT JOIN public.profiles p ON p.id = om.user_id
  LEFT JOIN auth.users u ON u.id = om.user_id
  LEFT JOIN public.organization_dashboard_modules odm ON odm.organization_id = o.id
  LEFT JOIN public.access_plans ap ON ap.id = o.access_plan_id
  LEFT JOIN public.user_active_sessions uas ON uas.organization_id = o.id
  GROUP BY
    o.id, o.name, o.slug, o.is_active, o.trial_ends_at, o.created_at,
    o.admin_email, o.admin_name, o.cnpj, o.address, o.responsible, o.notes,
    o.access_plan_id, ap.name, ap.description, o.last_access_at
  ORDER BY o.created_at DESC;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_get_all_organizations() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_all_organizations() TO authenticated;
