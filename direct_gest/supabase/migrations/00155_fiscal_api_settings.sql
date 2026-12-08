-- 00155_fiscal_api_settings.sql
-- Configuração global da integração com provedor fiscal (NF-e por chave de 44 dígitos).
-- Gerenciada exclusivamente pelo perfil proprietário/desenvolvedor em /admin/system-settings
-- e disponibilizada para todos os cadastros (empresas) da plataforma via backend (/api/nfe/consult).

CREATE TABLE IF NOT EXISTS public.fiscal_api_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider TEXT NOT NULL DEFAULT 'focus_nfe' CHECK (provider IN ('focus_nfe', 'nfe_io', 'fiscal_api')),
  api_token TEXT NOT NULL DEFAULT '',
  api_url TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

ALTER TABLE public.fiscal_api_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Owner manages fiscal_api_settings" ON public.fiscal_api_settings;
CREATE POLICY "Owner manages fiscal_api_settings"
  ON public.fiscal_api_settings
  FOR ALL
  TO authenticated
  USING (public.is_access_plan_manager())
  WITH CHECK (public.is_access_plan_manager());

GRANT ALL ON TABLE public.fiscal_api_settings TO authenticated, service_role;

-- 1. RPC Administrativa: Leitura completa pelo proprietário da plataforma
CREATE OR REPLACE FUNCTION public.admin_get_fiscal_api_settings()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  cfg public.fiscal_api_settings%ROWTYPE;
BEGIN
  IF public.is_access_plan_manager() IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'Acesso negado: apenas o proprietário da plataforma pode gerenciar credenciais fiscais.'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO cfg
  FROM public.fiscal_api_settings
  ORDER BY updated_at DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'provider', 'focus_nfe',
      'api_token', '',
      'api_url', '',
      'is_active', true
    );
  END IF;

  RETURN jsonb_build_object(
    'id', cfg.id,
    'provider', cfg.provider,
    'api_token', cfg.api_token,
    'api_url', cfg.api_url,
    'is_active', cfg.is_active,
    'updated_at', cfg.updated_at
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_get_fiscal_api_settings() TO authenticated;

-- 2. RPC Administrativa: Salvar configurações pelo proprietário da plataforma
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

  IF v_provider NOT IN ('focus_nfe', 'nfe_io', 'fiscal_api') THEN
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

-- 3. RPC de Servidor: Leitura pelo backend (/api/nfe/consult) para qualquer cadastro autenticado
CREATE OR REPLACE FUNCTION public.server_get_fiscal_api_settings()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  cfg public.fiscal_api_settings%ROWTYPE;
BEGIN
  SELECT * INTO cfg
  FROM public.fiscal_api_settings
  ORDER BY updated_at DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'provider', 'focus_nfe',
      'api_token', '',
      'api_url', '',
      'is_active', false
    );
  END IF;

  RETURN jsonb_build_object(
    'provider', cfg.provider,
    'api_token', cfg.api_token,
    'api_url', cfg.api_url,
    'is_active', cfg.is_active
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.server_get_fiscal_api_settings() TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
