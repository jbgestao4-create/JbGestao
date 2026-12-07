-- 00150_legal_compliance_and_audit.sql
-- Conformidade LGPD (Lei nº 13.709/2018), Marco Civil da Internet (Lei nº 12.965/2014),
-- Resoluções ANPD nº 02/2022, nº 15/2024 e nº 19/2024, e correções de segurança da auditoria.

-- =============================================================================
-- 1. TABELA DE DOCUMENTOS LEGAIS VERSIONADOS
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.legal_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE CHECK (slug IN ('terms-of-use', 'privacy-policy', 'cookie-policy', 'dpa')),
  version TEXT NOT NULL,
  title TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  effective_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_active BOOLEAN NOT NULL DEFAULT true
);

INSERT INTO public.legal_documents (slug, version, title, content_hash, effective_at, is_active)
VALUES
  (
    'terms-of-use',
    '1.0.0',
    'Termos de Uso e Licença de Software SaaS — ControleSoft',
    'sha256:controlesoft-terms-v1.0.0-20261207',
    '2026-12-07T00:00:00Z'::timestamptz,
    true
  ),
  (
    'privacy-policy',
    '1.0.0',
    'Política de Privacidade e Proteção de Dados Pessoais — ControleSoft',
    'sha256:controlesoft-privacy-v1.0.0-20261207',
    '2026-12-07T00:00:00Z'::timestamptz,
    true
  ),
  (
    'cookie-policy',
    '1.0.0',
    'Política de Cookies e Tecnologias de Armazenamento — ControleSoft',
    'sha256:controlesoft-cookies-v1.0.0-20261207',
    '2026-12-07T00:00:00Z'::timestamptz,
    true
  ),
  (
    'dpa',
    '1.0.0',
    'Acordo de Processamento de Dados (DPA) — ControleSoft',
    'sha256:controlesoft-dpa-v1.0.0-20261207',
    '2026-12-07T00:00:00Z'::timestamptz,
    true
  )
ON CONFLICT (slug) DO NOTHING;

ALTER TABLE public.legal_documents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "legal_documents_public_read_active" ON public.legal_documents;
CREATE POLICY "legal_documents_public_read_active"
  ON public.legal_documents
  FOR SELECT
  TO anon, authenticated
  USING (is_active = true);

REVOKE INSERT, UPDATE, DELETE ON public.legal_documents FROM anon, authenticated;
GRANT SELECT ON public.legal_documents TO anon, authenticated;

-- =============================================================================
-- 2. TABELA IMUTÁVEL DE ACEITES LEGAIS (PROVA JURÍDICA - ART. 8º, § 2º LGPD)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.user_legal_acceptances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
  document_id UUID NOT NULL REFERENCES public.legal_documents(id) ON DELETE RESTRICT,
  document_slug TEXT NOT NULL,
  document_version TEXT NOT NULL,
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ip_address INET,
  user_agent TEXT NOT NULL DEFAULT '',
  acceptance_method TEXT NOT NULL CHECK (
    acceptance_method IN ('signup_checkbox', 'modal_update', 'dpa_organization_creation')
  )
);

CREATE INDEX IF NOT EXISTS idx_user_legal_acceptances_user_doc
  ON public.user_legal_acceptances (user_id, document_slug, document_version);

CREATE INDEX IF NOT EXISTS idx_user_legal_acceptances_user_accepted_at
  ON public.user_legal_acceptances (user_id, accepted_at DESC);

ALTER TABLE public.user_legal_acceptances ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_legal_acceptances_select_own" ON public.user_legal_acceptances;
CREATE POLICY "user_legal_acceptances_select_own"
  ON public.user_legal_acceptances
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "user_legal_acceptances_insert_own" ON public.user_legal_acceptances;
CREATE POLICY "user_legal_acceptances_insert_own"
  ON public.user_legal_acceptances
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "user_legal_acceptances_no_update" ON public.user_legal_acceptances;
CREATE POLICY "user_legal_acceptances_no_update"
  ON public.user_legal_acceptances
  FOR UPDATE
  TO anon, authenticated
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS "user_legal_acceptances_no_delete" ON public.user_legal_acceptances;
CREATE POLICY "user_legal_acceptances_no_delete"
  ON public.user_legal_acceptances
  FOR DELETE
  TO anon, authenticated
  USING (false);

