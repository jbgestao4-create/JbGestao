-- ============================================================================
-- Migração 00157: Suporte Multiabas, Idempotência, Controle de Concorrência
-- e Versionamento Otimista (Optimistic Locking)
-- ============================================================================

-- 1. Tabela centralizada de Chaves de Idempotência
CREATE TABLE IF NOT EXISTS public.idempotency_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  operation_type TEXT NOT NULL CHECK (char_length(btrim(operation_type)) >= 2),
  idempotency_key TEXT NOT NULL CHECK (char_length(btrim(idempotency_key)) >= 8),
  request_hash TEXT,
  status TEXT NOT NULL DEFAULT 'processing' CHECK (status IN ('processing', 'completed', 'failed')),
  resource_id UUID,
  response_payload JSONB,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '24 hours')
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_idempotency_keys_unique
  ON public.idempotency_keys (
    COALESCE(organization_id, '00000000-0000-0000-0000-000000000000'::uuid),
    operation_type,
    idempotency_key
  );

CREATE INDEX IF NOT EXISTS idx_idempotency_keys_expires_at
  ON public.idempotency_keys (expires_at);

ALTER TABLE public.idempotency_keys ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members can view org idempotency keys" ON public.idempotency_keys;
CREATE POLICY "Members can view org idempotency keys"
  ON public.idempotency_keys
  FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR (
      organization_id IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM public.organization_members om
        WHERE om.organization_id = idempotency_keys.organization_id
          AND om.user_id = auth.uid()
      )
    )
  );

-- Política de retenção / limpeza de chaves expiradas
CREATE OR REPLACE FUNCTION public.cleanup_expired_idempotency_keys()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM public.idempotency_keys
  WHERE expires_at < NOW();
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$;

-- 2. Controle Otimista de Concorrência (versionamento de registros)
ALTER TABLE public.inventory_items ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE public.suppliers ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE public.cash_bills ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE public.service_orders ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE public.cash_sessions ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;

CREATE OR REPLACE FUNCTION public.increment_row_version()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.version := COALESCE(OLD.version, 1) + 1;
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'inventory_items',
    'quotes',
    'customers',
    'suppliers',
    'cash_bills',
    'service_orders',
    'cash_sessions'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_increment_version ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_increment_version BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.increment_row_version();',
      tbl,
      tbl
    );
  END LOOP;
END $$;

