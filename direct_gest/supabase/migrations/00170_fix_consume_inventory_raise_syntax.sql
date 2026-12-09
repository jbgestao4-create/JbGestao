-- Migration 00170: Fix PL/pgSQL RAISE syntax error (42601) in consume_inventory_for_approved_quote()
-- Previously had both format string and USING MESSAGE = ..., causing runtime error 42601 instead of INSUFFICIENT_STOCK.

CREATE OR REPLACE FUNCTION public.consume_inventory_for_approved_quote()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  material RECORD;
  before_balance NUMERIC(12, 4);
  after_balance NUMERIC(12, 4);
  origin_status public.quote_status;
BEGIN
  -- Se este registro for uma Venda (origin_quote_id preenchido) derivada de um orçamento já aprovado/concluído,
  -- o estoque já foi baixado na aprovação do orçamento original.
  IF NEW.origin_quote_id IS NOT NULL THEN
    SELECT status INTO origin_status
      FROM public.quotes
     WHERE id = NEW.origin_quote_id
       AND organization_id = NEW.organization_id;
    IF origin_status IN ('approved', 'completed') THEN
      RETURN NEW;
    END IF;
  END IF;

  FOR material IN
    SELECT items.inventory_item_id,
           SUM(items.quantity) AS quantity,
           MAX(stock.name) AS name,
           BOOL_OR(stock.allow_negative_stock) AS allow_negative_stock
      FROM public.quote_items items
      JOIN public.inventory_items stock
        ON stock.organization_id = items.organization_id
       AND stock.id = items.inventory_item_id
     WHERE items.organization_id = NEW.organization_id
       AND items.quote_id = NEW.id
       AND items.inventory_item_id IS NOT NULL
     GROUP BY items.inventory_item_id
     ORDER BY items.inventory_item_id
  LOOP
    SELECT quantity_on_hand INTO before_balance
      FROM public.inventory_items
     WHERE organization_id = NEW.organization_id
       AND id = material.inventory_item_id
     FOR UPDATE;
    IF before_balance < material.quantity AND NOT material.allow_negative_stock THEN
      RAISE EXCEPTION 'INSUFFICIENT_STOCK: %', material.name
        USING ERRCODE = 'P0001';
    END IF;
    after_balance := before_balance - material.quantity;
    PERFORM set_config('jb.inventory_movement', 'on', true);
    UPDATE public.inventory_items
       SET quantity_on_hand = after_balance
     WHERE organization_id = NEW.organization_id
       AND id = material.inventory_item_id;
    PERFORM set_config('jb.inventory_movement', 'off', true);
    INSERT INTO public.inventory_movements (
      organization_id, inventory_item_id, movement_type, quantity,
      balance_before, balance_after, reason, quote_id, user_id
    ) VALUES (
      NEW.organization_id, material.inventory_item_id, 'quote_approval', material.quantity,
      before_balance, after_balance, 'Baixa por aprovação de orçamento',
      NEW.id, auth.uid()
    );
  END LOOP;
  RETURN NEW;
END;
$function$;
