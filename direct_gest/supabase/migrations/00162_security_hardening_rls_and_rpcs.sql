-- Migration 00162: Security hardening for SECURITY DEFINER RPCs, platform owner checks, and audit_logs RLS
-- Fixes:
-- 1. Platform owner checks (is_system_owner, is_access_plan_manager, is_system_superadmin, is_feedback_owner,
--    check_developer_not_organization_member, ensure_user_company_access, audit_logs policies) now trust ONLY
--    auth.users.raw_app_meta_data->>'is_platform_owner' = 'true' (no user_metadata, no hardcoded email lists).
-- 2. admin_add_company_license_days requires is_system_owner(auth.uid()) and sets search_path.
-- 3. get_organization_members_activity requires org membership or is_system_owner(auth.uid()).
-- 4. processar_venda_offline_idempotente requires org membership and sets search_path.
-- 5. update_organization_member (7-arg) fixes cross-tenant privilege escalation where any user could insert
--    themselves as 'owner' of any organization, and prevents non-admin members from escalating their own role.
-- 6. Revokes EXECUTE from PUBLIC/anon (and authenticated where appropriate) on internal/admin/trigger
--    SECURITY DEFINER functions, including admin_debug_inspect_data, server_get_mercadopago_settings,
--    and server_get_fiscal_api_settings.

