-- New requests only: no retroactive expiry or payment/state mutations.
ALTER TABLE public.fivip_customer_remittance_requests ADD COLUMN IF NOT EXISTS quote_expires_at timestamptz;
ALTER TABLE public.fivip_customer_remittance_requests ALTER COLUMN quote_expires_at SET DEFAULT (now()+interval '30 minutes');

CREATE TABLE public.fivip_operation_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, company_id uuid NOT NULL, entity_id uuid NOT NULL,
 entity_type text NOT NULL, actor_id uuid, changed_at timestamptz NOT NULL DEFAULT now(),
 before_status text, after_status text, before_amount numeric, after_amount numeric
);
ALTER TABLE public.fivip_operation_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.fivip_operation_audit FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.fivip_operation_audit TO authenticated;
CREATE POLICY operation_audit_manager ON public.fivip_operation_audit FOR SELECT TO authenticated USING (public.fivip_can_manage_company(company_id));
CREATE INDEX operation_audit_company_time ON public.fivip_operation_audit(company_id,changed_at DESC);
CREATE FUNCTION public.fivip_record_operation_audit() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF TG_OP='UPDATE' AND (OLD.status,OLD.gross_amount,OLD.destination_amount) IS NOT DISTINCT FROM (NEW.status,NEW.gross_amount,NEW.destination_amount) THEN RETURN NEW; END IF;
 INSERT INTO public.fivip_operation_audit(company_id,entity_id,entity_type,actor_id,before_status,after_status,before_amount,after_amount)
 VALUES (NEW.company_id,NEW.id,TG_TABLE_NAME,auth.uid(),CASE WHEN TG_OP='UPDATE' THEN OLD.status END,NEW.status,CASE WHEN TG_OP='UPDATE' THEN OLD.gross_amount END,NEW.gross_amount);
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.fivip_record_operation_audit() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER fivip_audit_customer_request AFTER INSERT OR UPDATE ON public.fivip_customer_remittance_requests FOR EACH ROW EXECUTE FUNCTION public.fivip_record_operation_audit();
CREATE TRIGGER fivip_audit_remittance AFTER INSERT OR UPDATE ON public.fivip_remittances FOR EACH ROW EXECUTE FUNCTION public.fivip_record_operation_audit();

