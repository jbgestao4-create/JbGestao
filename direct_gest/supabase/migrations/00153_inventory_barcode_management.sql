-- 00153_inventory_barcode_management.sql
-- Garante normalização e unicidade multi-tenant de códigos de barras em inventory_items.

ALTER TABLE public.inventory_items
  ADD COLUMN IF NOT EXISTS barcode TEXT;

-- Normaliza espaços em branco e converte strings vazias em NULL
UPDATE public.inventory_items
   SET barcode = NULLIF(btrim(barcode), '')
 WHERE barcode IS NOT NULL
   AND barcode IS DISTINCT FROM NULLIF(btrim(barcode), '');

-- Trigger para normalizar automaticamente o código de barras no backend antes de inserir/atualizar
CREATE OR REPLACE FUNCTION public.normalize_inventory_item_barcode()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.barcode IS NOT NULL THEN
    NEW.barcode := NULLIF(btrim(NEW.barcode), '');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_normalize_inventory_item_barcode ON public.inventory_items;
CREATE TRIGGER trg_normalize_inventory_item_barcode
  BEFORE INSERT OR UPDATE OF barcode ON public.inventory_items
  FOR EACH ROW
  EXECUTE FUNCTION public.normalize_inventory_item_barcode();

-- Garante índice único multi-tenant (organization_id + código de barras normalizado) para itens ativos.
-- Caso existam legados que difiram apenas por maiúsculas/minúsculas, mantém compatibilidade com o índice exato.
DO $$
DECLARE
  has_case_duplicates BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1
      FROM public.inventory_items
     WHERE barcode IS NOT NULL
       AND btrim(barcode) <> ''
       AND deleted_at IS NULL
     GROUP BY organization_id, lower(btrim(barcode))
    HAVING count(*) > 1
  ) INTO has_case_duplicates;

  DROP INDEX IF EXISTS public.inventory_items_org_barcode_key;

  IF has_case_duplicates THEN
    CREATE UNIQUE INDEX inventory_items_org_barcode_key
      ON public.inventory_items (organization_id, barcode)
      WHERE barcode IS NOT NULL AND btrim(barcode) <> '' AND deleted_at IS NULL;
  ELSE
    CREATE UNIQUE INDEX inventory_items_org_barcode_key
      ON public.inventory_items (organization_id, lower(barcode))
      WHERE barcode IS NOT NULL AND btrim(barcode) <> '' AND deleted_at IS NULL;
  END IF;
END;
$$;
