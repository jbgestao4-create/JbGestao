-- =============================================================================
-- MIGRATION: 00150_site_plan_signup_setting.sql
-- DESCRIÇÃO:
--   Adiciona configuração global 'site_plan_signup' em public.system_settings
--   (padrão: desabilitado) com leitura pública (anon/authenticated) para
--   controlar se o cadastro/compra online de planos no site está habilitado.
-- =============================================================================

INSERT INTO public.system_settings (key, value, updated_at)
VALUES (
  'site_plan_signup',
  jsonb_build_object('enabled', false, 'updated_at', NOW()),
  NOW()
)
ON CONFLICT (key) DO NOTHING;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'system_settings'
      AND policyname = 'system_settings_select_site_plan_signup_public'
  ) THEN
    CREATE POLICY "system_settings_select_site_plan_signup_public"
      ON public.system_settings
      FOR SELECT
      TO public
      USING (key = 'site_plan_signup'::text);
  END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';
