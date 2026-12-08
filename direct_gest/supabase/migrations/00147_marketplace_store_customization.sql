-- =============================================================================
-- MIGRATION: 00147_marketplace_store_customization.sql
-- DESCRIÇÃO:
--   1. Adiciona coluna marketplace_customization (JSONB) e garante logo_url na
--      tabela public.organizations para armazenar a identidade visual e textos
--      da loja virtual pública (/marketplace) de cada empresa.
--   2. Atualiza a RPC public.public_marketplace_get_store_info para retornar
--      logoUrl e customization da empresa para os visitantes da loja.
--   3. Cria as RPCs public.org_get_marketplace_customization e
--      public.org_save_marketplace_customization para leitura e gravação
--      na tela /settings/organization.
-- =============================================================================

BEGIN;

-- 1. Garantir colunas logo_url e marketplace_customization em public.organizations
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS logo_url TEXT,
  ADD COLUMN IF NOT EXISTS marketplace_customization JSONB NOT NULL DEFAULT '{}'::jsonb;

-- 2. Atualizar RPC pública public_marketplace_get_store_info para retornar customização da empresa
CREATE OR REPLACE FUNCTION public.public_marketplace_get_store_info(
  p_org_id UUID DEFAULT NULL,
  p_slug TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org RECORD;
  v_mp RECORD;
  v_online_enabled BOOLEAN := FALSE;
  v_public_key TEXT := '';
  v_customization JSONB := '{}'::jsonb;
  v_effective_logo TEXT := NULL;
BEGIN
  IF p_org_id IS NOT NULL THEN
    SELECT id, name, slug, logo_url, pdv_background_url, marketplace_customization
    INTO v_org
    FROM public.organizations
    WHERE id = p_org_id
      AND is_active = TRUE
    LIMIT 1;
  ELSIF p_slug IS NOT NULL AND btrim(p_slug) <> '' THEN
    SELECT id, name, slug, logo_url, pdv_background_url, marketplace_customization
    INTO v_org
    FROM public.organizations
    WHERE slug = btrim(p_slug)
      AND is_active = TRUE
    LIMIT 1;
  ELSE
    SELECT id, name, slug, logo_url, pdv_background_url, marketplace_customization
    INTO v_org
    FROM public.organizations
    WHERE is_active = TRUE
    ORDER BY created_at ASC
    LIMIT 1;
  END IF;

  IF v_org.id IS NULL THEN
    RETURN jsonb_build_object(
      'success', FALSE,
      'error', 'STORE_NOT_FOUND',
      'message', 'Loja não encontrada ou inativa.'
    );
  END IF;

  SELECT is_active, public_key, access_token
  INTO v_mp
  FROM public.organization_mercadopago_settings
  WHERE organization_id = v_org.id;

  IF v_mp IS NOT NULL AND v_mp.is_active = TRUE AND COALESCE(btrim(v_mp.access_token), '') <> '' THEN
    v_online_enabled := TRUE;
    v_public_key := COALESCE(v_mp.public_key, '');
  END IF;

  v_customization := COALESCE(v_org.marketplace_customization, '{}'::jsonb);
  v_effective_logo := COALESCE(
    NULLIF(btrim(v_customization->>'logoUrl'), ''),
    NULLIF(btrim(v_org.logo_url), ''),
    NULLIF(btrim(v_org.pdv_background_url), '')
  );

  RETURN jsonb_build_object(
    'success', TRUE,
    'organization', jsonb_build_object(
      'id', v_org.id,
      'name', v_org.name,
      'slug', v_org.slug,
      'logoUrl', v_effective_logo,
      'onlinePaymentEnabled', v_online_enabled,
      'mercadoPagoPublicKey', v_public_key,
      'customization', v_customization || jsonb_build_object('logoUrl', v_effective_logo)
    )
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.public_marketplace_get_store_info(UUID, TEXT) TO anon, authenticated;

-- 3. RPC para obter a customização do Marketplace da organização
CREATE OR REPLACE FUNCTION public.org_get_marketplace_customization(
  p_org_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org RECORD;
  v_customization JSONB;
  v_effective_logo TEXT;
BEGIN
  IF p_org_id IS NULL THEN
    RETURN jsonb_build_object('success', FALSE, 'message', 'Organização não informada.');
  END IF;

  SELECT id, name, slug, logo_url, pdv_background_url, marketplace_customization
  INTO v_org
  FROM public.organizations
  WHERE id = p_org_id
  LIMIT 1;

  IF v_org.id IS NULL THEN
    RETURN jsonb_build_object('success', FALSE, 'message', 'Empresa não encontrada.');
  END IF;

  v_customization := COALESCE(v_org.marketplace_customization, '{}'::jsonb);
  v_effective_logo := COALESCE(
    NULLIF(btrim(v_customization->>'logoUrl'), ''),
    NULLIF(btrim(v_org.logo_url), ''),
    NULLIF(btrim(v_org.pdv_background_url), '')
  );

  RETURN jsonb_build_object(
    'success', TRUE,
    'logoUrl', v_effective_logo,
    'customization', v_customization || jsonb_build_object('logoUrl', v_effective_logo)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.org_get_marketplace_customization(UUID) TO authenticated;

-- 4. RPC para salvar a customização do Marketplace da organização
CREATE OR REPLACE FUNCTION public.org_save_marketplace_customization(
  p_org_id UUID,
  p_customization JSONB,
  p_logo_url TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_has_permission BOOLEAN := FALSE;
  v_clean_customization JSONB := COALESCE(p_customization, '{}'::jsonb);
  v_logo TEXT;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('success', FALSE, 'message', 'Usuário não autenticado.');
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.organization_members om
    WHERE om.organization_id = p_org_id
      AND om.user_id = v_user_id
      AND COALESCE(om.is_active, TRUE) = TRUE
      AND (
        om.role IN ('owner', 'admin')
        OR 'MOD-07' = ANY(COALESCE(om.allowed_modules, ARRAY[]::TEXT[]))
        OR 'MOD-13' = ANY(COALESCE(om.allowed_modules, ARRAY[]::TEXT[]))
      )
  ) INTO v_has_permission;

  IF NOT v_has_permission THEN
    RETURN jsonb_build_object(
      'success', FALSE,
      'message', 'Você não possui permissão para alterar a customização do Marketplace desta empresa.'
    );
  END IF;

  v_logo := COALESCE(
    NULLIF(btrim(p_logo_url), ''),
    NULLIF(btrim(v_clean_customization->>'logoUrl'), '')
  );

  UPDATE public.organizations
  SET
    marketplace_customization = v_clean_customization,
    logo_url = COALESCE(v_logo, logo_url),
    updated_at = NOW()
  WHERE id = p_org_id;

  RETURN jsonb_build_object(
    'success', TRUE,
    'message', 'Customização do Marketplace salva com sucesso.',
    'customization', v_clean_customization
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.org_save_marketplace_customization(UUID, JSONB, TEXT) TO authenticated;

-- 5. Garantir tabela public.organization_mercadopago_settings e RPCs org_get_marketplace_mp_settings / org_save_marketplace_mp_settings
CREATE TABLE IF NOT EXISTS public.organization_mercadopago_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL UNIQUE REFERENCES public.organizations(id) ON DELETE CASCADE,
  access_token TEXT NOT NULL DEFAULT '',
  public_key TEXT NOT NULL DEFAULT '',
  webhook_secret TEXT NOT NULL DEFAULT '',
  account_id TEXT DEFAULT '',
  account_name TEXT DEFAULT '',
  account_email TEXT DEFAULT '',
  is_sandbox BOOLEAN NOT NULL DEFAULT false,
  notification_url TEXT NOT NULL DEFAULT 'https://controlesoft.vercel.app/api/mercadopago/marketplace-webhook',
  is_active BOOLEAN NOT NULL DEFAULT false,
  connection_verified BOOLEAN NOT NULL DEFAULT false,
  last_tested_at TIMESTAMPTZ,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_org_mp_settings_org_id
  ON public.organization_mercadopago_settings(organization_id);

ALTER TABLE public.organization_mercadopago_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins da empresa gerenciam config MP do Marketplace" ON public.organization_mercadopago_settings;
CREATE POLICY "Admins da empresa gerenciam config MP do Marketplace"
  ON public.organization_mercadopago_settings
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.organization_members om
      WHERE om.organization_id = organization_mercadopago_settings.organization_id
        AND om.user_id = auth.uid()
        AND COALESCE(om.is_active, TRUE) = TRUE
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.organization_members om
      WHERE om.organization_id = organization_mercadopago_settings.organization_id
        AND om.user_id = auth.uid()
        AND COALESCE(om.is_active, TRUE) = TRUE
    )
  );

GRANT ALL ON TABLE public.organization_mercadopago_settings TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.org_get_marketplace_mp_settings(
  p_org_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_cfg public.organization_mercadopago_settings%ROWTYPE;
  v_masked_token TEXT := '';
  v_has_token BOOLEAN := false;
BEGIN
  SELECT * INTO v_cfg
  FROM public.organization_mercadopago_settings
  WHERE organization_id = p_org_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'organizationId', p_org_id,
      'hasAccessToken', false,
      'maskedAccessToken', '',
      'publicKey', '',
      'hasWebhookSecret', false,
      'accountId', '',
      'accountName', '',
      'accountEmail', '',
      'isSandbox', false,
      'notificationUrl', 'https://controlesoft.vercel.app/api/mercadopago/marketplace-webhook',
      'isActive', false,
      'connectionVerified', false,
      'lastTestedAt', NULL
    );
  END IF;

  v_has_token := length(trim(COALESCE(v_cfg.access_token, ''))) > 10;
  IF v_has_token THEN
    v_masked_token := substring(v_cfg.access_token FROM 1 FOR 12)
      || '••••••••••••••••'
      || substring(v_cfg.access_token FROM GREATEST(1, length(v_cfg.access_token) - 5) FOR 6);
  END IF;

  RETURN jsonb_build_object(
    'id', v_cfg.id,
    'organizationId', v_cfg.organization_id,
    'hasAccessToken', v_has_token,
    'maskedAccessToken', v_masked_token,
    'publicKey', COALESCE(v_cfg.public_key, ''),
    'hasWebhookSecret', length(trim(COALESCE(v_cfg.webhook_secret, ''))) > 0,
    'accountId', COALESCE(v_cfg.account_id, ''),
    'accountName', COALESCE(v_cfg.account_name, ''),
    'accountEmail', COALESCE(v_cfg.account_email, ''),
    'isSandbox', v_cfg.is_sandbox,
    'notificationUrl', COALESCE(v_cfg.notification_url, 'https://controlesoft.vercel.app/api/mercadopago/marketplace-webhook'),
    'isActive', v_cfg.is_active,
    'connectionVerified', v_cfg.connection_verified,
    'lastTestedAt', v_cfg.last_tested_at,
    'updatedAt', v_cfg.updated_at
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.org_get_marketplace_mp_settings(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.org_save_marketplace_mp_settings(
  p_org_id UUID,
  p_access_token TEXT DEFAULT NULL,
  p_public_key TEXT DEFAULT '',
  p_webhook_secret TEXT DEFAULT NULL,
  p_account_id TEXT DEFAULT '',
  p_account_name TEXT DEFAULT '',
  p_account_email TEXT DEFAULT '',
  p_is_sandbox BOOLEAN DEFAULT false,
  p_notification_url TEXT DEFAULT 'https://controlesoft.vercel.app/api/mercadopago/marketplace-webhook',
  p_is_active BOOLEAN DEFAULT true,
  p_connection_verified BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_existing public.organization_mercadopago_settings%ROWTYPE;
  v_final_token TEXT;
  v_final_secret TEXT;
BEGIN
  SELECT * INTO v_existing
  FROM public.organization_mercadopago_settings
  WHERE organization_id = p_org_id;

  IF p_access_token IS NOT NULL AND trim(p_access_token) <> '' AND position('•' IN p_access_token) = 0 THEN
    v_final_token := trim(p_access_token);
  ELSE
    v_final_token := COALESCE(v_existing.access_token, '');
  END IF;

  IF p_webhook_secret IS NOT NULL AND trim(p_webhook_secret) <> '' AND position('•' IN p_webhook_secret) = 0 THEN
    v_final_secret := trim(p_webhook_secret);
  ELSE
    v_final_secret := COALESCE(v_existing.webhook_secret, '');
  END IF;

  IF v_existing.id IS NOT NULL THEN
    UPDATE public.organization_mercadopago_settings
    SET
      access_token = v_final_token,
      public_key = trim(COALESCE(p_public_key, '')),
      webhook_secret = v_final_secret,
      account_id = COALESCE(NULLIF(trim(COALESCE(p_account_id, '')), ''), account_id),
      account_name = COALESCE(NULLIF(trim(COALESCE(p_account_name, '')), ''), account_name),
      account_email = COALESCE(NULLIF(trim(COALESCE(p_account_email, '')), ''), account_email),
      is_sandbox = COALESCE(p_is_sandbox, false),
      notification_url = COALESCE(NULLIF(trim(COALESCE(p_notification_url, '')), ''), 'https://controlesoft.vercel.app/api/mercadopago/marketplace-webhook'),
      is_active = CASE WHEN length(v_final_token) > 10 THEN COALESCE(p_is_active, true) ELSE false END,
      connection_verified = CASE
        WHEN p_connection_verified THEN true
        WHEN v_final_token IS DISTINCT FROM v_existing.access_token THEN false
        ELSE v_existing.connection_verified
      END,
      last_tested_at = CASE WHEN p_connection_verified THEN NOW() ELSE v_existing.last_tested_at END,
      updated_by = auth.uid(),
      updated_at = NOW()
    WHERE id = v_existing.id;
  ELSE
    INSERT INTO public.organization_mercadopago_settings (
      organization_id,
      access_token,
      public_key,
      webhook_secret,
      account_id,
      account_name,
      account_email,
      is_sandbox,
      notification_url,
      is_active,
      connection_verified,
      last_tested_at,
      updated_by
    ) VALUES (
      p_org_id,
      v_final_token,
      trim(COALESCE(p_public_key, '')),
      v_final_secret,
      trim(COALESCE(p_account_id, '')),
      trim(COALESCE(p_account_name, '')),
      trim(COALESCE(p_account_email, '')),
      COALESCE(p_is_sandbox, false),
      COALESCE(NULLIF(trim(COALESCE(p_notification_url, '')), ''), 'https://controlesoft.vercel.app/api/mercadopago/marketplace-webhook'),
      CASE WHEN length(v_final_token) > 10 THEN COALESCE(p_is_active, true) ELSE false END,
      COALESCE(p_connection_verified, false),
      CASE WHEN p_connection_verified THEN NOW() ELSE NULL END,
      auth.uid()
    );
  END IF;

  RETURN public.org_get_marketplace_mp_settings(p_org_id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.org_save_marketplace_mp_settings(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, TEXT, BOOLEAN, BOOLEAN) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