-- 3. Idempotência em cash_payments e unicidade em cash_entries por quote_id
ALTER TABLE public.cash_payments ADD COLUMN IF NOT EXISTS idempotency_key TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_cash_payments_idempotency
  ON public.cash_payments (organization_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_cash_entries_unique_quote_active
  ON public.cash_entries (organization_id, quote_id)
  WHERE quote_id IS NOT NULL AND canceled_at IS NULL;

-- Atualiza record_cash_payment para aceitar p_idempotency_key (retrocompatível)
CREATE OR REPLACE FUNCTION public.record_cash_payment(
  p_organization_id UUID,
  p_entry_id UUID,
  p_account_id UUID,
  p_amount NUMERIC,
  p_payment_method TEXT,
  p_paid_at DATE DEFAULT CURRENT_DATE,
  p_available_at DATE DEFAULT CURRENT_DATE,
  p_notes TEXT DEFAULT NULL,
  p_idempotency_key TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  entry_row public.cash_entries%ROWTYPE;
  paid_total NUMERIC(12, 2);
  payment_id UUID;
  existing_payment_id UUID;
BEGIN
  IF NOT public.can_access_cash(p_organization_id) THEN
    RAISE EXCEPTION 'Acesso negado ao gerenciamento do caixa.'
      USING ERRCODE = '42501';
  END IF;

  IF p_idempotency_key IS NOT NULL AND char_length(btrim(p_idempotency_key)) > 0 THEN
    SELECT id INTO existing_payment_id
      FROM public.cash_payments
     WHERE organization_id = p_organization_id
       AND idempotency_key = btrim(p_idempotency_key)
     LIMIT 1;

    IF FOUND THEN
      RETURN existing_payment_id;
    END IF;
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'O valor do pagamento deve ser maior que zero.'
      USING ERRCODE = '23514';
  END IF;

  SELECT *
    INTO entry_row
    FROM public.cash_entries
   WHERE organization_id = p_organization_id
     AND id = p_entry_id
   FOR UPDATE;

  IF NOT FOUND OR entry_row.canceled_at IS NOT NULL THEN
    RAISE EXCEPTION 'Lançamento financeiro não encontrado ou cancelado.'
      USING ERRCODE = 'P0002';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.cash_accounts account
    WHERE account.organization_id = p_organization_id
      AND account.id = p_account_id
      AND account.is_active
  ) THEN
    RAISE EXCEPTION 'Selecione uma conta ativa da organização.'
      USING ERRCODE = '23503';
  END IF;

  SELECT COALESCE(SUM(payment.amount), 0)
    INTO paid_total
    FROM public.cash_payments payment
   WHERE payment.organization_id = p_organization_id
     AND payment.entry_id = p_entry_id;

  IF p_amount > entry_row.amount - paid_total THEN
    RAISE EXCEPTION 'O pagamento excede o valor pendente.'
      USING ERRCODE = '23514';
  END IF;

  INSERT INTO public.cash_payments (
    organization_id, entry_id, account_id, amount, payment_method,
    paid_at, available_at, notes, created_by, idempotency_key
  ) VALUES (
    p_organization_id, p_entry_id, p_account_id, p_amount, p_payment_method,
    COALESCE(p_paid_at, CURRENT_DATE), COALESCE(p_available_at, COALESCE(p_paid_at, CURRENT_DATE)),
    NULLIF(btrim(p_notes), ''), auth.uid(), NULLIF(btrim(p_idempotency_key), '')
  )
  RETURNING id INTO payment_id;

  RETURN payment_id;
END;
$$;

REVOKE ALL ON FUNCTION public.record_cash_payment(UUID, UUID, UUID, NUMERIC, TEXT, DATE, DATE, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_cash_payment(UUID, UUID, UUID, NUMERIC, TEXT, DATE, DATE, TEXT, TEXT) TO authenticated;

-- 4. RPC Atômica e Idempotente para Movimentação em Sessão de Caixa (evita lost-update)
CREATE OR REPLACE FUNCTION public.record_cash_session_movement_atomic(
  p_organization_id UUID,
  p_session_id UUID,
  p_type TEXT,
  p_amount NUMERIC,
  p_reason TEXT,
  p_category TEXT DEFAULT NULL,
  p_reference_id UUID DEFAULT NULL,
  p_attachment_url TEXT DEFAULT NULL,
  p_attachment_name TEXT DEFAULT NULL,
  p_deduct_from_physical_cash BOOLEAN DEFAULT TRUE,
  p_idempotency_key TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_session public.cash_sessions%ROWTYPE;
  v_idem public.idempotency_keys%ROWTYPE;
  v_movement_id UUID;
  v_add_entries NUMERIC(12, 2);
  v_withdrawals NUMERIC(12, 2);
  v_expected NUMERIC(12, 2);
  v_clean_key TEXT := NULLIF(btrim(p_idempotency_key), '');
BEGIN
  IF NOT public.can_access_cash(p_organization_id) THEN
    RAISE EXCEPTION 'Acesso negado ao gerenciamento do caixa.' USING ERRCODE = '42501';
  END IF;

  IF p_type NOT IN ('supply', 'bleed') THEN
    RAISE EXCEPTION 'Tipo de movimentação inválido.' USING ERRCODE = '23514';
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'O valor da movimentação deve ser maior que zero.' USING ERRCODE = '23514';
  END IF;

  IF v_clean_key IS NOT NULL THEN
    INSERT INTO public.idempotency_keys (organization_id, user_id, operation_type, idempotency_key, status)
    VALUES (p_organization_id, auth.uid(), 'cash_movement', v_clean_key, 'processing')
    ON CONFLICT DO NOTHING;

    SELECT * INTO v_idem
      FROM public.idempotency_keys
     WHERE COALESCE(organization_id, '00000000-0000-0000-0000-000000000000'::uuid) = p_organization_id
       AND operation_type = 'cash_movement'
       AND idempotency_key = v_clean_key
     FOR UPDATE;

    IF v_idem.status = 'completed' THEN
      RETURN jsonb_build_object('success', true, 'idempotent_replay', true, 'data', v_idem.response_payload);
    ELSIF v_idem.status = 'processing' AND v_idem.created_at > NOW() - INTERVAL '2 minutes' AND v_idem.updated_at <> v_idem.created_at THEN
      RETURN jsonb_build_object('success', false, 'code', 'IN_PROGRESS', 'error', 'Esta operação já está sendo processada.');
    END IF;
  END IF;

  SELECT * INTO v_session
    FROM public.cash_sessions
   WHERE organization_id = p_organization_id
     AND id = p_session_id
   FOR UPDATE;

  IF NOT FOUND OR v_session.status <> 'open' THEN
    IF v_clean_key IS NOT NULL THEN
      UPDATE public.idempotency_keys SET status = 'failed', error_message = 'Sessão de caixa fechada ou inexistente.', updated_at = NOW() WHERE id = v_idem.id;
    END IF;
    RETURN jsonb_build_object('success', false, 'code', 'SESSION_CLOSED', 'error', 'Sessão de caixa não encontrada ou já encerrada.');
  END IF;

  INSERT INTO public.cash_session_movements (
    organization_id, session_id, type, amount, reason, category,
    reference_id, attachment_url, attachment_name, created_by
  ) VALUES (
    p_organization_id, p_session_id, p_type, p_amount, btrim(p_reason),
    NULLIF(btrim(p_category), ''), p_reference_id, p_attachment_url, p_attachment_name, auth.uid()
  )
  RETURNING id INTO v_movement_id;

  v_add_entries := COALESCE(v_session.total_additional_entries, 0);
  v_withdrawals := COALESCE(v_session.total_withdrawals, 0);

  IF p_type = 'supply' THEN
    v_add_entries := v_add_entries + p_amount;
  ELSIF p_deduct_from_physical_cash THEN
    v_withdrawals := v_withdrawals + p_amount;
  END IF;

  v_expected := COALESCE(v_session.opening_balance, 0)
    + COALESCE(v_session.total_money, 0)
    + v_add_entries
    - v_withdrawals
    - COALESCE(v_session.total_cancellations, 0);

  UPDATE public.cash_sessions
     SET total_additional_entries = v_add_entries,
         total_withdrawals = v_withdrawals,
         expected_money = v_expected,
         updated_at = NOW()
   WHERE id = p_session_id
   RETURNING * INTO v_session;

  IF v_clean_key IS NOT NULL THEN
    UPDATE public.idempotency_keys
       SET status = 'completed',
           resource_id = v_movement_id,
           response_payload = jsonb_build_object('movementId', v_movement_id, 'sessionId', p_session_id, 'expectedMoney', v_expected),
           updated_at = NOW()
     WHERE id = v_idem.id;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'movementId', v_movement_id,
    'session', row_to_json(v_session)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.record_cash_session_movement_atomic(UUID, UUID, TEXT, NUMERIC, TEXT, TEXT, UUID, TEXT, TEXT, BOOLEAN, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_cash_session_movement_atomic(UUID, UUID, TEXT, NUMERIC, TEXT, TEXT, UUID, TEXT, TEXT, BOOLEAN, TEXT) TO authenticated;

-- 5. RPC Atômica e Idempotente para Pagamento de Boleto/Conta (cash_bills)
CREATE OR REPLACE FUNCTION public.pay_cash_bill_atomic(
  p_organization_id UUID,
  p_bill_id UUID,
  p_payment_method TEXT,
  p_paid_amount NUMERIC DEFAULT NULL,
  p_session_id UUID DEFAULT NULL,
  p_deduct_from_open_session BOOLEAN DEFAULT TRUE,
  p_attachment_url TEXT DEFAULT NULL,
  p_attachment_name TEXT DEFAULT NULL,
  p_notes TEXT DEFAULT NULL,
  p_idempotency_key TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_bill public.cash_bills%ROWTYPE;
  v_session public.cash_sessions%ROWTYPE;
  v_idem public.idempotency_keys%ROWTYPE;
  v_paid_amount NUMERIC(12, 2);
  v_is_physical BOOLEAN := (p_payment_method = 'money');
  v_balance_tag TEXT;
  v_reason TEXT;
  v_category TEXT;
  v_withdrawals NUMERIC(12, 2);
  v_bill_payments NUMERIC(12, 2);
  v_expected NUMERIC(12, 2);
  v_clean_key TEXT := NULLIF(btrim(p_idempotency_key), '');
  v_now TIMESTAMPTZ := NOW();
BEGIN
  IF NOT public.can_access_cash(p_organization_id) THEN
    RAISE EXCEPTION 'Acesso negado ao gerenciamento do caixa.' USING ERRCODE = '42501';
  END IF;

  IF v_clean_key IS NOT NULL THEN
    INSERT INTO public.idempotency_keys (organization_id, user_id, operation_type, idempotency_key, status)
    VALUES (p_organization_id, auth.uid(), 'pay_cash_bill', v_clean_key, 'processing')
    ON CONFLICT DO NOTHING;

    SELECT * INTO v_idem
      FROM public.idempotency_keys
     WHERE COALESCE(organization_id, '00000000-0000-0000-0000-000000000000'::uuid) = p_organization_id
       AND operation_type = 'pay_cash_bill'
       AND idempotency_key = v_clean_key
     FOR UPDATE;

    IF v_idem.status = 'completed' THEN
      RETURN jsonb_build_object('success', true, 'idempotent_replay', true, 'bill', v_idem.response_payload);
    END IF;
  END IF;

  SELECT * INTO v_bill
    FROM public.cash_bills
   WHERE organization_id = p_organization_id
     AND id = p_bill_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'code', 'NOT_FOUND', 'error', 'Boleto ou conta a pagar não encontrado.');
  END IF;

  IF v_bill.status = 'paid' THEN
    RETURN jsonb_build_object('success', false, 'code', 'ALREADY_PAID', 'error', 'Este boleto já consta como pago.');
  END IF;

  v_paid_amount := COALESCE(p_paid_amount, v_bill.amount);
  IF v_paid_amount IS NULL OR v_paid_amount <= 0 THEN
    RETURN jsonb_build_object('success', false, 'code', 'INVALID_AMOUNT', 'error', 'O valor pago deve ser maior que zero.');
  END IF;

  IF p_session_id IS NULL THEN
    SELECT * INTO v_session
      FROM public.cash_sessions
     WHERE organization_id = p_organization_id
       AND status = 'open'
       AND session_type = 'cash_management'
     ORDER BY opened_at DESC
     LIMIT 1
     FOR UPDATE;
  ELSE
    SELECT * INTO v_session
      FROM public.cash_sessions
     WHERE organization_id = p_organization_id
       AND id = p_session_id
       AND status = 'open'
     FOR UPDATE;
  END IF;

  IF v_session.id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'code', 'SESSION_CLOSED', 'error', 'Para realizar o pagamento do boleto o caixa deve estar aberto.');
  END IF;

  IF p_deduct_from_open_session THEN
    v_balance_tag := CASE WHEN v_is_physical THEN '[Saldo Físico]' ELSE '[Saída Saldo em Conta]' END;
    v_reason := format('Baixa de Boleto/Fatura (%s): %s • %s', v_bill.category, v_bill.description, v_balance_tag);
    v_category := CASE
      WHEN v_is_physical THEN format('Pagamento de Boleto - Saldo Físico (%s)', v_bill.category)
      ELSE format('Pagamento de Boleto - Saída Saldo em Conta (%s)', v_bill.category)
    END;

    INSERT INTO public.cash_session_movements (
      organization_id, session_id, type, amount, reason, category,
      reference_id, attachment_url, attachment_name, created_by
    ) VALUES (
      p_organization_id, v_session.id, 'bleed', v_paid_amount, v_reason, v_category,
      v_bill.id, COALESCE(p_attachment_url, v_bill.attachment_data_url), COALESCE(p_attachment_name, v_bill.attachment_name), auth.uid()
    );

    v_withdrawals := COALESCE(v_session.total_withdrawals, 0) + CASE WHEN v_is_physical THEN v_paid_amount ELSE 0 END;
    v_bill_payments := COALESCE(v_session.total_bill_payments, 0) + v_paid_amount;
    v_expected := COALESCE(v_session.opening_balance, 0)
      + COALESCE(v_session.total_money, 0)
      + COALESCE(v_session.total_additional_entries, 0)
      - v_withdrawals
      - COALESCE(v_session.total_cancellations, 0);

    UPDATE public.cash_sessions
       SET total_withdrawals = v_withdrawals,
           total_bill_payments = v_bill_payments,
           expected_money = v_expected,
           updated_at = v_now
     WHERE id = v_session.id;
  END IF;

  UPDATE public.cash_bills
     SET status = 'paid',
         paid_at = v_now,
         paid_amount = v_paid_amount,
         payment_method = p_payment_method,
         cash_session_id = v_session.id,
         attachment_name = COALESCE(p_attachment_name, v_bill.attachment_name),
         attachment_data_url = COALESCE(p_attachment_url, v_bill.attachment_data_url),
         notes = CASE
           WHEN NULLIF(btrim(p_notes), '') IS NOT NULL THEN
             CASE WHEN v_bill.notes IS NOT NULL THEN v_bill.notes || ' • Baixa: ' || btrim(p_notes) ELSE btrim(p_notes) END
           ELSE v_bill.notes
         END,
         updated_at = v_now
   WHERE id = v_bill.id
   RETURNING * INTO v_bill;

  IF v_clean_key IS NOT NULL THEN
    UPDATE public.idempotency_keys
       SET status = 'completed',
           resource_id = v_bill.id,
           response_payload = to_jsonb(v_bill),
           updated_at = v_now
     WHERE id = v_idem.id;
  END IF;

  RETURN jsonb_build_object('success', true, 'bill', to_jsonb(v_bill));
END;
$$;

REVOKE ALL ON FUNCTION public.pay_cash_bill_atomic(UUID, UUID, TEXT, NUMERIC, UUID, BOOLEAN, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.pay_cash_bill_atomic(UUID, UUID, TEXT, NUMERIC, UUID, BOOLEAN, TEXT, TEXT, TEXT, TEXT) TO authenticated;

-- 6. RPC Atômica e Idempotente para Criação/Finalização de Venda (create_sale_atomic)
CREATE OR REPLACE FUNCTION public.create_sale_atomic(
  p_organization_id UUID,
  p_idempotency_key TEXT,
  p_customer_id UUID,
  p_quote_number TEXT,
  p_subtotal NUMERIC,
  p_discount NUMERIC,
  p_total NUMERIC,
  p_notes TEXT,
  p_seller_name TEXT,
  p_origin_quote_id UUID DEFAULT NULL,
  p_origin_service_order_id UUID DEFAULT NULL,
  p_payment_method TEXT DEFAULT 'money',
  p_session_id UUID DEFAULT NULL,
  p_register_name TEXT DEFAULT 'PDV',
  p_items JSONB DEFAULT '[]'::jsonb,
  p_card_fee JSONB DEFAULT NULL,
  p_is_pdv BOOLEAN DEFAULT TRUE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_idem public.idempotency_keys%ROWTYPE;
  v_clean_key TEXT := NULLIF(btrim(p_idempotency_key), '');
  v_sale_id UUID;
  v_creator_name TEXT;
  v_origin_quote public.quotes%ROWTYPE;
  v_origin_os public.service_orders%ROWTYPE;
  v_session public.cash_sessions%ROWTYPE;
  v_mgmt_session public.cash_sessions%ROWTYPE;
  v_item JSONB;
  v_idx INTEGER := 0;
  v_svc_mat RECORD;
  v_before_bal NUMERIC(12, 4);
  v_after_bal NUMERIC(12, 4);
  v_allow_neg BOOLEAN;
  v_item_name TEXT;
  v_deduct_qty NUMERIC(12, 4);
  v_sale_cents NUMERIC(12, 2) := COALESCE(p_total, 0);
  v_payment_label TEXT;
  v_pdv_label TEXT;
  v_reason_text TEXT;
  v_result JSONB;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado.' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.organization_members om
    WHERE om.organization_id = p_organization_id AND om.user_id = auth.uid()
  ) AND NOT public.is_system_owner_user() THEN
    RAISE EXCEPTION 'Acesso negado à organização.' USING ERRCODE = '42501';
  END IF;

  -- Idempotência
  IF v_clean_key IS NOT NULL THEN
    INSERT INTO public.idempotency_keys (organization_id, user_id, operation_type, idempotency_key, status)
    VALUES (p_organization_id, auth.uid(), 'create_sale', v_clean_key, 'processing')
    ON CONFLICT DO NOTHING;

    SELECT * INTO v_idem
      FROM public.idempotency_keys
     WHERE COALESCE(organization_id, '00000000-0000-0000-0000-000000000000'::uuid) = p_organization_id
       AND operation_type = 'create_sale'
       AND idempotency_key = v_clean_key
     FOR UPDATE;

    IF v_idem.status = 'completed' AND v_idem.response_payload IS NOT NULL THEN
      RETURN jsonb_build_object('success', true, 'idempotent_replay', true, 'data', v_idem.response_payload);
    END IF;
  END IF;

  -- Bloqueia orçamento de origem para evitar faturamento duplo concorrente
  IF p_origin_quote_id IS NOT NULL THEN
    SELECT * INTO v_origin_quote
      FROM public.quotes
     WHERE organization_id = p_organization_id AND id = p_origin_quote_id
     FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'ORIGIN_QUOTE_NOT_FOUND' USING ERRCODE = 'P0002';
    END IF;

    IF v_origin_quote.sale_id IS NOT NULL OR v_origin_quote.status = 'completed' THEN
      RAISE EXCEPTION 'QUOTE_ALREADY_BILLED' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  -- Bloqueia O.S. de origem para evitar faturamento duplo concorrente
  IF p_origin_service_order_id IS NOT NULL THEN
    SELECT * INTO v_origin_os
      FROM public.service_orders
     WHERE organization_id = p_organization_id AND id = p_origin_service_order_id
     FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'ORIGIN_OS_NOT_FOUND' USING ERRCODE = 'P0002';
    END IF;

    IF v_origin_os.sale_id IS NOT NULL OR v_origin_os.status = 'closed' THEN
      RAISE EXCEPTION 'OS_ALREADY_BILLED' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  -- Bloqueia sessão de caixa alvo
  IF p_session_id IS NOT NULL THEN
    SELECT * INTO v_session
      FROM public.cash_sessions
     WHERE organization_id = p_organization_id AND id = p_session_id AND status = 'open'
     FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'SESSION_CLOSED' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  -- 1. Insere venda como draft
  INSERT INTO public.quotes (
    organization_id, customer_id, quote_number, status,
    subtotal, discount, total, notes, origin_quote_id, seller_name, created_by
  ) VALUES (
    p_organization_id, p_customer_id, p_quote_number, 'draft',
    p_subtotal, p_discount, p_total, p_notes, p_origin_quote_id, p_seller_name, auth.uid()
  )
  RETURNING id, creator_name INTO v_sale_id, v_creator_name;

  -- 2. Insere itens
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    INSERT INTO public.quote_items (
      quote_id, organization_id, description, unit, quantity, unit_price, total,
      sort_order, inventory_item_id, item_type, service_id
    ) VALUES (
      v_sale_id,
      p_organization_id,
      v_item->>'description',
      COALESCE(v_item->>'unit', 'UN'),
      (v_item->>'quantity')::NUMERIC,
      (v_item->>'unitPrice')::NUMERIC,
      (v_item->>'total')::NUMERIC,
      COALESCE((v_item->>'sortOrder')::INTEGER, v_idx),
      NULLIF(v_item->>'inventoryItemId', '')::UUID,
      COALESCE(v_item->>'itemType', 'product'),
      NULLIF(v_item->>'serviceId', '')::UUID
    );
    v_idx := v_idx + 1;
  END LOOP;

  -- 3. Transições sent -> approved (dispara trigger de baixa de estoque com FOR UPDATE) -> completed
  UPDATE public.quotes SET status = 'sent' WHERE id = v_sale_id;
  UPDATE public.quotes SET status = 'approved' WHERE id = v_sale_id;
  UPDATE public.quotes
     SET status = 'completed',
         seller_name = COALESCE(p_seller_name, v_creator_name)
   WHERE id = v_sale_id;

  -- 4. Baixa atômica de insumos vinculados a serviços (com FOR UPDATE)
  FOR v_item IN
    SELECT * FROM jsonb_array_elements(p_items) elem
    WHERE NULLIF(elem->>'serviceId', '') IS NOT NULL
  LOOP
    FOR v_svc_mat IN
      SELECT sm.inventory_item_id, sm.quantity
        FROM public.service_materials sm
       WHERE sm.organization_id = p_organization_id
         AND sm.service_id = (v_item->>'serviceId')::UUID
       ORDER BY sm.inventory_item_id
    LOOP
      v_deduct_qty := COALESCE((v_item->>'quantity')::NUMERIC, 1) * COALESCE(v_svc_mat.quantity, 1);

      SELECT quantity_on_hand, allow_negative_stock, name
        INTO v_before_bal, v_allow_neg, v_item_name
        FROM public.inventory_items
       WHERE organization_id = p_organization_id
         AND id = v_svc_mat.inventory_item_id
       FOR UPDATE;

      IF FOUND THEN
        IF v_before_bal < v_deduct_qty AND NOT COALESCE(v_allow_neg, false) THEN
          RAISE EXCEPTION 'INSUFFICIENT_STOCK: %', v_item_name USING ERRCODE = 'P0001', MESSAGE = 'INSUFFICIENT_STOCK';
        END IF;

        v_after_bal := v_before_bal - v_deduct_qty;
        PERFORM set_config('jb.inventory_movement', 'on', true);
        UPDATE public.inventory_items
           SET quantity_on_hand = v_after_bal
         WHERE organization_id = p_organization_id
           AND id = v_svc_mat.inventory_item_id;
        PERFORM set_config('jb.inventory_movement', 'off', true);

        INSERT INTO public.inventory_movements (
          organization_id, inventory_item_id, movement_type, quantity,
          balance_before, balance_after, reason, quote_id, user_id
        ) VALUES (
          p_organization_id, v_svc_mat.inventory_item_id, 'quote_approval', v_deduct_qty,
          v_before_bal, v_after_bal,
          format('Baixa de insumos do serviço "%s" na venda %s', v_item->>'description', p_quote_number),
          v_sale_id, auth.uid()
        );
      END IF;
    END LOOP;
  END LOOP;

  -- 5. Vincula e encerra orçamento/O.S. de origem
  IF p_origin_quote_id IS NOT NULL THEN
    UPDATE public.quotes
       SET status = 'completed',
           sale_id = v_sale_id,
           seller_name = COALESCE(p_seller_name, v_creator_name)
     WHERE organization_id = p_organization_id AND id = p_origin_quote_id;
  END IF;

  IF p_origin_service_order_id IS NOT NULL THEN
    UPDATE public.service_orders
       SET status = 'closed',
           sale_id = v_sale_id,
           closed_at = NOW(),
           updated_at = NOW()
     WHERE organization_id = p_organization_id AND id = p_origin_service_order_id;
  END IF;

  -- 6. Conta a receber / Cash entry (unicidade garantida por índice)
  INSERT INTO public.cash_entries (
    organization_id, direction, description, amount, category, customer_id, quote_id, created_by
  ) VALUES (
    p_organization_id, 'income', format('Orçamento %s', p_quote_number),
    p_total, 'Recebimento de orçamento', p_customer_id, v_sale_id, auth.uid()
  )
  ON CONFLICT DO NOTHING;

  -- 7. Atualiza sessão de caixa (PDV ou Caixa Geral) com lock atômico
  IF v_session.id IS NOT NULL THEN
    UPDATE public.cash_sessions
       SET total_sales = COALESCE(total_sales, 0) + v_sale_cents,
           total_money = COALESCE(total_money, 0) + CASE WHEN p_payment_method IN ('money', 'other') THEN v_sale_cents ELSE 0 END,
           total_pix = COALESCE(total_pix, 0) + CASE WHEN p_payment_method = 'pix' THEN v_sale_cents ELSE 0 END,
           total_credit_card = COALESCE(total_credit_card, 0) + CASE WHEN p_payment_method = 'credit_card' THEN v_sale_cents ELSE 0 END,
           total_debit_card = COALESCE(total_debit_card, 0) + CASE WHEN p_payment_method = 'debit_card' THEN v_sale_cents ELSE 0 END,
           expected_money = COALESCE(opening_balance, 0)
             + (COALESCE(total_money, 0) + CASE WHEN p_payment_method IN ('money', 'other') THEN v_sale_cents ELSE 0 END)
             + COALESCE(total_additional_entries, 0)
             - COALESCE(total_withdrawals, 0)
             - COALESCE(total_cancellations, 0),
           sales_count = COALESCE(sales_count, 0) + 1,
           updated_at = NOW()
     WHERE id = v_session.id;
  END IF;

  -- 8. Sincroniza com Caixa Geral (/cash) se estiver aberto
  SELECT * INTO v_mgmt_session
    FROM public.cash_sessions
   WHERE organization_id = p_organization_id
     AND status = 'open'
     AND session_type = 'cash_management'
   ORDER BY opened_at DESC
   LIMIT 1
   FOR UPDATE;

  IF v_mgmt_session.id IS NOT NULL THEN
    IF v_session.id IS NULL OR v_mgmt_session.id <> v_session.id THEN
      UPDATE public.cash_sessions
         SET total_sales = COALESCE(total_sales, 0) + v_sale_cents,
             total_money = COALESCE(total_money, 0) + CASE WHEN p_payment_method IN ('money', 'other') THEN v_sale_cents ELSE 0 END,
             total_pix = COALESCE(total_pix, 0) + CASE WHEN p_payment_method = 'pix' THEN v_sale_cents ELSE 0 END,
             total_credit_card = COALESCE(total_credit_card, 0) + CASE WHEN p_payment_method = 'credit_card' THEN v_sale_cents ELSE 0 END,
             total_debit_card = COALESCE(total_debit_card, 0) + CASE WHEN p_payment_method = 'debit_card' THEN v_sale_cents ELSE 0 END,
             expected_money = COALESCE(opening_balance, 0)
               + (COALESCE(total_money, 0) + CASE WHEN p_payment_method IN ('money', 'other') THEN v_sale_cents ELSE 0 END)
               + COALESCE(total_additional_entries, 0)
               - COALESCE(total_withdrawals, 0)
               - COALESCE(total_cancellations, 0),
             sales_count = COALESCE(sales_count, 0) + 1,
             updated_at = NOW()
       WHERE id = v_mgmt_session.id;
    END IF;

    v_payment_label := CASE p_payment_method
      WHEN 'money' THEN 'Dinheiro'
      WHEN 'pix' THEN 'PIX'
      WHEN 'credit_card' THEN 'Cartão de Crédito'
      WHEN 'debit_card' THEN 'Cartão de Débito'
      WHEN 'on_credit' THEN 'A Prazo / Crediário'
      ELSE 'Outro'
    END;
    v_pdv_label := CASE
      WHEN p_is_pdv THEN format(' [%s]', COALESCE(NULLIF(p_register_name, ''), 'PDV'))
      ELSE ' [Nova Venda]'
    END;
    v_reason_text := format('Venda %s%s • %s', p_quote_number, v_pdv_label, v_payment_label);

    INSERT INTO public.cash_session_movements (
      organization_id, session_id, type, amount, reason, created_by
    ) VALUES (
      p_organization_id, v_mgmt_session.id, 'supply', v_sale_cents, v_reason_text, auth.uid()
    );
  END IF;

  v_result := jsonb_build_object(
    'saleId', v_sale_id,
    'saleNumber', p_quote_number
  );

  IF v_clean_key IS NOT NULL THEN
    UPDATE public.idempotency_keys
       SET status = 'completed',
           resource_id = v_sale_id,
           response_payload = v_result,
           updated_at = NOW()
     WHERE id = v_idem.id;
  END IF;

  RETURN jsonb_build_object('success', true, 'idempotent_replay', false, 'data', v_result);
END;
$$;

REVOKE ALL ON FUNCTION public.create_sale_atomic(UUID, TEXT, UUID, TEXT, NUMERIC, NUMERIC, NUMERIC, TEXT, TEXT, UUID, UUID, TEXT, UUID, TEXT, JSONB, JSONB, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_sale_atomic(UUID, TEXT, UUID, TEXT, NUMERIC, NUMERIC, NUMERIC, TEXT, TEXT, UUID, UUID, TEXT, UUID, TEXT, JSONB, JSONB, BOOLEAN) TO authenticated;
