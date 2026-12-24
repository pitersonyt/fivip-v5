-- Read-only operation detail using the reconciled ledger view; no payment mutation.
CREATE OR REPLACE FUNCTION public.fivip_control_remittance_detail(p_company_id uuid,p_from date,p_to date,p_page integer DEFAULT 1)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 IF auth.uid() IS NULL OR public.fivip_can_manage_company(p_company_id) IS DISTINCT FROM true THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;
 IF p_from IS NULL OR p_to IS NULL OR p_from>p_to OR p_to-p_from>366 OR p_page IS NULL OR p_page<1 OR p_page>10000 THEN RAISE EXCEPTION 'Período o página inválida'; END IF;
 WITH scoped AS MATERIALIZED (
  SELECT d.id,d.day,d.country_code,d.currency_code,d.destination_country_code,d.destination_currency_code,d.plan,
  d.received_usdt,d.payout_usdt,d.bank_fee_usdt,d.agent_cost_usdt,d.profit_usdt,d.quoted_profit,
  r.gross_amount,r.destination_amount,r.actual_bank_fee_destination,
  (d.currency_code='COP') AS provider_cost_review
  FROM public.fivip_remittance_profit_detail d JOIN public.fivip_remittances r ON r.id=d.id AND r.company_id=d.company_id
  WHERE d.company_id=p_company_id AND d.day BETWEEN p_from AND p_to
 ), page AS (SELECT * FROM scoped ORDER BY day DESC,id DESC LIMIT 50 OFFSET ((p_page-1)*50))
 SELECT jsonb_build_object('total',(SELECT count(*) FROM scoped),'rows',coalesce((SELECT jsonb_agg(to_jsonb(p) ORDER BY p.day DESC,p.id DESC) FROM page p),'[]'::jsonb)) INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.fivip_control_remittance_detail(uuid,date,date,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fivip_control_remittance_detail(uuid,date,date,integer) TO authenticated;

-- Renewal reminders for confirmed paid plans only; retain existing customer-specific RLS and push dispatch.
-- A newer pending/assigned/confirmed order supersedes the old renewal reminder.
CREATE OR REPLACE FUNCTION public.fivip_fazzil_renewal_reminders()
RETURNS integer LANGUAGE plpgsql SET search_path='' AS $$
DECLARE today date:=(now() AT TIME ZONE 'America/Lima')::date; inserted integer;
BEGIN
 INSERT INTO public.fivip_notifications(company_id,customer_id,audience,event_type,entity_id,title,body)
 SELECT c.id,r.user_id,'customer',CASE WHEN (r.expires_at AT TIME ZONE 'America/Lima')::date=today THEN 'fazzil_renewal_today' ELSE 'fazzil_renewal_due' END,r.id,
 CASE WHEN (r.expires_at AT TIME ZONE 'America/Lima')::date=today THEN 'FAZZIL TV · Tu plan vence hoy' ELSE 'FAZZIL TV · Próximo vencimiento' END,
 'Tu plan vence el '||to_char(r.expires_at AT TIME ZONE 'America/Lima','DD/MM/YYYY')||'. Entra en FAZZIL TV para consultar o solicitar la renovación. No se realizará ningún cobro automático.'
 FROM public.fazzil_requests r CROSS JOIN public.fivip_companies c
 WHERE c.slug='fivip' AND c.company_type='principal' AND r.status='CONFIRMED' AND r.plan IN ('PERSONAL','MULTI','UPGRADE')
 AND (r.expires_at AT TIME ZONE 'America/Lima')::date BETWEEN today AND today+3
 AND NOT EXISTS (SELECT 1 FROM public.fazzil_requests n WHERE n.user_id=r.user_id AND (n.created_at,n.id)>(r.created_at,r.id) AND n.status IN ('PENDING','ASSIGNED','CONFIRMED'))
 AND NOT EXISTS (SELECT 1 FROM public.notification_preferences np WHERE np.user_id=r.user_id AND np.announcements_enabled IS FALSE)
 ON CONFLICT DO NOTHING;
 GET DIAGNOSTICS inserted=ROW_COUNT;
 RETURN inserted;
END $$;
REVOKE ALL ON FUNCTION public.fivip_fazzil_renewal_reminders() FROM PUBLIC,anon,authenticated;
SELECT cron.schedule('fivip-fazzil-renewal-reminders','0 14 * * *','SELECT public.fivip_fazzil_renewal_reminders();');
