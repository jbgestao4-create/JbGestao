-- 00185_cash_payments_idempotency_and_rpc.sql
-- Garante a coluna idempotency_key em cash_payments e a assinatura com 9 parametros
-- de record_cash_payment (compativel com cashService.registerPayment).

ALTER TABLE public.cash_payments
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_cash_payments_idempotency
  ON public.cash_payments (organization_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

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
