-- ============================================================================
-- 00186: Reset de métricas de acesso + contagem exclusiva por IP único
-- ============================================================================

-- 1. Zera todos os acessos anteriores conforme solicitado
TRUNCATE TABLE public.site_access_logs;

-- 2. Garante unicidade por IP no banco (o mesmo IP nunca é contado duas vezes)
CREATE UNIQUE INDEX IF NOT EXISTS idx_site_access_logs_unique_ip
  ON public.site_access_logs (ip_address);

-- 3. Atualiza record_site_visit para ignorar IPs já registrados ou inválidos
CREATE OR REPLACE FUNCTION public.record_site_visit(
  p_ip TEXT,
  p_path TEXT DEFAULT '/',
  p_user_agent TEXT DEFAULT NULL,
  p_referrer TEXT DEFAULT NULL,
  p_is_mobile BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_inserted_id UUID;
  v_clean_ip TEXT;
BEGIN
  v_clean_ip := NULLIF(TRIM(p_ip), '');

  IF v_clean_ip IS NULL OR lower(v_clean_ip) IN ('desconhecido', 'visitante online', 'unknown') THEN
    RETURN jsonb_build_object('success', false, 'skipped', true, 'reason', 'invalid_ip');
  END IF;

  INSERT INTO public.site_access_logs (
    ip_address,
    path,
    user_agent,
    referrer,
    is_mobile,
    created_at
  )
  VALUES (
    v_clean_ip,
    COALESCE(NULLIF(TRIM(p_path), ''), '/'),
    p_user_agent,
    p_referrer,
    COALESCE(p_is_mobile, FALSE),
    NOW()
  )
  ON CONFLICT (ip_address) DO NOTHING
  RETURNING id INTO v_inserted_id;

  IF v_inserted_id IS NULL THEN
    RETURN jsonb_build_object('success', true, 'already_counted', true);
  END IF;

  RETURN jsonb_build_object('success', true, 'id', v_inserted_id, 'already_counted', false);
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;