REVOKE UPDATE, DELETE ON public.user_legal_acceptances FROM anon, authenticated;
GRANT SELECT, INSERT ON public.user_legal_acceptances TO authenticated;

-- =============================================================================
-- 3. TABELA DE CONSENTIMENTO DE COOKIES (GUIA ANPD)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.cookie_consents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  anonymous_id TEXT NOT NULL,
  necessary BOOLEAN NOT NULL DEFAULT true,
  analytics BOOLEAN NOT NULL DEFAULT false,
  marketing BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  user_agent TEXT NOT NULL DEFAULT ''
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_cookie_consents_anonymous_id
  ON public.cookie_consents (anonymous_id);

CREATE INDEX IF NOT EXISTS idx_cookie_consents_user_id
  ON public.cookie_consents (user_id);

ALTER TABLE public.cookie_consents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "cookie_consents_insert_anon_or_auth" ON public.cookie_consents;
CREATE POLICY "cookie_consents_insert_anon_or_auth"
  ON public.cookie_consents
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (user_id IS NULL OR user_id = auth.uid());

DROP POLICY IF EXISTS "cookie_consents_select_own" ON public.cookie_consents;
CREATE POLICY "cookie_consents_select_own"
  ON public.cookie_consents
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "cookie_consents_update_own" ON public.cookie_consents;
CREATE POLICY "cookie_consents_update_own"
  ON public.cookie_consents
  FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

GRANT INSERT ON public.cookie_consents TO anon;
GRANT SELECT, INSERT, UPDATE ON public.cookie_consents TO authenticated;

-- RPC segura para upsert de preferência de cookies (suporta visitantes anônimos e autenticados)
CREATE OR REPLACE FUNCTION public.upsert_cookie_consent(
  p_anonymous_id TEXT,
  p_analytics BOOLEAN,
  p_marketing BOOLEAN,
  p_user_agent TEXT DEFAULT ''
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
BEGIN
  IF p_anonymous_id IS NULL OR length(btrim(p_anonymous_id)) < 8 THEN
    RAISE EXCEPTION 'INVALID_ANONYMOUS_ID';
  END IF;

  INSERT INTO public.cookie_consents (
    user_id,
    anonymous_id,
    necessary,
    analytics,
    marketing,
    updated_at,
    user_agent
  ) VALUES (
    v_uid,
    btrim(p_anonymous_id),
    true,
    COALESCE(p_analytics, false),
    COALESCE(p_marketing, false),
    NOW(),
    COALESCE(p_user_agent, '')
  )
  ON CONFLICT (anonymous_id) DO UPDATE SET
    user_id = COALESCE(EXCLUDED.user_id, public.cookie_consents.user_id),
    necessary = true,
    analytics = EXCLUDED.analytics,
    marketing = EXCLUDED.marketing,
    updated_at = NOW(),
    user_agent = EXCLUDED.user_agent;
END;
$$;

GRANT EXECUTE ON FUNCTION public.upsert_cookie_consent(TEXT, BOOLEAN, BOOLEAN, TEXT) TO anon, authenticated;

-- =============================================================================
-- 4. LOGS DE SEGURANÇA E ACESSO (ART. 15, MARCO CIVIL DA INTERNET - 6 MESES)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.security_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_address INET,
  user_agent TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_security_audit_logs_user_created
  ON public.security_audit_logs (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_security_audit_logs_org_created
  ON public.security_audit_logs (organization_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_security_audit_logs_created_at
  ON public.security_audit_logs (created_at DESC);

ALTER TABLE public.security_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "security_audit_logs_insert_auth" ON public.security_audit_logs;
CREATE POLICY "security_audit_logs_insert_auth"
  ON public.security_audit_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id IS NULL OR user_id = auth.uid());

DROP POLICY IF EXISTS "security_audit_logs_select_own" ON public.security_audit_logs;
CREATE POLICY "security_audit_logs_select_own"
  ON public.security_audit_logs
  FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR (
      organization_id IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM public.organization_members om
        WHERE om.organization_id = security_audit_logs.organization_id
          AND om.user_id = auth.uid()
          AND om.role::text IN ('owner', 'admin', 'proprietario')
      )
    )
  );

