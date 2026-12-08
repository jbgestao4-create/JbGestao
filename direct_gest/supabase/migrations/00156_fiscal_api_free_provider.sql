-- 00156_fiscal_api_free_provider.sql
-- Adiciona o provedor gratuito 'consulta_danfe' (consultadanfe.com) nas configurações globais de API fiscal.

ALTER TABLE public.fiscal_api_settings
  DROP CONSTRAINT IF EXISTS fiscal_api_settings_provider_check;

ALTER TABLE public.fiscal_api_settings
  ADD CONSTRAINT fiscal_api_settings_provider_check
  CHECK (provider IN ('focus_nfe', 'nfe_io', 'fiscal_api', 'consulta_danfe'));

CREATE OR REPLACE FUNCTION public.admin_save_fiscal_api_settings(
  p_provider TEXT,
  p_api_token TEXT,
  p_api_url TEXT DEFAULT '',
  p_is_active BOOLEAN DEFAULT true
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_id UUID;
  v_provider TEXT := lower(trim(COALESCE(p_provider, 'focus_nfe')));
  v_token TEXT := trim(COALESCE(p_api_token, ''));
  v_url TEXT := trim(COALESCE(p_api_url, ''));
  v_active BOOLEAN := COALESCE(p_is_active, true);
  v_row public.fiscal_api_settings%ROWTYPE;
BEGIN
  IF public.is_access_plan_manager() IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'Acesso negado: apenas o proprietário da plataforma pode salvar credenciais fiscais.'
      USING ERRCODE = '42501';
  END IF;

  IF v_provider NOT IN ('focus_nfe', 'nfe_io', 'fiscal_api', 'consulta_danfe') THEN
    RAISE EXCEPTION 'Provedor fiscal inválido: %', v_provider
      USING ERRCODE = '22023';
  END IF;

  SELECT id INTO v_id
  FROM public.fiscal_api_settings
  ORDER BY updated_at DESC
  LIMIT 1;

  IF v_id IS NOT NULL THEN
    UPDATE public.fiscal_api_settings
    SET
      provider = v_provider,
      api_token = v_token,
      api_url = v_url,
      is_active = v_active,
      updated_at = NOW(),
      updated_by = auth.uid()
    WHERE id = v_id
    RETURNING * INTO v_row;
  ELSE
    INSERT INTO public.fiscal_api_settings (
      provider,
      api_token,
      api_url,
      is_active,
      updated_at,
      updated_by
    ) VALUES (
      v_provider,
      v_token,
      v_url,
      v_active,
      NOW(),
      auth.uid()
    )
    RETURNING * INTO v_row;
  END IF;

  RETURN jsonb_build_object(
    'id', v_row.id,
    'provider', v_row.provider,
    'api_token', v_row.api_token,
    'api_url', v_row.api_url,
    'is_active', v_row.is_active,
    'updated_at', v_row.updated_at
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_save_fiscal_api_settings(TEXT, TEXT, TEXT, BOOLEAN) TO authenticated;

NOTIFY pgrst, 'reload schema';
