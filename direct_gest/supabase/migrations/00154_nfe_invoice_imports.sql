-- 00154_nfe_invoice_imports.sql
-- Histórico de consultas/importações de NF-e por chave de acesso com isolamento multi-tenant
-- e prevenção de duplicidade de entrada no estoque.

CREATE TABLE IF NOT EXISTS public.nfe_invoice_imports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  access_key TEXT NOT NULL CHECK (access_key ~ '^\d{44}$'),
  invoice_number TEXT,
  series TEXT,
  supplier_id UUID,
  supplier_name TEXT,
  supplier_document TEXT,
  issued_at DATE,
  total_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  provider TEXT,
  status TEXT NOT NULL CHECK (status IN ('consulted', 'awaiting_review', 'imported', 'cancelled', 'error')),
  xml_available BOOLEAN NOT NULL DEFAULT false,
  error_message TEXT,
  imported_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  imported_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Impede que uma mesma NF-e (44 dígitos) gere entrada duplicada no estoque da mesma empresa,
-- permitindo novas consultas caso a nota ainda não tenha sido confirmada/importada.
CREATE UNIQUE INDEX IF NOT EXISTS nfe_invoice_imports_org_access_key_imported_idx
  ON public.nfe_invoice_imports (organization_id, access_key)
  WHERE status = 'imported';

CREATE INDEX IF NOT EXISTS nfe_invoice_imports_org_lookup_idx
  ON public.nfe_invoice_imports (organization_id, access_key, created_at DESC);

ALTER TABLE public.inventory_movements
  ADD COLUMN IF NOT EXISTS nfe_access_key TEXT;

CREATE INDEX IF NOT EXISTS inventory_movements_org_nfe_access_key_idx
  ON public.inventory_movements (organization_id, nfe_access_key)
  WHERE nfe_access_key IS NOT NULL;

ALTER TABLE public.nfe_invoice_imports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Membros com acesso podem consultar historico de NF-e"
  ON public.nfe_invoice_imports;
CREATE POLICY "Membros com acesso podem consultar historico de NF-e"
  ON public.nfe_invoice_imports FOR SELECT
  TO authenticated
  USING (
    public.is_org_member(organization_id, auth.uid())
  );

DROP POLICY IF EXISTS "Membros com permissao de estoque podem registrar importacao de NF-e"
  ON public.nfe_invoice_imports;
CREATE POLICY "Membros com permissao de estoque podem registrar importacao de NF-e"
  ON public.nfe_invoice_imports FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_org_member(organization_id, auth.uid())
    AND (
      public.get_user_organization_role(organization_id, auth.uid()) IN ('owner', 'admin')
      OR EXISTS (
        SELECT 1
        FROM public.organization_members member
        WHERE member.organization_id = nfe_invoice_imports.organization_id
          AND member.user_id = auth.uid()
          AND COALESCE(member.inventory_access_level, 3) >= 2
      )
    )
  );

DROP POLICY IF EXISTS "Membros com permissao de estoque podem atualizar importacao de NF-e"
  ON public.nfe_invoice_imports;
CREATE POLICY "Membros com permissao de estoque podem atualizar importacao de NF-e"
  ON public.nfe_invoice_imports FOR UPDATE
  TO authenticated
  USING (
    public.is_org_member(organization_id, auth.uid())
    AND (
      public.get_user_organization_role(organization_id, auth.uid()) IN ('owner', 'admin')
      OR EXISTS (
        SELECT 1
        FROM public.organization_members member
        WHERE member.organization_id = nfe_invoice_imports.organization_id
          AND member.user_id = auth.uid()
          AND COALESCE(member.inventory_access_level, 3) >= 2
      )
    )
  )
  WITH CHECK (
    public.is_org_member(organization_id, auth.uid())
  );
