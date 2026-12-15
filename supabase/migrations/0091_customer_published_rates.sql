BEGIN;
CREATE OR REPLACE FUNCTION public.fivip_customer_published_rates()
RETURNS TABLE (
  published_at timestamptz,
  country_code text,
  currency_code text,
  payment_channel text,
  plan_code text,
  rate_ves numeric
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_plan text;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.customer_profiles p
    WHERE p.id = auth.uid()
  ) OR NOT EXISTS (
    SELECT 1 FROM auth.users u
    WHERE u.id = auth.uid() AND u.email_confirmed_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE = '42501';
  END IF;
  v_plan := public.fivip_effective_plan()::text;
  IF v_plan IS NULL OR v_plan NOT IN ('STANDARD','PREMIUM') THEN
    RAISE EXCEPTION 'Membresia no disponible';
  END IF;
  RETURN QUERY
  WITH latest AS (
    SELECT p.published_at, p.rates
    FROM public.fivip_fx_publications p
    JOIN public.fivip_companies c ON c.id = p.company_id
    WHERE c.slug = 'fivip' AND c.company_type = 'principal'
    ORDER BY p.published_at DESC, p.id DESC
    LIMIT 1
  ), commercial AS (
    SELECT l.published_at AS at,
      r.country_code AS country, r.currency_code AS currency,
      r.payment_channel AS channel,
      CASE WHEN v_plan = 'PREMIUM' THEN r.premium_rate
           ELSE r.standard_rate END AS rate
    FROM latest l
    CROSS JOIN LATERAL jsonb_to_recordset(l.rates) AS r(
      country_code text, currency_code text, payment_channel text,
      standard_rate numeric, premium_rate numeric
    )
  )
  SELECT x.at,x.country,x.currency,x.channel,v_plan,x.rate
  FROM commercial x
  WHERE x.rate > 0 AND x.rate < 100000000000
  AND x.country IS NOT NULL AND x.currency IS NOT NULL
  AND x.channel IS NOT NULL
  ORDER BY x.country,x.currency,x.channel;
END;
$function$;
REVOKE ALL ON FUNCTION public.fivip_customer_published_rates()
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fivip_customer_published_rates()
TO authenticated;
DO $audit$
BEGIN
 IF has_function_privilege('anon','public.fivip_customer_published_rates()','EXECUTE')
 OR NOT has_function_privilege('authenticated','public.fivip_customer_published_rates()','EXECUTE') THEN
  RAISE EXCEPTION 'Permisos invalidos';
 END IF;
END;
$audit$;
COMMIT;
SELECT 'PASO 9.1 - TASAS COMERCIALES HABILITADAS' AS estado,
  (SELECT count(*) FROM public.fivip_fx_publications p
   JOIN public.fivip_companies c ON c.id=p.company_id
   WHERE c.slug='fivip' AND c.company_type='principal') AS publicaciones;