DROP POLICY IF EXISTS "security_audit_logs_no_update" ON public.security_audit_logs;
CREATE POLICY "security_audit_logs_no_update"
  ON public.security_audit_logs
  FOR UPDATE
  TO anon, authenticated
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS "security_audit_logs_no_delete" ON public.security_audit_logs;
CREATE POLICY "security_audit_logs_no_delete"
  ON public.security_audit_logs
  FOR DELETE
  TO anon, authenticated
  USING (false);

REVOKE UPDATE, DELETE ON public.security_audit_logs FROM anon, authenticated;
GRANT SELECT, INSERT ON public.security_audit_logs TO authenticated;

-- RPC segura para registro de eventos de segurança com timestamp UTC do servidor
CREATE OR REPLACE FUNCTION public.record_security_audit_event(
  p_event_type TEXT,
  p_organization_id UUID DEFAULT NULL,
  p_metadata JSONB DEFAULT '{}'::jsonb,
  p_user_agent TEXT DEFAULT ''
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_log_id UUID;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'AUTHENTICATION_REQUIRED';
  END IF;

  INSERT INTO public.security_audit_logs (
    user_id,
    organization_id,
    event_type,
    metadata,
    ip_address,
    user_agent,
    created_at
  ) VALUES (
    v_uid,
    p_organization_id,
    p_event_type,
    COALESCE(p_metadata, '{}'::jsonb),
    inet_client_addr(),
    COALESCE(p_user_agent, ''),
    NOW()
  )
  RETURNING id INTO v_log_id;

  RETURN v_log_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.record_security_audit_event(TEXT, UUID, JSONB, TEXT) TO authenticated;

-- =============================================================================
-- 5. CORREÇÕES DE SEGURANÇA E MINIMIZAÇÃO (AUDITORIA LGPD / PENTEST)
-- =============================================================================

-- 5.1. Corrige brecha de controle de acesso em generate_customer_portal_token:
-- revoga acesso anônimo (anon) e exige que o usuário autenticado seja membro da organização.
REVOKE EXECUTE ON FUNCTION public.generate_customer_portal_token(UUID, UUID, UUID) FROM anon;

CREATE OR REPLACE FUNCTION public.generate_customer_portal_token(
  p_organization_id UUID,
  p_customer_id UUID,
  p_quote_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_member BOOLEAN := false;
  v_existing_token TEXT;
  v_new_token TEXT;
  v_cust_record RECORD;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'UNAUTHORIZED',
      'message', 'Autenticação obrigatória para gerar link de portal.'
    );
  END IF;

  SELECT public.is_org_member(p_organization_id, auth.uid()) INTO v_is_member;
  IF NOT COALESCE(v_is_member, false) THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'FORBIDDEN',
      'message', 'Acesso negado à organização informada.'
    );
  END IF;

  SELECT id, name, document, phone, email
  INTO v_cust_record
  FROM public.customers
  WHERE id = p_customer_id
    AND organization_id = p_organization_id;

  IF v_cust_record.id IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'CUSTOMER_NOT_FOUND',
      'message', 'Cliente não encontrado nesta organização.'
    );
  END IF;

  SELECT token INTO v_existing_token
  FROM public.customer_portal_tokens
  WHERE organization_id = p_organization_id
    AND customer_id = p_customer_id
    AND (
      (p_quote_id IS NOT NULL AND quote_id = p_quote_id) OR
      (p_quote_id IS NULL)
    )
    AND (expires_at IS NULL OR expires_at > NOW())
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_existing_token IS NOT NULL THEN
    RETURN jsonb_build_object(
      'success', true,
      'token', v_existing_token,
      'has_document', (v_cust_record.document IS NOT NULL AND btrim(v_cust_record.document) <> '')
    );
  END IF;

  v_new_token := lower(replace(gen_random_uuid()::text, '-', ''));

  INSERT INTO public.customer_portal_tokens (
    token,
    organization_id,
    customer_id,
    quote_id,
    expires_at
  ) VALUES (
    v_new_token,
    p_organization_id,
    p_customer_id,
    p_quote_id,
    NOW() + INTERVAL '90 days'
  );

  RETURN jsonb_build_object(
    'success', true,
    'token', v_new_token,
    'has_document', (v_cust_record.document IS NOT NULL AND btrim(v_cust_record.document) <> '')
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.generate_customer_portal_token(UUID, UUID, UUID) TO authenticated;

-- 5.2. Minimização de Dados (Art. 6º, III, LGPD) no Portal Público de Orçamentos:
-- Antes da validação do CPF/CNPJ, não expor o nome completo do cliente, apenas o primeiro nome.
CREATE OR REPLACE FUNCTION public.get_customer_portal_public_info(
  p_token TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_token_record RECORD;
  v_cust_record RECORD;
  v_org_record RECORD;
  v_quote_record RECORD;
  v_doc_clean TEXT;
  v_masked_doc TEXT := NULL;
  v_first_name TEXT := '';
BEGIN
  SELECT id, organization_id, customer_id, quote_id, expires_at
  INTO v_token_record
  FROM public.customer_portal_tokens
  WHERE token = p_token;

  IF v_token_record.id IS NULL THEN
    RETURN jsonb_build_object(
      'found', false,
      'error', 'TOKEN_NOT_FOUND',
      'message', 'Link de orçamento inválido ou não encontrado.'
    );
  END IF;

  IF v_token_record.expires_at IS NOT NULL AND v_token_record.expires_at < NOW() THEN
    RETURN jsonb_build_object(
      'found', false,
      'error', 'TOKEN_EXPIRED',
      'message', 'Este link de orçamento expirou. Solicite um novo link atualizado à empresa.'
    );
  END IF;

  SELECT id, name
  INTO v_org_record
  FROM public.organizations
  WHERE id = v_token_record.organization_id;

  SELECT name, document
  INTO v_cust_record
  FROM public.customers
  WHERE id = v_token_record.customer_id;

  IF v_token_record.quote_id IS NOT NULL THEN
    SELECT quote_number
    INTO v_quote_record
    FROM public.quotes
    WHERE id = v_token_record.quote_id;
  END IF;

  IF v_cust_record.name IS NOT NULL THEN
    v_first_name := split_part(btrim(v_cust_record.name), ' ', 1);
  END IF;

  v_doc_clean := regexp_replace(COALESCE(v_cust_record.document, ''), '\D', '', 'g');
  IF length(v_doc_clean) = 11 THEN
    v_masked_doc := '***.***.' || substr(v_doc_clean, 7, 3) || '-**';
  ELSIF length(v_doc_clean) = 14 THEN
    v_masked_doc := '**.***.' || substr(v_doc_clean, 6, 3) || '/' || substr(v_doc_clean, 9, 4) || '-**';
  ELSIF length(v_doc_clean) > 0 THEN
    v_masked_doc := '***.' || right(v_doc_clean, 3);
  END IF;

  RETURN jsonb_build_object(
    'found', true,
    'organization_name', COALESCE(v_org_record.name, 'Empresa'),
    'customer_name', COALESCE(NULLIF(v_first_name, ''), 'Cliente'),
    'customer_first_name', v_first_name,
    'has_document', (v_doc_clean <> ''),
    'masked_document', v_masked_doc,
    'quote_number', v_quote_record.quote_number
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_customer_portal_public_info(TEXT) TO anon, authenticated;