-- ============================================================================
-- 1. Hardened platform owner & superadmin helper functions
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_system_owner(p_user_id uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
  SELECT p_user_id IS NOT NULL AND EXISTS (
    SELECT 1
    FROM auth.users
    WHERE id = p_user_id
      AND COALESCE((raw_app_meta_data->>'is_platform_owner')::boolean, false) = true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_access_plan_manager()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
  SELECT auth.uid() IS NOT NULL AND public.is_system_owner(auth.uid());
$$;

CREATE OR REPLACE FUNCTION public.is_system_superadmin(uid uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
  SELECT public.is_system_owner(uid);
$$;

CREATE OR REPLACE FUNCTION public.is_feedback_owner(p_organization_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN FALSE;
  END IF;

  IF public.is_system_owner(auth.uid()) THEN
    RETURN TRUE;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.organization_members
    WHERE organization_id = p_organization_id
      AND user_id = auth.uid()
      AND role = 'owner'
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.check_developer_not_organization_member()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_test_org_id UUID;
BEGIN
  IF NOT public.is_system_owner(NEW.user_id) THEN
    RETURN NEW;
  END IF;

  SELECT id INTO v_test_org_id
  FROM public.organizations
  WHERE slug = 'ambiente-testes-proprietario'
  LIMIT 1;

  IF NEW.organization_id IS DISTINCT FROM v_test_org_id THEN
    RETURN NULL;
  END IF;

  NEW.role := 'owner';
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.ensure_user_company_access()
RETURNS TABLE(id uuid, name text, slug text, is_active boolean, trial_ends_at timestamp with time zone, created_at timestamp with time zone)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_email TEXT;
  v_is_owner BOOLEAN := FALSE;
  v_org RECORD;
  v_mod_id UUID;
BEGIN
  IF v_uid IS NULL THEN
    RETURN;
  END IF;

  v_is_owner := public.is_system_owner(v_uid);

  IF v_is_owner THEN
    RETURN QUERY
    SELECT
      o.id AS id,
      o.name AS name,
      o.slug AS slug,
      COALESCE(o.is_active, true) AS is_active,
      o.trial_ends_at AS trial_ends_at,
      o.created_at AS created_at
    FROM public.organizations o
    ORDER BY
      CASE WHEN lower(o.name) LIKE '%bryan%' THEN 1 ELSE 2 END,
      o.created_at ASC;
    RETURN;
  END IF;

  SELECT lower(u.email) INTO v_email FROM auth.users u WHERE u.id = v_uid;
  IF v_email IS NULL THEN
    SELECT lower(p.email) INTO v_email FROM public.profiles p WHERE p.id = v_uid;
  END IF;

  IF v_email IS NOT NULL AND v_email <> '' THEN
    FOR v_org IN
      SELECT o.id AS org_id
      FROM public.organizations o
      WHERE lower(trim(COALESCE(o.admin_email, ''))) = v_email
    LOOP
      INSERT INTO public.organization_members (organization_id, user_id, role)
      VALUES (v_org.org_id, v_uid, 'admin')
      ON CONFLICT (organization_id, user_id) DO UPDATE
      SET role = 'admin';

      SELECT m.id INTO v_mod_id FROM public.modules m WHERE m.code = 'orcafacil' LIMIT 1;
      IF v_mod_id IS NOT NULL THEN
        INSERT INTO public.organization_modules (organization_id, module_id, status)
        VALUES (v_org.org_id, v_mod_id, 'active')
        ON CONFLICT DO NOTHING;
      END IF;
    END LOOP;
  END IF;

  RETURN QUERY
  SELECT
    o.id AS id,
    o.name AS name,
    o.slug AS slug,
    COALESCE(o.is_active, true) AS is_active,
    o.trial_ends_at AS trial_ends_at,
    o.created_at AS created_at
  FROM public.organizations o
  WHERE EXISTS (
    SELECT 1 FROM public.organization_members om
    WHERE om.organization_id = o.id AND om.user_id = v_uid
  )
  OR (v_email IS NOT NULL AND lower(trim(COALESCE(o.admin_email, ''))) = v_email)
  ORDER BY o.created_at ASC;
END;
$$;

-- ============================================================================
-- 2. Hardened audit_logs RLS policies (remove hardcoded email array)
-- ============================================================================

DROP POLICY IF EXISTS audit_logs_insert_same_empresa ON public.audit_logs;
CREATE POLICY audit_logs_insert_same_empresa ON public.audit_logs
  FOR INSERT
  WITH CHECK (
    (usuario_id IS NULL OR usuario_id = auth.uid())
    AND (
      EXISTS (
        SELECT 1
        FROM public.organization_members om
        WHERE om.organization_id = audit_logs.empresa_id
          AND om.user_id = auth.uid()
      )
      OR public.is_system_owner(auth.uid())
    )
  );

DROP POLICY IF EXISTS audit_logs_select_admin_or_owner ON public.audit_logs;
CREATE POLICY audit_logs_select_admin_or_owner ON public.audit_logs
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM public.organization_members om
      WHERE om.organization_id = audit_logs.empresa_id
        AND om.user_id = auth.uid()
        AND (om.role)::text = ANY (ARRAY['admin'::text, 'proprietario'::text, 'owner'::text])
    )
    OR public.is_system_owner(auth.uid())
  );

-- ============================================================================
-- 3. Hardened RPCs with proper authorization checks
-- ============================================================================

CREATE OR REPLACE FUNCTION public.admin_add_company_license_days(p_company_id uuid, p_days integer DEFAULT 30)
RETURNS timestamp with time zone
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_current_expiry TIMESTAMPTZ;
  v_new_expiry TIMESTAMPTZ;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_system_owner(auth.uid()) THEN
    RAISE EXCEPTION 'Acesso negado: apenas o proprietário do sistema pode adicionar dias de licença.'
      USING ERRCODE = '42501';
  END IF;

  SELECT trial_ends_at INTO v_current_expiry
  FROM public.organizations
  WHERE id = p_company_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Organização não encontrada: %', p_company_id;
  END IF;

  IF v_current_expiry IS NOT NULL AND v_current_expiry > NOW() THEN
    v_new_expiry := v_current_expiry + (p_days || ' days')::INTERVAL;
  ELSE
    v_new_expiry := NOW() + (p_days || ' days')::INTERVAL;
  END IF;

  UPDATE public.organizations
  SET
    is_active = true,
    trial_ends_at = v_new_expiry,
    updated_at = NOW()
  WHERE id = p_company_id;

  RETURN v_new_expiry;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_organization_members_activity(p_org_id uuid)
RETURNS TABLE(user_id uuid, screen_time_seconds bigint, last_access_at timestamp with time zone)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL OR (
    NOT public.is_org_member(p_org_id, auth.uid())
    AND NOT public.is_system_owner(auth.uid())
  ) THEN
    RAISE EXCEPTION 'Acesso negado à atividade dos membros desta organização.'
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    om.user_id,
    COALESCE(p.screen_time_seconds, 0::BIGINT) AS screen_time_seconds,
    p.last_access_at
  FROM public.organization_members om
  LEFT JOIN public.profiles p ON p.id = om.user_id
  WHERE om.organization_id = p_org_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.processar_venda_offline_idempotente(
  p_uuid_venda uuid,
  p_data_hora timestamp with time zone,
  p_usuario_id uuid,
  p_organizacao_id uuid,
  p_itens jsonb,
  p_valor_total numeric,
  p_forma_pagamento text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_quote_id UUID;
  v_next_number BIGINT;
  v_item RECORD;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_org_member(p_organizacao_id, auth.uid()) THEN
    RAISE EXCEPTION 'Acesso negado: usuário não pertence à organização informada.'
      USING ERRCODE = '42501';
  END IF;

  SELECT id INTO v_quote_id FROM public.quotes WHERE uuid_offline = p_uuid_venda;
  IF FOUND THEN
    RETURN jsonb_build_object('sucesso', true, 'ja_existia', true, 'sale_id', v_quote_id);
  END IF;

  SELECT COALESCE(MAX(quote_number), 0) + 1 INTO v_next_number
  FROM public.quotes
  WHERE organization_id = p_organizacao_id;

  INSERT INTO public.quotes (
    organization_id, quote_number, status, subtotal, discount, total,
    notes, seller_name, created_at, uuid_offline
  ) VALUES (
    p_organizacao_id, v_next_number, 'approved', p_valor_total, 0, p_valor_total,
    concat('Venda emitida em contingência offline no PDV. Pagamento: ', p_forma_pagamento),
    'Operador PDV Offline', p_data_hora, p_uuid_venda
  ) RETURNING id INTO v_quote_id;

  FOR v_item IN SELECT * FROM jsonb_to_recordset(p_itens) AS x(
    produto_id UUID, quantidade NUMERIC, preco_unitario NUMERIC, subtotal NUMERIC, nome TEXT
  )
  LOOP
    INSERT INTO public.quote_items (
      quote_id, organization_id, item_type, inventory_item_id,
      description, unit, quantity, unit_price, total
    ) VALUES (
      v_quote_id, p_organizacao_id, 'product', v_item.produto_id,
      COALESCE(v_item.nome, 'Produto PDV'), 'UN',
      v_item.quantidade, v_item.preco_unitario, v_item.subtotal
    );

    IF v_item.produto_id IS NOT NULL THEN
      UPDATE public.inventory_items
      SET quantity_on_hand = GREATEST(0, (COALESCE(quantity_on_hand::numeric, 0) - v_item.quantidade)::numeric)::text,
          updated_at = timezone('utc'::text, now())
      WHERE id = v_item.produto_id AND organization_id = p_organizacao_id;
    END IF;
  END LOOP;

  UPDATE public.offline_devices
  SET ultimo_sync_em = timezone('utc'::text, now())
  WHERE usuario_id = auth.uid();

  RETURN jsonb_build_object('sucesso', true, 'ja_existia', false, 'sale_id', v_quote_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.update_organization_member(
  p_org_id uuid,
  p_user_id uuid,
  p_name text,
  p_email text,
  p_job_title text,
  p_role organization_role,
  p_phone text DEFAULT NULL::text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions, pg_temp
AS $$
DECLARE
  caller_role organization_role;
  target_role organization_role;
  clean_name TEXT;
  clean_email TEXT;
  clean_phone TEXT;
  clean_job_title TEXT;
  v_is_target_owner BOOLEAN;
  v_is_caller_owner BOOLEAN;
  v_can_manage_roles BOOLEAN;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Autenticação obrigatória.' USING ERRCODE = '42501';
  END IF;

  v_is_caller_owner := public.is_system_owner(auth.uid());
  caller_role := public.get_user_organization_role(p_org_id, auth.uid());
  v_can_manage_roles := v_is_caller_owner OR (caller_role IN ('owner', 'admin'));

  IF NOT v_can_manage_roles AND p_user_id <> auth.uid() THEN
    RAISE EXCEPTION 'Apenas proprietários, administradores ou o próprio usuário podem editar estas informações.'
      USING ERRCODE = '42501';
  END IF;

  SELECT role INTO target_role
  FROM public.organization_members
  WHERE organization_id = p_org_id AND user_id = p_user_id;

  v_is_target_owner := public.is_system_owner(p_user_id);

  -- Apenas o proprietário do sistema editando a si mesmo pode auto-vincular
  IF target_role IS NULL AND v_is_target_owner AND v_is_caller_owner THEN
    INSERT INTO public.organization_members (organization_id, user_id, role, created_at, updated_at)
    VALUES (p_org_id, p_user_id, 'owner', NOW(), NOW())
    ON CONFLICT (organization_id, user_id) DO NOTHING;
    target_role := 'owner';
  END IF;

  IF target_role IS NULL THEN
    RAISE EXCEPTION 'Funcionário não encontrado nesta empresa.' USING ERRCODE = 'P0002';
  END IF;

  clean_name := trim(COALESCE(p_name, ''));
  clean_email := lower(trim(COALESCE(p_email, '')));
  clean_phone := regexp_replace(COALESCE(p_phone, ''), '\D', '', 'g');
  clean_job_title := NULLIF(trim(COALESCE(p_job_title, '')), '');

  IF clean_name = '' THEN
    RAISE EXCEPTION 'O nome do funcionário é obrigatório.';
  END IF;

  IF clean_email = '' OR position('@' IN clean_email) < 2 THEN
    RAISE EXCEPTION 'Informe um e-mail válido.';
  END IF;

  UPDATE auth.users
  SET email = clean_email,
      email_confirmed_at = COALESCE(email_confirmed_at, NOW()),
      phone = NULLIF(clean_phone, ''),
      raw_app_meta_data = CASE
        WHEN v_is_target_owner THEN COALESCE(raw_app_meta_data, '{}'::jsonb) || '{"is_platform_owner": true}'::jsonb
        ELSE raw_app_meta_data
      END,
      raw_user_meta_data = COALESCE(raw_user_meta_data, '{}'::jsonb)
        || jsonb_build_object('display_name', clean_name, 'email', clean_email, 'phone', clean_phone),
      updated_at = NOW()
  WHERE id = p_user_id;

  UPDATE auth.identities
  SET identity_data = COALESCE(identity_data, '{}'::jsonb)
        || jsonb_build_object('email', clean_email, 'sub', p_user_id::text),
      updated_at = NOW()
  WHERE user_id = p_user_id AND provider = 'email';

  UPDATE public.profiles
  SET display_name = clean_name,
      email = clean_email,
      phone = NULLIF(clean_phone, ''),
      updated_at = NOW()
  WHERE id = p_user_id;

  -- Apenas admin/owner podem alterar o role; membro comum mantendo seu próprio perfil preserva target_role
  UPDATE public.organization_members
  SET job_title = clean_job_title,
      role = CASE
        WHEN target_role = 'owner' THEN 'owner'::organization_role
        WHEN NOT v_can_manage_roles THEN target_role
        WHEN p_role = 'owner' AND NOT v_is_caller_owner THEN target_role
        ELSE COALESCE(p_role, target_role)
      END,
      updated_at = NOW()
  WHERE organization_id = p_org_id AND user_id = p_user_id;

  RETURN TRUE;
END;
$$;

-- ============================================================================
-- 4. REVOKE EXECUTE on sensitive / internal / admin / trigger SECURITY DEFINER functions
-- ============================================================================

-- 4a. Service-role-only functions (NEVER callable by anon or authenticated)
REVOKE EXECUTE ON FUNCTION public.admin_debug_inspect_data() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_debug_inspect_data() TO service_role;

REVOKE EXECUTE ON FUNCTION public.server_get_mercadopago_settings() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.server_get_mercadopago_settings() TO service_role;

REVOKE EXECUTE ON FUNCTION public.server_get_fiscal_api_settings() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.server_get_fiscal_api_settings() TO service_role;

-- 4b. Authenticated-only functions (NEVER callable by anon)
REVOKE EXECUTE ON FUNCTION public.admin_add_company_license_days(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_add_company_license_days(uuid, integer) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.admin_delete_organization_with_reason(uuid, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_get_company_users(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_get_fiscal_api_settings() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_get_mercadopago_settings() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_list_pix_transactions(text, text, integer, integer) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_reset_company_user_password(uuid, text, text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_save_fiscal_api_settings(text, text, text, boolean) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_save_mercadopago_settings(text, text, text, boolean, text, text, boolean, integer, boolean) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_set_organization_active(uuid, boolean) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_set_organization_trial(uuid, timestamptz) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_simulate_pix_payment_approval(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_update_company_user(uuid, uuid, text, text, text, text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_update_full_company_details(uuid, text, text, boolean, timestamptz, text, text, text, text[]) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_update_full_company_details(uuid, text, text, boolean, timestamptz, text, text, text, text[], text, text, text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_update_marketplace_order_status(uuid, uuid, text, text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_update_organization_details(uuid, text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_update_organization_modules(uuid, text[]) FROM PUBLIC, anon;

REVOKE EXECUTE ON FUNCTION public.add_organization_member(uuid, text, text, text, organization_role, module_code[]) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.add_organization_member(uuid, text, text, text, organization_role, module_code[], text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.remove_organization_member(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.update_organization_member(uuid, uuid, text, text, text, organization_role) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.update_organization_member(uuid, uuid, text, text, text, organization_role, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.update_member_modules(uuid, uuid, module_code[]) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.update_member_dashboard_modules(uuid, uuid, dashboard_module_code[]) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_organization_members_activity(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_organization_members_with_details(uuid) FROM PUBLIC, anon;

REVOKE EXECUTE ON FUNCTION public.ativar_licenca_offline(text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.desvincular_estacao_offline(text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.processar_venda_offline_idempotente(uuid, timestamptz, uuid, uuid, jsonb, numeric, text) FROM PUBLIC, anon;

REVOKE EXECUTE ON FUNCTION public.can_access_cash(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.can_access_organization_marketplace(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.can_manage_org_card_fees(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.can_read_org_card_fees(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.cancel_cash_entry(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.record_cash_payment(uuid, uuid, uuid, numeric, text, date, date, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.cancel_marketplace_order(uuid, uuid, text, text, text, boolean) FROM PUBLIC, anon;

REVOKE EXECUTE ON FUNCTION public.ensure_user_company_access() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.generate_customer_portal_token(uuid, uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_my_system_notifications(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.mark_system_notification_read(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_unread_user_feedback_count(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.mark_feedback_messages_read_by_user(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.self_update_profile(text, text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.set_maintenance_mode(boolean, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.record_user_screen_time(integer, uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_system_owner(uuid) FROM PUBLIC, anon;

REVOKE EXECUTE ON FUNCTION public.org_get_marketplace_customization(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.org_get_marketplace_mp_settings(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.org_save_marketplace_customization(uuid, jsonb, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.org_save_marketplace_mp_settings(uuid, text, text, text, text, text, text, boolean, text, boolean, boolean) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.org_update_marketplace_slug(uuid, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.organization_has_marketplace_permission(uuid) FROM PUBLIC, anon;

-- 4c. Trigger functions (never called directly via RPC by anon)
REVOKE EXECUTE ON FUNCTION public.check_card_operator_fee_rules() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.check_developer_not_organization_member() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.consume_inventory_for_approved_quote() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.create_default_cash_account() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.enforce_quote_item_minimum_sale_price() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.enforce_quote_minimum_sale_price_before_status_change() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.grant_default_dashboard_modules_to_member() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.prepare_feedback_suggestion() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.prevent_delete_used_card_fee() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.record_feedback_status_change() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.record_inventory_opening_balance() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.restore_inventory_before_quote_delete() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.set_quote_creator() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.sync_inventory_for_quote_item_change() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.track_service_price_change() FROM PUBLIC, anon;
