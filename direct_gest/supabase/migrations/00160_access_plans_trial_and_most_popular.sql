-- =============================================================================
-- MIGRATION: 00160_access_plans_trial_and_most_popular.sql
-- DESCRIÇÃO:
--   1. Adiciona às configurações dos planos de acesso (public.access_plans):
--      - has_free_trial (BOOLEAN): indica se o plano oferece período teste grátis
--      - free_trial_days (INTEGER): quantidade de dias do período teste grátis (0 se desativado)
--      - is_most_popular (BOOLEAN): flag de destaque "Mais escolhido pelas empresas"
--   2. Garante por índice único parcial que SOMENTE UM plano ativo (não removido)
--      possa estar marcado como is_most_popular = TRUE.
--   3. Atualiza admin_save_access_plan para validar e salvar esses campos
--      (bloqueando marcar outro plano como "Mais escolhido" se já houver um).
--   4. Atualiza public_register_company_with_admin e public_register_company_trial_plan
--      para respeitar has_free_trial e free_trial_days configurados no plano.
-- =============================================================================

-- 1. Colunas em public.access_plans
ALTER TABLE public.access_plans
  ADD COLUMN IF NOT EXISTS has_free_trial BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE public.access_plans
  ADD COLUMN IF NOT EXISTS free_trial_days INTEGER NOT NULL DEFAULT 30;

ALTER TABLE public.access_plans
  ADD COLUMN IF NOT EXISTS is_most_popular BOOLEAN NOT NULL DEFAULT FALSE;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'access_plans_free_trial_days_check'
      AND conrelid = 'public.access_plans'::regclass
  ) THEN
    ALTER TABLE public.access_plans
      ADD CONSTRAINT access_plans_free_trial_days_check
      CHECK (
        (has_free_trial = FALSE AND free_trial_days = 0)
        OR (has_free_trial = TRUE AND free_trial_days BETWEEN 1 AND 365)
      );
  END IF;
END;
$$;

-- Garante que apenas um plano padrão comece marcado como "Mais escolhido" (Completo) caso nenhum esteja marcado
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.access_plans
    WHERE is_most_popular = TRUE
      AND COALESCE(description, '') NOT LIKE '[REMOVIDO]%'
  ) THEN
    UPDATE public.access_plans
    SET is_most_popular = TRUE,
        updated_at = NOW()
    WHERE id = '00000000-0000-4000-8000-000000000002'
      AND COALESCE(description, '') NOT LIKE '[REMOVIDO]%';
  END IF;
END;
$$;

-- 2. Índice único parcial: somente UM plano (não removido) pode ter is_most_popular = TRUE
CREATE UNIQUE INDEX IF NOT EXISTS uq_access_plans_single_most_popular
  ON public.access_plans ((true))
  WHERE is_most_popular = TRUE
    AND COALESCE(description, '') NOT LIKE '[REMOVIDO]%';

-- 3. Remove assinatura antiga de 6 parâmetros para evitar ambiguidade de overload no PostgREST
DROP FUNCTION IF EXISTS public.admin_save_access_plan(uuid, text, text, text[], boolean, numeric);