-- Same storage fingerprint and size is a warning, never a payment decision.
CREATE FUNCTION public.fivip_review_payment_flags(p_company_id uuid,p_ids uuid[]) RETURNS TABLE(request_id uuid,duplicate_capture boolean,late_proof boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR public.fivip_can_manage_company(p_company_id) IS DISTINCT FROM true THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;
 IF coalesce(cardinality(p_ids),0)>100 THEN RAISE EXCEPTION 'Demasiadas solicitudes'; END IF;
 RETURN QUERY
 SELECT r.id, EXISTS(SELECT 1 FROM public.fivip_customer_remittance_requests r2 JOIN storage.objects s2 ON s2.bucket_id='fivip-customer-payments' AND s2.name=r2.payment_proof_path WHERE r2.company_id=r.company_id AND r2.id<>r.id AND s.metadata->>'eTag' IS NOT NULL AND s.metadata->>'size' IS NOT NULL AND s2.metadata->>'eTag'=s.metadata->>'eTag' AND s2.metadata->>'size'=s.metadata->>'size'), coalesce(r.payment_proof_at>r.quote_expires_at,false)
 FROM public.fivip_customer_remittance_requests r LEFT JOIN storage.objects s ON s.bucket_id='fivip-customer-payments' AND s.name=r.payment_proof_path WHERE r.company_id=p_company_id AND r.id=ANY(p_ids);
END $$;
REVOKE ALL ON FUNCTION public.fivip_review_payment_flags(uuid,uuid[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fivip_review_payment_flags(uuid,uuid[]) TO authenticated;

-- Reconciled profit, each month/day with known valuation counts.
CREATE FUNCTION public.fivip_operations_summary(p_company_id uuid,p_day date) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb; tv jsonb;
BEGIN
 IF auth.uid() IS NULL OR public.fivip_can_manage_company(p_company_id) IS DISTINCT FROM true THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;
 IF p_day IS NULL THEN RAISE EXCEPTION 'Fecha inválida'; END IF;
 WITH ranges(label,start_day,end_day) AS (VALUES ('Hoy',p_day,p_day),('Ayer',p_day-1,p_day-1),('Este mes',date_trunc('month',p_day)::date,p_day),('Mes anterior', (date_trunc('month',p_day)-interval '1 month')::date, date_trunc('month',p_day)::date-1)),
 metrics AS (SELECT x.label,x.start_day,x.end_day,count(d.id) completed,count(d.profit_usdt) valued,sum(d.profit_usdt) profit FROM ranges x LEFT JOIN public.fivip_remittance_profit_detail d ON d.company_id=p_company_id AND d.day BETWEEN x.start_day AND x.end_day GROUP BY x.label,x.start_day,x.end_day)
 SELECT jsonb_agg(to_jsonb(metrics) ORDER BY end_day DESC,start_day DESC) INTO result FROM metrics;
 IF public.fivip_is_super_admin() THEN
 SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) INTO tv FROM (
 SELECT i.provider,count(*) accounts,sum(i.cost_usd) cost, sum(r.price_usd) revenue, sum(r.price_usd-i.cost_usd) margin
 FROM public.fazzil_requests r JOIN public.fazzil_inventory i ON i.request_id=r.id
 WHERE r.status='CONFIRMED' AND r.payment_verified_at IS NOT NULL AND r.price_usd>0 AND r.payment_verified_at >= date_trunc('month',p_day)::date::timestamp AT TIME ZONE 'America/Lima' AND r.payment_verified_at < (p_day+1)::timestamp AT TIME ZONE 'America/Lima'
 GROUP BY i.provider) t;
 END IF;
 RETURN jsonb_build_object('remittances',result,'fazzil',tv);
END $$;
REVOKE ALL ON FUNCTION public.fivip_operations_summary(uuid,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fivip_operations_summary(uuid,date) TO authenticated;

-- Daily manager-only report at 09:00 Lima about the previous complete day.
CREATE FUNCTION public.fivip_daily_operations_notice() RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE d date:=(now() AT TIME ZONE 'America/Lima')::date-1; n integer;
BEGIN
 INSERT INTO public.fivip_notifications(company_id,audience,event_type,entity_id,title,body)
 SELECT c.id,'manager','daily_operations_summary',md5(c.id::text||d::text||'daily_operations_summary')::uuid,'FIVIP · Resumen diario '||to_char(d,'DD/MM'),
 'Remesas completadas: '||count(p.id)||' · Valoradas: '||count(p.profit_usdt)||' · Resultado USDT: '||coalesce(round(sum(p.profit_usdt),2)::text,'sin valoración')||'. Consulta el centro de control.'
 FROM public.fivip_companies c LEFT JOIN public.fivip_remittance_profit_detail p ON p.company_id=c.id AND p.day=d
 WHERE c.slug='fivip' AND c.company_type='principal' AND NOT EXISTS(SELECT 1 FROM public.fivip_notifications n WHERE n.company_id=c.id AND n.event_type='daily_operations_summary' AND n.entity_id=md5(c.id::text||d::text||'daily_operations_summary')::uuid)
 GROUP BY c.id ON CONFLICT DO NOTHING;
 GET DIAGNOSTICS n=ROW_COUNT; RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.fivip_daily_operations_notice() FROM PUBLIC,anon,authenticated;
SELECT cron.schedule('fivip-daily-operations-notice','0 14 * * *','SELECT public.fivip_daily_operations_notice();');

-- Referral attribution only. No credits, commissions or automatic payouts.
CREATE TABLE public.fivip_referral_codes(user_id uuid PRIMARY KEY REFERENCES public.customer_profiles(id),code uuid NOT NULL UNIQUE DEFAULT gen_random_uuid());
CREATE TABLE public.fivip_referral_attribution(invited_id uuid PRIMARY KEY REFERENCES public.customer_profiles(id),inviter_id uuid NOT NULL REFERENCES public.customer_profiles(id),created_at timestamptz NOT NULL DEFAULT now(),CHECK(invited_id<>inviter_id));
ALTER TABLE public.fivip_referral_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fivip_referral_attribution ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.fivip_referral_codes,public.fivip_referral_attribution FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.fivip_my_referral() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); c uuid;
BEGIN
 IF u IS NULL OR NOT EXISTS(SELECT 1 FROM public.customer_profiles WHERE id=u) OR NOT EXISTS(SELECT 1 FROM auth.users WHERE id=u AND email_confirmed_at IS NOT NULL) THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;
 INSERT INTO public.fivip_referral_codes(user_id) VALUES(u) ON CONFLICT DO NOTHING;
 SELECT code INTO c FROM public.fivip_referral_codes WHERE user_id=u;
 RETURN jsonb_build_object('code',c,'registered',(SELECT count(*) FROM public.fivip_referral_attribution WHERE inviter_id=u),'completed',(SELECT count(*) FROM public.fivip_referral_attribution a WHERE a.inviter_id=u AND EXISTS(SELECT 1 FROM public.fivip_remittances r WHERE r.customer_user_id=a.invited_id AND r.completed_at IS NOT NULL AND r.voided_at IS NULL AND r.refunded_at IS NULL AND r.cancelled_at IS NULL)));
END $$;
CREATE FUNCTION public.fivip_claim_referral(p_code uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); inviter uuid;
BEGIN
 IF u IS NULL OR NOT EXISTS(SELECT 1 FROM public.customer_profiles WHERE id=u) OR NOT EXISTS(SELECT 1 FROM auth.users WHERE id=u AND email_confirmed_at IS NOT NULL AND created_at>=now()-interval '24 hours') THEN RETURN false; END IF;
 SELECT user_id INTO inviter FROM public.fivip_referral_codes WHERE code=p_code;
 IF inviter IS NULL OR inviter=u OR EXISTS(SELECT 1 FROM public.fivip_remittances WHERE customer_user_id=u) THEN RETURN false; END IF;
 INSERT INTO public.fivip_referral_attribution(invited_id,inviter_id) VALUES(u,inviter) ON CONFLICT DO NOTHING;
 RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.fivip_my_referral(),public.fivip_claim_referral(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fivip_my_referral(),public.fivip_claim_referral(uuid) TO authenticated;
