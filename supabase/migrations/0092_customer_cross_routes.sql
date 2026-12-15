BEGIN;
CREATE OR REPLACE FUNCTION public.fivip_customer_remittance(
 p_origin uuid DEFAULT NULL, p_destination uuid DEFAULT NULL,
 p_amount numeric DEFAULT NULL, p_mode text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $fn$
DECLARE
 v_plan text; v_company uuid;
 v_pub public.fivip_fx_publications%ROWTYPE;
 o public.fivip_remittance_channels%ROWTYPE;
 d public.fivip_remittance_channels%ROWTYPE;
 ro jsonb; rd jsonb;
 ref_o numeric; ref_d numeric; base_rate numeric; target numeric;
 fx numeric; published_rate numeric; gross numeric; payout numeric;
 od integer; dd integer; profit numeric;
 channels jsonb;
BEGIN
 IF auth.uid() IS NULL
 OR public.fivip_is_super_admin() IS DISTINCT FROM false
 OR EXISTS(SELECT 1 FROM public.fivip_my_agent_access())
 OR EXISTS(SELECT 1 FROM public.fivip_my_company_access())
 OR NOT EXISTS(SELECT 1 FROM public.customer_profiles WHERE id=auth.uid())
 OR NOT EXISTS(SELECT 1 FROM auth.users WHERE id=auth.uid() AND email_confirmed_at IS NOT NULL)
 THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;

 v_plan := public.fivip_effective_plan()::text;
 IF v_plan IS NULL OR v_plan NOT IN ('STANDARD','PREMIUM')
 THEN RAISE EXCEPTION 'Membresia no disponible'; END IF;
 SELECT id INTO v_company FROM public.fivip_companies
 WHERE slug='fivip' AND company_type='principal';
 SELECT * INTO v_pub FROM public.fivip_fx_publications
 WHERE company_id=v_company ORDER BY published_at DESC,id DESC LIMIT 1;
 IF v_pub.id IS NULL THEN RAISE EXCEPTION 'No hay tasas publicadas'; END IF;

 IF p_origin IS NULL AND p_destination IS NULL AND p_amount IS NULL AND p_mode IS NULL THEN
   WITH refs AS (
     SELECT c.id,c.country_code,c.currency_code,c.channel_code,c.display_name,
       c.receive_enabled AND COALESCE(c.receive_reference_per_usdt,
          CASE c.reference_source WHEN 'published_ves' THEN v_pub.ves_per_usdt
          WHEN 'published_route' THEN (r.item->>'reference_per_usdt')::numeric END)
          BETWEEN 0.00000001 AND 100000000000 AS can_send,
       c.send_enabled AND COALESCE(c.send_reference_per_usdt,
          CASE c.reference_source WHEN 'published_ves' THEN v_pub.ves_per_usdt
          WHEN 'published_route' THEN (r.item->>'reference_per_usdt')::numeric END)
          BETWEEN 0.00000001 AND 100000000000 AS can_receive
     FROM public.fivip_remittance_channels c
     LEFT JOIN LATERAL (
       SELECT e.item FROM jsonb_array_elements(v_pub.rates) e(item)
       WHERE e.item->>'country_code'=c.country_code
       AND e.item->>'currency_code'=c.currency_code
       AND e.item->>'payment_channel'=c.channel_code LIMIT 1
     ) r ON true
     WHERE c.company_id=v_company
   )
   SELECT COALESCE(jsonb_agg(to_jsonb(x) ORDER BY x.country_code,x.currency_code,x.channel_code),'[]'::jsonb)
   INTO channels FROM refs x WHERE x.can_send OR x.can_receive;
   RETURN jsonb_build_object('channels',channels,'published_at',v_pub.published_at,'plan_code',v_plan);
 END IF;

 IF p_origin IS NULL OR p_destination IS NULL OR p_origin=p_destination
 OR p_amount IS NULL OR NOT (p_amount>0 AND p_amount<=10000000000)
 OR p_mode IS NULL OR p_mode NOT IN ('send','receive')
 THEN RAISE EXCEPTION 'Datos de cotizacion invalidos'; END IF;
 SELECT * INTO o FROM public.fivip_remittance_channels WHERE id=p_origin AND company_id=v_company;
 SELECT * INTO d FROM public.fivip_remittance_channels WHERE id=p_destination AND company_id=v_company;
 IF o.id IS NULL OR d.id IS NULL OR o.receive_enabled IS DISTINCT FROM true OR d.send_enabled IS DISTINCT FROM true
 THEN RAISE EXCEPTION 'Ruta no disponible'; END IF;
 SELECT e.item INTO ro FROM jsonb_array_elements(v_pub.rates) e(item)
 WHERE e.item->>'country_code'=o.country_code AND e.item->>'currency_code'=o.currency_code
 AND e.item->>'payment_channel'=o.channel_code;
 SELECT e.item INTO rd FROM jsonb_array_elements(v_pub.rates) e(item)
 WHERE e.item->>'country_code'=d.country_code AND e.item->>'currency_code'=d.currency_code
 AND e.item->>'payment_channel'=d.channel_code;
 ref_o:=COALESCE(o.receive_reference_per_usdt,CASE o.reference_source WHEN 'published_ves' THEN v_pub.ves_per_usdt WHEN 'published_route' THEN (ro->>'reference_per_usdt')::numeric END);
 ref_d:=COALESCE(d.send_reference_per_usdt,CASE d.reference_source WHEN 'published_ves' THEN v_pub.ves_per_usdt WHEN 'published_route' THEN (rd->>'reference_per_usdt')::numeric END);
 IF ref_o IS NULL OR ref_d IS NULL OR NOT(ref_o BETWEEN 0.00000001 AND 100000000000 AND ref_d BETWEEN 0.00000001 AND 100000000000)
 THEN RAISE EXCEPTION 'Ruta pendiente de referencia'; END IF;
 base_rate:=ref_d/ref_o;
 target:=CASE WHEN v_plan='PREMIUM' THEN 0.05 ELSE 0.10 END;
 IF d.currency_code='VES' AND ro IS NOT NULL THEN
   published_rate:=(CASE WHEN v_plan='PREMIUM' THEN ro->>'premium_rate' ELSE ro->>'standard_rate' END)::numeric;
   IF published_rate IS NULL OR NOT(published_rate BETWEEN 0.00000001 AND 100000000000)
   THEN RAISE EXCEPTION 'Tasa publicada invalida'; END IF;
 END IF;
 fx:=COALESCE(published_rate,base_rate*(1-target));
 od:=CASE WHEN o.currency_code IN ('CLP','COP') THEN 0 ELSE 2 END;
 dd:=CASE WHEN d.currency_code IN ('CLP','COP') THEN 0 ELSE 2 END;
 IF p_amount<>round(p_amount,CASE WHEN p_mode='send' THEN od ELSE dd END)
 THEN RAISE EXCEPTION 'Decimales invalidos'; END IF;
 IF p_mode='send' THEN gross:=p_amount; payout:=trunc(gross*fx,dd);
 ELSE payout:=p_amount; gross:=ceil(payout/fx*power(10::numeric,od))/power(10::numeric,od); END IF;
 profit:=gross-payout/base_rate;
 IF published_rate IS NULL AND profit<gross*target THEN
   IF p_mode='send' THEN payout:=payout-1/power(10::numeric,dd);
   ELSE gross:=gross+1/power(10::numeric,od); END IF;
   profit:=gross-payout/base_rate;
 END IF;
 IF gross<=0 OR payout<=0 OR gross>10000000000 OR payout>10000000000
 OR profit<=0 OR (published_rate IS NULL AND profit<gross*target)
 THEN RAISE EXCEPTION 'Cotizacion no disponible para este monto'; END IF;
 RETURN jsonb_build_object('gross_amount',gross,'destination_amount',payout,
 'origin_currency',o.currency_code,'destination_currency',d.currency_code,
 'commercial_rate',round(fx,12),'plan_code',v_plan,'published_at',v_pub.published_at);
END;
$fn$;
REVOKE ALL ON FUNCTION public.fivip_customer_remittance(uuid,uuid,numeric,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fivip_customer_remittance(uuid,uuid,numeric,text) TO authenticated;
DO $audit$
BEGIN
 IF has_function_privilege('anon','public.fivip_customer_remittance(uuid,uuid,numeric,text)','EXECUTE')
 OR NOT has_function_privilege('authenticated','public.fivip_customer_remittance(uuid,uuid,numeric,text)','EXECUTE')
 THEN RAISE EXCEPTION 'Permisos invalidos'; END IF;
END;
$audit$;
COMMIT;
SELECT 'PASO 9.2B - RUTAS CRUZADAS HABILITADAS' AS estado;