CREATE OR REPLACE FUNCTION public.admin_save_access_plan(
  p_id uuid,
  p_name text,
  p_description text,
  p_module_codes text[],
  p_is_active boolean,
  p_monthly_price numeric DEFAULT NULL::numeric,
  p_has_free_trial boolean DEFAULT TRUE,
  p_free_trial_days integer DEFAULT 30,
  p_is_most_popular boolean DEFAULT FALSE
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
  v_has_free_trial boolean := COALESCE(p_has_free_trial, TRUE);
  v_free_trial_days integer := CASE
    WHEN COALESCE(p_has_free_trial, TRUE) THEN COALESCE(p_free_trial_days, 30)
    ELSE 0
  END;
  v_is_most_popular boolean := COALESCE(p_is_most_popular, FALSE);
  v_existing_popular_name text;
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

  IF v_has_free_trial AND (v_free_trial_days < 1 OR v_free_trial_days > 365) THEN
    RAISE EXCEPTION 'Informe uma quantidade válida de dias para o período de teste grátis (1 a 365 dias).'
      USING ERRCODE = '22023';
  END IF;

  -- Se o plano estiver sendo marcado como [REMOVIDO], limpa a flag de mais escolhido
  IF COALESCE(p_description, '') LIKE '[REMOVIDO]%' THEN
    v_is_most_popular := FALSE;
  END IF;

  -- Regra estrita: SOMENTE UM plano pode estar marcado como "Mais escolhido"
  IF v_is_most_popular THEN
    SELECT ap.name
    INTO v_existing_popular_name
    FROM public.access_plans ap
    WHERE ap.is_most_popular = TRUE
      AND COALESCE(ap.description, '') NOT LIKE '[REMOVIDO]%'
      AND (p_id IS NULL OR ap.id <> p_id)
    LIMIT 1;

    IF v_existing_popular_name IS NOT NULL THEN
      RAISE EXCEPTION 'O plano "%" já está marcado como "Mais escolhido". Desmarque-o primeiro para selecionar outro plano.', v_existing_popular_name
        USING ERRCODE = '23505';
    END IF;
  END IF;

  IF p_id IS NULL THEN
    INSERT INTO public.access_plans (
      name,
      description,
      module_codes,
      is_active,
      monthly_price,
      has_free_trial,
      free_trial_days,
      is_most_popular
    )
    VALUES (
      btrim(p_name),
      COALESCE(p_description, ''),
      v_clean_codes,
      COALESCE(p_is_active, false),
      COALESCE(p_monthly_price, 149.90),
      v_has_free_trial,
      v_free_trial_days,
      v_is_most_popular
    )
    RETURNING * INTO saved_plan;
  ELSE
    UPDATE public.access_plans
    SET name = btrim(p_name),
        description = COALESCE(p_description, ''),
        module_codes = v_clean_codes,
        is_active = CASE WHEN is_locked THEN false ELSE COALESCE(p_is_active, false) END,
        monthly_price = COALESCE(p_monthly_price, monthly_price),
        has_free_trial = v_has_free_trial,
        free_trial_days = v_free_trial_days,
        is_most_popular = v_is_most_popular,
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

REVOKE ALL ON FUNCTION public.admin_save_access_plan(uuid, text, text, text[], boolean, numeric, boolean, integer, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_save_access_plan(uuid, text, text, text[], boolean, numeric, boolean, integer, boolean) TO authenticated;

-- 4. Atualiza public_register_company_with_admin para respeitar has_free_trial / free_trial_days do plano
CREATE OR REPLACE FUNCTION public.public_register_company_with_admin(
  p_org_name TEXT,
  p_org_slug TEXT,
  p_admin_name TEXT,
  p_admin_email TEXT,
  p_admin_password TEXT,
  p_modules TEXT[] DEFAULT ARRAY[]::TEXT[],
  p_trial_days INTEGER DEFAULT NULL,
  p_cnpj TEXT DEFAULT NULL,
  p_responsible_name TEXT DEFAULT NULL,
  p_whatsapp TEXT DEFAULT NULL,
  p_address_street TEXT DEFAULT NULL,
  p_address_number TEXT DEFAULT NULL,
  p_address_postal_code TEXT DEFAULT NULL,
  p_notes TEXT DEFAULT NULL,
  p_plan_id UUID DEFAULT NULL
)
RETURNS JSONB
SECURITY DEFINER
SET search_path = public, auth, extensions, pg_temp
LANGUAGE plpgsql
AS $$
DECLARE
  new_org_id UUID;
  target_user_id UUID;
  clean_email TEXT;
  clean_name TEXT;
  clean_slug TEXT;
  encrypted_pw TEXT;
  mod_code TEXT;
  orcafacil_mod_id UUID;
  v_trial_ends_at TIMESTAMPTZ;
  v_effective_trial_days INTEGER;
  v_has_trial BOOLEAN;
  v_plan public.access_plans%ROWTYPE;
  v_contract_number TEXT;
BEGIN
  clean_email := lower(trim(p_admin_email));
  clean_name := trim(p_admin_name);
  clean_slug := lower(trim(p_org_slug));

  IF clean_email IS NULL OR clean_email = '' OR clean_email NOT LIKE '%@%.%' THEN
    RAISE EXCEPTION 'Informe um endereço de e-mail válido para o administrador.';
  END IF;

  IF clean_email IN (
    'adm@adm.com',
    'admin@adm.com',
    'proprietario@jbsoftware.com.br',
    'owner@jbsoftware.com.br',
    'bryan@administrador.com',
    'bryanmendes968@gmail.com'
  ) THEN
    RAISE EXCEPTION 'Este endereço de e-mail é reservado pela administração da plataforma.';
  END IF;

  IF clean_name IS NULL OR clean_name = '' THEN
    clean_name := 'Administrador';
  END IF;

  IF clean_slug IS NULL OR clean_slug = '' THEN
    clean_slug := 'empresa-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
  END IF;

  IF EXISTS (SELECT 1 FROM public.organizations WHERE slug = clean_slug) THEN
    clean_slug := clean_slug || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 4);
  END IF;

  -- Carrega plano selecionado (se informado)
  IF p_plan_id IS NOT NULL THEN
    SELECT * INTO v_plan FROM public.access_plans WHERE id = p_plan_id;
  END IF;

  -- Calcula o período de teste respeitando a configuração do plano (ou p_trial_days explícito)
  IF v_plan.id IS NOT NULL THEN
    IF COALESCE(v_plan.has_free_trial, FALSE) = TRUE AND COALESCE(v_plan.free_trial_days, 0) > 0 THEN
      v_effective_trial_days := v_plan.free_trial_days;
    ELSE
      v_effective_trial_days := 0;
    END IF;
  ELSE
    v_effective_trial_days := GREATEST(COALESCE(p_trial_days, 30), 0);
  END IF;

  v_has_trial := v_effective_trial_days > 0;
  IF v_has_trial THEN
    v_trial_ends_at := NOW() + (v_effective_trial_days || ' days')::INTERVAL;
  ELSE
    v_trial_ends_at := NULL;
  END IF;

  INSERT INTO public.organizations (
    name,
    slug,
    is_active,
    trial_ends_at,
    cnpj,
    responsible_name,
    whatsapp,
    email_contact,
    address_street,
    address_number,
    address_postal_code,
    notes,
    admin_email,
    admin_name,
    access_plan_id
  )
  VALUES (
    trim(p_org_name),
    clean_slug,
    TRUE,
    v_trial_ends_at,
    NULLIF(trim(COALESCE(p_cnpj, '')), ''),
    COALESCE(NULLIF(trim(p_responsible_name), ''), clean_name),
    NULLIF(trim(COALESCE(p_whatsapp, '')), ''),
    clean_email,
    NULLIF(trim(COALESCE(p_address_street, '')), ''),
    NULLIF(trim(COALESCE(p_address_number, '')), ''),
    NULLIF(trim(COALESCE(p_address_postal_code, '')), ''),
    NULLIF(trim(COALESCE(p_notes, '')), ''),
    clean_email,
    clean_name,
    v_plan.id
  )
  RETURNING id INTO new_org_id;

  SELECT id INTO target_user_id FROM auth.users WHERE lower(email) = clean_email LIMIT 1;

  IF target_user_id IS NULL THEN
    target_user_id := gen_random_uuid();
    encrypted_pw := crypt(trim(p_admin_password), gen_salt('bf', 10));

    INSERT INTO auth.users (
      id,
      instance_id,
      email,
      encrypted_password,
      email_confirmed_at,
      raw_app_meta_data,
      raw_user_meta_data,
      created_at,
      updated_at,
      role,
      aud
    ) VALUES (
      target_user_id,
      '00000000-0000-0000-0000-000000000000',
      clean_email,
      encrypted_pw,
      NOW(),
      jsonb_build_object('provider', 'email', 'providers', array['email']),
      jsonb_build_object('display_name', clean_name, 'phone', p_whatsapp),
      NOW(),
      NOW(),
      'authenticated',
      'authenticated'
    );

    INSERT INTO auth.identities (
      id,
      user_id,
      identity_data,
      provider,
      provider_id,
      last_sign_in_at,
      created_at,
      updated_at
    ) VALUES (
      gen_random_uuid(),
      target_user_id,
      jsonb_build_object('sub', target_user_id::text, 'email', clean_email),
      'email',
      target_user_id::text,
      NOW(),
      NOW(),
      NOW()
    );
  ELSE
    IF p_admin_password IS NOT NULL AND length(trim(p_admin_password)) >= 6 THEN
      encrypted_pw := crypt(trim(p_admin_password), gen_salt('bf', 10));
      UPDATE auth.users
      SET encrypted_password = encrypted_pw,
          email_confirmed_at = COALESCE(email_confirmed_at, NOW()),
          updated_at = NOW()
      WHERE id = target_user_id;

      IF NOT EXISTS (SELECT 1 FROM auth.identities WHERE user_id = target_user_id AND provider = 'email') THEN
        INSERT INTO auth.identities (
          id,
          user_id,
          identity_data,
          provider,
          provider_id,
          last_sign_in_at,
          created_at,
          updated_at
        ) VALUES (
          gen_random_uuid(),
          target_user_id,
          jsonb_build_object('sub', target_user_id::text, 'email', clean_email),
          'email',
          target_user_id::text,
          NOW(),
          NOW(),
          NOW()
        );
      END IF;
    END IF;
  END IF;

  INSERT INTO public.profiles (id, display_name, email, phone)
  VALUES (target_user_id, clean_name, clean_email, NULLIF(trim(COALESCE(p_whatsapp, '')), ''))
  ON CONFLICT (id) DO UPDATE
  SET display_name = EXCLUDED.display_name,
      email = EXCLUDED.email,
      phone = COALESCE(EXCLUDED.phone, public.profiles.phone);

  INSERT INTO public.organization_members (organization_id, user_id, role)
  VALUES (new_org_id, target_user_id, 'admin')
  ON CONFLICT (organization_id, user_id) DO UPDATE
  SET role = 'admin';

  SELECT id INTO orcafacil_mod_id FROM public.modules WHERE code = 'orcafacil' LIMIT 1;
  IF orcafacil_mod_id IS NOT NULL THEN
    INSERT INTO public.organization_modules (organization_id, module_id, status)
    VALUES (new_org_id, orcafacil_mod_id, 'active')
    ON CONFLICT DO NOTHING;
  END IF;

  IF p_modules IS NOT NULL AND cardinality(p_modules) > 0 THEN
    FOREACH mod_code IN ARRAY p_modules LOOP
      INSERT INTO public.organization_dashboard_modules (organization_id, module_code)
      VALUES (new_org_id, mod_code)
      ON CONFLICT DO NOTHING;
    END LOOP;
  ELSIF v_plan.module_codes IS NOT NULL AND cardinality(v_plan.module_codes) > 0 THEN
    FOREACH mod_code IN ARRAY v_plan.module_codes LOOP
      INSERT INTO public.organization_dashboard_modules (organization_id, module_code)
      VALUES (new_org_id, mod_code)
      ON CONFLICT DO NOTHING;
    END LOOP;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'software_contracts') THEN
    v_contract_number := 'CTR-' || to_char(NOW(), 'YYYY') || '-' || upper(substr(replace(new_org_id::text, '-', ''), 1, 6));
    BEGIN
      INSERT INTO public.software_contracts (
        company_id,
        contract_number,
        client_name,
        client_document,
        client_responsible_name,
        client_responsible_role,
        client_email,
        client_phone,
        plan_name,
        monthly_amount,
        setup_fee,
        billing_day,
        payment_method,
        start_date,
        duration_months,
        has_trial_period,
        trial_duration_months,
        trial_ends_at,
        is_signed,
        signed_at,
        signer_name,
        signer_email,
        notes
      ) VALUES (
        new_org_id,
        v_contract_number,
        trim(p_org_name),
        COALESCE(NULLIF(trim(p_cnpj), ''), 'Não informado'),
        clean_name,
        'Administrador',
        clean_email,
        p_whatsapp,
        COALESCE(v_plan.name, 'Plano Inicial'),
        COALESCE(v_plan.monthly_price, 149.90),
        0,
        10,
        'PIX Automático',
        CURRENT_DATE,
        12,
        v_has_trial,
        CASE WHEN v_has_trial THEN GREATEST(1, ROUND(v_effective_trial_days / 30.0)::INTEGER) ELSE 0 END,
        v_trial_ends_at,
        TRUE,
        NOW(),
        clean_name,
        clean_email,
        CASE
          WHEN v_has_trial THEN format('Contrato digital gerado via auto-cadastro com %s dias de teste grátis.', v_effective_trial_days)
          ELSE 'Contrato digital gerado via auto-cadastro (sem período de teste grátis).'
        END
      ) ON CONFLICT DO NOTHING;
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  END IF;

  RETURN jsonb_build_object(
    'organizationId', new_org_id,
    'userId', target_user_id,
    'adminEmail', clean_email,
    'adminName', clean_name,
    'trialEndsAt', v_trial_ends_at,
    'trialDays', v_effective_trial_days,
    'slug', clean_slug
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.public_register_company_with_admin(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT[], INTEGER, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, UUID) TO anon, authenticated;

-- 5. Atualiza public_register_company_trial_plan para respeitar has_free_trial e free_trial_days do plano
CREATE OR REPLACE FUNCTION public.public_register_company_trial_plan(
  p_org_name TEXT,
  p_org_slug TEXT,
  p_cnpj TEXT,
  p_responsible_name TEXT,
  p_whatsapp TEXT,
  p_admin_email TEXT,
  p_plan_id UUID,
  p_has_trial BOOLEAN DEFAULT TRUE,
  p_billing_day INTEGER DEFAULT 10,
  p_payment_method TEXT DEFAULT 'PIX / Boleto Bancário',
  p_terms_version TEXT DEFAULT '2.0',
  p_terms_ip TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_plan public.access_plans;
  v_new_org_id UUID;
  v_trial_ends_at TIMESTAMPTZ;
  v_effective_trial_days INTEGER;
  v_use_trial BOOLEAN;
  v_contract_id UUID;
  v_contract_number TEXT;
  v_mod_code TEXT;
  v_orcafacil_mod_id UUID;
  v_clean_slug TEXT;
  v_clean_email TEXT;
  v_next_due_date DATE;
  v_ref_month_1 TEXT;
  v_ref_month_2 TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Usuário precisa estar autenticado para concluir o vínculo da empresa.'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_plan
  FROM public.access_plans
  WHERE id = p_plan_id;

  IF NOT FOUND OR NOT v_plan.is_active OR v_plan.is_locked THEN
    RAISE EXCEPTION 'O plano selecionado não está disponível para contratação no momento.'
      USING ERRCODE = '22023';
  END IF;

  v_clean_slug := lower(trim(p_org_slug));
  v_clean_email := lower(trim(p_admin_email));

  IF EXISTS (SELECT 1 FROM public.organizations WHERE slug = v_clean_slug) THEN
    v_clean_slug := v_clean_slug || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 4);
  END IF;

  v_use_trial :=
    COALESCE(p_has_trial, TRUE)
    AND COALESCE(v_plan.has_free_trial, FALSE)
    AND COALESCE(v_plan.free_trial_days, 0) > 0;

  IF v_use_trial THEN
    v_effective_trial_days := v_plan.free_trial_days;
    v_trial_ends_at := NOW() + (v_effective_trial_days || ' days')::INTERVAL;
    v_next_due_date := (CURRENT_DATE + v_effective_trial_days);
  ELSE
    v_effective_trial_days := 0;
    v_trial_ends_at := NULL;
    v_next_due_date := CURRENT_DATE;
  END IF;

  INSERT INTO public.organizations (
    name,
    slug,
    is_active,
    trial_ends_at,
    access_plan_id,
    cnpj,
    responsible_name,
    whatsapp,
    email_contact,
    admin_email,
    admin_name
  )
  VALUES (
    trim(p_org_name),
    v_clean_slug,
    TRUE,
    v_trial_ends_at,
    v_plan.id,
    NULLIF(trim(COALESCE(p_cnpj, '')), ''),
    trim(p_responsible_name),
    NULLIF(trim(COALESCE(p_whatsapp, '')), ''),
    v_clean_email,
    v_clean_email,
    trim(p_responsible_name)
  )
  RETURNING id INTO v_new_org_id;

  INSERT INTO public.profiles (id, display_name, email, phone)
  VALUES (v_uid, trim(p_responsible_name), v_clean_email, NULLIF(trim(COALESCE(p_whatsapp, '')), ''))
  ON CONFLICT (id) DO UPDATE
  SET display_name = EXCLUDED.display_name,
      email = EXCLUDED.email,
      phone = COALESCE(EXCLUDED.phone, public.profiles.phone);

  INSERT INTO public.organization_members (organization_id, user_id, role)
  VALUES (v_new_org_id, v_uid, 'admin')
  ON CONFLICT (organization_id, user_id) DO UPDATE SET role = 'admin';

  SELECT id INTO v_orcafacil_mod_id FROM public.modules WHERE code = 'orcafacil' LIMIT 1;
  IF v_orcafacil_mod_id IS NOT NULL THEN
    INSERT INTO public.organization_modules (organization_id, module_id, status)
    VALUES (v_new_org_id, v_orcafacil_mod_id, 'active')
    ON CONFLICT DO NOTHING;
  END IF;

  IF v_plan.module_codes IS NOT NULL AND cardinality(v_plan.module_codes) > 0 THEN
    FOREACH v_mod_code IN ARRAY v_plan.module_codes LOOP
      INSERT INTO public.organization_dashboard_modules (organization_id, module_code)
      VALUES (v_new_org_id, v_mod_code)
      ON CONFLICT DO NOTHING;
    END LOOP;
  END IF;

  v_contract_number := 'CTR-' || to_char(NOW(), 'YYYY') || '-' || upper(substr(replace(v_new_org_id::text, '-', ''), 1, 6));

  INSERT INTO public.software_contracts (
    company_id,
    contract_number,
    client_name,
    client_document,
    client_responsible_name,
    client_responsible_role,
    client_email,
    client_phone,
    plan_name,
    monthly_amount,
    setup_fee,
    billing_day,
    payment_method,
    start_date,
    duration_months,
    has_trial_period,
    trial_duration_months,
    trial_ends_at,
    is_signed,
    signed_at,
    status,
    included_modules,
    custom_terms,
    created_by
  )
  VALUES (
    v_new_org_id,
    v_contract_number,
    trim(p_org_name),
    COALESCE(NULLIF(trim(COALESCE(p_cnpj, '')), ''), 'Não informado'),
    trim(p_responsible_name),
    'Administrador / Titular',
    v_clean_email,
    NULLIF(trim(COALESCE(p_whatsapp, '')), ''),
    v_plan.name,
    COALESCE(v_plan.monthly_price, 149.90),
    0,
    LEAST(GREATEST(COALESCE(p_billing_day, 10), 1), 28),
    COALESCE(NULLIF(trim(p_payment_method), ''), 'PIX / Boleto Bancário'),
    CURRENT_DATE,
    12,
    v_use_trial,
    CASE WHEN v_use_trial THEN GREATEST(1, ROUND(v_effective_trial_days / 30.0)::INTEGER) ELSE 0 END,
    v_trial_ends_at,
    TRUE,
    NOW(),
    'active',
    to_jsonb(v_plan.module_codes),
    CASE
      WHEN v_use_trial THEN format(
        'Adesão online com aceite dos Termos de Uso v%s e Política de Privacidade (IP: %s). Período gratuito de %s dias para avaliação; após o período de teste o pagamento é obrigatório para manutenção do acesso, ocorrendo suspensão automática em caso de inadimplência.',
        COALESCE(p_terms_version, '2.0'),
        COALESCE(p_terms_ip, 'registrado na sessão'),
        v_effective_trial_days
      )
      ELSE format(
        'Adesão online com aceite dos Termos de Uso v%s e Política de Privacidade (IP: %s). Assinatura mensal ativa sem período de teste grátis, com suspensão automática em caso de inadimplência.',
        COALESCE(p_terms_version, '2.0'),
        COALESCE(p_terms_ip, 'registrado na sessão')
      )
    END,
    v_uid
  )
  RETURNING id INTO v_contract_id;

  v_ref_month_1 := to_char(CURRENT_DATE, 'MM/YYYY');
  v_ref_month_2 := to_char(v_next_due_date, 'MM/YYYY');

  IF v_use_trial THEN
    INSERT INTO public.software_contract_invoices (
      contract_id, company_id, invoice_number, client_name, client_document,
      reference_month, amount, due_date, payment_date, payment_method, status, notes
    )
    VALUES (
      v_contract_id, v_new_org_id, v_contract_number || '-01', trim(p_org_name),
      COALESCE(NULLIF(trim(COALESCE(p_cnpj, '')), ''), 'Não informado'),
      v_ref_month_1, 0, CURRENT_DATE, CURRENT_DATE, 'Isento (Teste Grátis)', 'paid',
      format('Período de teste grátis (%s dias).', v_effective_trial_days)
    );

    INSERT INTO public.software_contract_invoices (
      contract_id, company_id, invoice_number, client_name, client_document,
      reference_month, amount, due_date, payment_method, status, notes
    )
    VALUES (
      v_contract_id, v_new_org_id, v_contract_number || '-02', trim(p_org_name),
      COALESCE(NULLIF(trim(COALESCE(p_cnpj, '')), ''), 'Não informado'),
      v_ref_month_2, COALESCE(v_plan.monthly_price, 149.90), v_next_due_date,
      COALESCE(NULLIF(trim(p_payment_method), ''), 'PIX / Boleto Bancário'), 'pending',
      format('Primeira mensalidade após %s dias de teste grátis.', v_effective_trial_days)
    );
  ELSE
    INSERT INTO public.software_contract_invoices (
      contract_id, company_id, invoice_number, client_name, client_document,
      reference_month, amount, due_date, payment_method, status, notes
    )
    VALUES (
      v_contract_id, v_new_org_id, v_contract_number || '-01', trim(p_org_name),
      COALESCE(NULLIF(trim(COALESCE(p_cnpj, '')), ''), 'Não informado'),
      v_ref_month_1, COALESCE(v_plan.monthly_price, 149.90), v_next_due_date,
      COALESCE(NULLIF(trim(p_payment_method), ''), 'PIX / Boleto Bancário'), 'pending',
      'Primeira mensalidade (plano sem período de teste grátis).'
    );
  END IF;

  RETURN jsonb_build_object(
    'organizationId', v_new_org_id,
    'contractId', v_contract_id,
    'contractNumber', v_contract_number,
    'trialEndsAt', v_trial_ends_at,
    'trialDays', v_effective_trial_days,
    'planName', v_plan.name
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.public_register_company_trial_plan(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, UUID, BOOLEAN, INTEGER, TEXT, TEXT, TEXT) TO authenticated;

NOTIFY pgrst, 'reload schema';
