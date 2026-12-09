-- Permite cadastrar taxa de crédito parcelado aplicável a "Todas as parcelas" (installments = 0)
ALTER TABLE public.card_operator_fees
  DROP CONSTRAINT IF EXISTS card_operator_fees_installments_check,
  DROP CONSTRAINT IF EXISTS chk_card_fee_modality_installments;

ALTER TABLE public.card_operator_fees
  ADD CONSTRAINT card_operator_fees_installments_check
    CHECK (installments >= 0),
  ADD CONSTRAINT chk_card_fee_modality_installments
    CHECK (
      (modality IN ('debit', 'credit_cash') AND installments = 1)
      OR (modality = 'credit_installment' AND installments >= 0)
    );
