-- =============================================================================
-- MIGRATION: 00148_marketplace_custom_slug_rpc.sql
-- DESCRIÇÃO:
--   1. Garante colunas logo_url, marketplace_customization e marketplace_slug
--      em public.organizations (sem alterar organizations.slug interno).
--   2. Atualiza public_marketplace_get_store_info para buscar por
--      marketplace_slug OU slug (case-insensitive) e retornar o link ativo.
--   3. Atualiza org_save_marketplace_customization para permitir também superadmin.
--   4. Cria RPC SECURITY DEFINER public.org_update_marketplace_slug para validar e
--      salvar o link personalizado da loja (directgest.vercel.app/<slug>),
--      funcionando inclusive na organização de desenvolvimento.
-- =============================================================================

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS logo_url TEXT,
  ADD COLUMN IF NOT EXISTS marketplace_customization JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS marketplace_slug TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_organizations_marketplace_slug_unique
  ON public.organizations (LOWER(marketplace_slug))
  WHERE marketplace_slug IS NOT NULL AND btrim(marketplace_slug) <> '';

-- Atualiza public_marketplace_get_store_info com busca por marketplace_slug ou slug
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
  v_effective_slug TEXT := NULL;
BEGIN
  IF p_org_id IS NOT NULL THEN
    SELECT id, name, slug, marketplace_slug, logo_url, pdv_background_url, marketplace_customization
    INTO v_org
    FROM public.organizations
    WHERE id = p_org_id
      AND is_active = TRUE
    LIMIT 1;
  ELSIF p_slug IS NOT NULL AND btrim(p_slug) <> '' THEN
    SELECT id, name, slug, marketplace_slug, logo_url, pdv_background_url, marketplace_customization
    INTO v_org
    FROM public.organizations
    WHERE (
      LOWER(COALESCE(marketplace_slug, '')) = LOWER(btrim(p_slug))
      OR LOWER(COALESCE(slug, '')) = LOWER(btrim(p_slug))
    )
      AND is_active = TRUE
    ORDER BY
      CASE WHEN LOWER(COALESCE(marketplace_slug, '')) = LOWER(btrim(p_slug)) THEN 0 ELSE 1 END
    LIMIT 1;
  ELSE
    SELECT id, name, slug, marketplace_slug, logo_url, pdv_background_url, marketplace_customization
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
  v_effective_slug := COALESCE(
    NULLIF(btrim(v_org.marketplace_slug), ''),
    NULLIF(btrim(v_org.slug), '')
  );

  RETURN jsonb_build_object(
    'success', TRUE,
    'organization', jsonb_build_object(
      'id', v_org.id,
      'name', v_org.name,
      'slug', v_effective_slug,
      'logoUrl', v_effective_logo,
      'onlinePaymentEnabled', v_online_enabled,
      'mercadoPagoPublicKey', v_public_key,
      'customization', v_customization || jsonb_build_object('logoUrl', v_effective_logo)
    )
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.public_marketplace_get_store_info(UUID, TEXT) TO anon, authenticated;

-- Atualiza org_save_marketplace_customization para incluir superadmin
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

  SELECT (
    public.is_system_superadmin(v_user_id)
    OR EXISTS (
      SELECT 1
      FROM public.organization_members om
      WHERE om.organization_id = p_org_id
        AND om.user_id = v_user_id
        AND om.role IN ('owner', 'admin')
    )
    OR EXISTS (
      SELECT 1
      FROM public.organization_member_dashboard_modules pm
      WHERE pm.organization_id = p_org_id
        AND pm.user_id = v_user_id
        AND pm.module_code IN ('MOD-07', 'MOD-13')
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

-- Cria RPC para atualizar o marketplace_slug personalizado da loja (sem mexer no slug interno)
CREATE OR REPLACE FUNCTION public.org_update_marketplace_slug(
  p_org_id UUID,
  p_slug TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_has_permission BOOLEAN := FALSE;
  v_slug TEXT := LOWER(btrim(COALESCE(p_slug, '')));
  v_conflict_id UUID;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('success', FALSE, 'message', 'Usuário não autenticado.');
  END IF;

  IF p_org_id IS NULL THEN
    RETURN jsonb_build_object('success', FALSE, 'message', 'Organização não informada.');
  END IF;

  IF length(v_slug) < 3 OR length(v_slug) > 60 OR v_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' THEN
    RETURN jsonb_build_object(
      'success', FALSE,
      'message', 'Nome da loja inválido. Use entre 3 e 60 caracteres (letras minúsculas, números e hífen).'
    );
  END IF;

  SELECT (
    public.is_system_superadmin(v_user_id)
    OR EXISTS (
      SELECT 1
      FROM public.organization_members om
      WHERE om.organization_id = p_org_id
        AND om.user_id = v_user_id
        AND om.role IN ('owner', 'admin')
    )
    OR EXISTS (
      SELECT 1
      FROM public.organization_member_dashboard_modules pm
      WHERE pm.organization_id = p_org_id
        AND pm.user_id = v_user_id
        AND pm.module_code IN ('MOD-07', 'MOD-13')
    )
  ) INTO v_has_permission;

  IF NOT v_has_permission THEN
    RETURN jsonb_build_object(
      'success', FALSE,
      'message', 'Você não possui permissão para alterar o link da loja desta empresa.'
    );
  END IF;

  SELECT id INTO v_conflict_id
  FROM public.organizations
  WHERE (
    LOWER(COALESCE(marketplace_slug, '')) = v_slug
    OR LOWER(COALESCE(slug, '')) = v_slug
  )
    AND id <> p_org_id
  LIMIT 1;

  IF v_conflict_id IS NOT NULL THEN
    RETURN jsonb_build_object(
      'success', FALSE,
      'code', 'SLUG_TAKEN',
      'message', 'Este nome já está em uso por outra loja. Escolha outro nome.'
    );
  END IF;

  UPDATE public.organizations
  SET
    marketplace_slug = v_slug,
    updated_at = NOW()
  WHERE id = p_org_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', FALSE, 'message', 'Empresa não encontrada.');
  END IF;

  RETURN jsonb_build_object(
    'success', TRUE,
    'slug', v_slug,
    'message', 'Link da loja salvo com sucesso!'
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.org_update_marketplace_slug(UUID, TEXT) TO authenticated;

NOTIFY pgrst, 'reload schema';
