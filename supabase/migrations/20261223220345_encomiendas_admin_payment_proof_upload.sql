-- Both customers and authorized super admins can submit a proof into the same review queue.
ALTER TABLE public.fivip_shipment_payment_requests
 ADD COLUMN submitted_by uuid REFERENCES auth.users(id),
 ADD COLUMN source text NOT NULL DEFAULT 'CUSTOMER' CHECK(source IN ('CUSTOMER','ADMIN'));
UPDATE public.fivip_shipment_payment_requests SET submitted_by=customer_id WHERE submitted_by IS NULL;
ALTER TABLE public.fivip_shipment_payment_requests
 ALTER COLUMN customer_id DROP NOT NULL,
 ALTER COLUMN submitted_by SET NOT NULL,
 ADD CONSTRAINT shipment_payment_customer_source CHECK(source='ADMIN' OR (customer_id IS NOT NULL AND submitted_by=customer_id));
CREATE FUNCTION fivip_envios_private.payment_admin(p_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(auth.uid() IS NOT NULL AND public.fivip_is_super_admin() IS TRUE
 AND public.fivip_can_manage_company('4b3e0add-49d9-4657-9952-2ba6c3ee3c7a') IS TRUE
 AND EXISTS(SELECT 1 FROM public.encomiendas e WHERE e.id=p_id AND e.company_id='4b3e0add-49d9-4657-9952-2ba6c3ee3c7a' AND e.source_system='V6'),false)
$$;
REVOKE ALL ON FUNCTION fivip_envios_private.payment_admin(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION fivip_envios_private.payment_admin(uuid) TO authenticated;
CREATE POLICY shipment_payment_admin_upload ON storage.objects FOR INSERT TO authenticated WITH CHECK (
 bucket_id='fivip-shipment-payments' AND (storage.foldername(name))[1]=(select auth.uid())::text
 AND name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'
 AND fivip_envios_private.payment_admin(CASE WHEN (storage.foldername(name))[2] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN (storage.foldername(name))[2]::uuid END)
);
CREATE POLICY shipment_payment_linked_customer_read ON storage.objects FOR SELECT TO authenticated USING (
 bucket_id='fivip-shipment-payments' AND EXISTS(SELECT 1 FROM public.fivip_shipment_payment_requests r WHERE r.proof_path=name AND r.customer_id=(select auth.uid()))
);
CREATE OR REPLACE FUNCTION fivip_envios_private.payment_methods(p_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE methods jsonb;
BEGIN
 IF NOT (fivip_envios_private.payment_owner(p_id) OR fivip_envios_private.payment_admin(p_id)) THEN RAISE EXCEPTION 'No autorizado' USING errcode='42501'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',a.id,'currency',c.currency_code,'method',a.method_name,'label',a.account_label,'holder',a.account_holder,'details',a.account_details,'instructions',a.instructions,'rate',CASE WHEN c.currency_code='USD' THEN 1 ELSE s.tipo_cambio_pen_cobro END) ORDER BY c.currency_code,a.method_name),'[]'::jsonb) INTO methods
 FROM public.fivip_remittance_accounts a JOIN public.fivip_remittance_channels c ON c.id=a.channel_id JOIN public.encomiendas s ON s.id=p_id
 WHERE c.company_id='4b3e0add-49d9-4657-9952-2ba6c3ee3c7a' AND a.active AND a.receive_enabled AND c.receive_enabled AND c.channel_code='general'
 AND nullif(trim(a.account_details),'') IS NOT NULL AND ((c.country_code='PE' AND c.currency_code='PEN') OR c.currency_code='USD')
 AND NOT (lower(a.method_name) LIKE '%paypal%' OR lower(a.account_label) LIKE '%paypal%');
 RETURN methods;
END $$;
CREATE OR REPLACE FUNCTION fivip_envios_private.submit_payment(p_shipment uuid,p_account uuid,p_amount numeric,p_reference text,p_proof text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s public.encomiendas%rowtype; m jsonb; rate numeric; req uuid; ref text:=btrim(p_reference); v_admin boolean; v_customer uuid;
BEGIN
 v_admin:=fivip_envios_private.payment_admin(p_shipment);
 IF NOT (v_admin OR fivip_envios_private.payment_owner(p_shipment)) THEN RAISE EXCEPTION 'No autorizado' USING errcode='42501'; END IF;
 SELECT * INTO s FROM public.encomiendas WHERE id=p_shipment FOR UPDATE;
 SELECT id INTO req FROM public.fivip_shipment_payment_requests WHERE proof_path=p_proof AND submitted_by=auth.uid() AND shipment_id=p_shipment;
 IF req IS NOT NULL THEN RETURN req; END IF;
 IF s.estado NOT IN ('Recibida','En preparación') OR coalesce(s.importe_cobro_usd,0)<=0 OR fivip_envios_private.dispatch_paid(s.id,s.company_id,s.importe_cobro_usd) THEN RAISE EXCEPTION 'La encomienda no admite nuevos abonos'; END IF;
 SELECT v INTO m FROM jsonb_array_elements(fivip_envios_private.payment_methods(p_shipment)) v WHERE v->>'id'=p_account::text;
 IF m IS NULL THEN RAISE EXCEPTION 'Forma de pago no disponible'; END IF;
 rate:=CASE WHEN m->>'currency'='USD' THEN 1 ELSE s.tipo_cambio_pen_cobro END;
 IF rate IS NULL OR rate<=0 OR p_amount IS NULL OR p_amount='NaN'::numeric OR p_amount<=0 OR p_amount>10000000 OR p_amount<>round(p_amount,2) OR round(p_amount/rate,2)<=0 OR ref IS NULL OR length(ref) NOT BETWEEN 3 AND 150 THEN RAISE EXCEPTION 'Importe o referencia incorrectos'; END IF;
 IF p_proof IS NULL OR p_proof NOT LIKE auth.uid()::text||'/'||p_shipment::text||'/%' OR NOT EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='fivip-shipment-payments' AND o.name=p_proof AND o.owner_id=auth.uid()::text) THEN RAISE EXCEPTION 'Adjunta tu comprobante'; END IF;
 IF v_admin THEN
  SELECT u.id INTO v_customer FROM auth.users u JOIN public.customer_profiles p ON p.id=u.id
   WHERE u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL
   AND (s.premium_cliente=u.id OR (s.premium_cliente IS NULL AND lower(btrim(s.remitente_email))=lower(u.email) AND u.email<>''))
   ORDER BY u.id LIMIT 1;
 ELSE v_customer:=auth.uid(); END IF;
 INSERT INTO public.fivip_shipment_payment_requests(company_id,shipment_id,customer_id,submitted_by,source,account_id,method_snapshot,currency,amount,pen_per_usd,reference,proof_path)
 VALUES(s.company_id,s.id,v_customer,auth.uid(),CASE WHEN v_admin THEN 'ADMIN' ELSE 'CUSTOMER' END,p_account,m-'details'-'instructions'-'holder',m->>'currency',p_amount,rate,ref,p_proof) RETURNING id INTO req;
 INSERT INTO public.fivip_notifications(company_id,audience,event_type,entity_id,title,body)
 VALUES(s.company_id,'manager','shipment_payment_received',req,'Abono de encomienda · '||coalesce(s.codigo_env,s.codigo),left(s.remitente_nombre||' · '||p_amount::text||' '||(m->>'currency')||' · Verifica el ingreso real.',300));
 RETURN req;
END $$;
CREATE OR REPLACE FUNCTION fivip_envios_private.review_payment(p_id uuid,p_approve boolean,p_note text,p_day date) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r public.fivip_shipment_payment_requests%rowtype; s public.encomiendas%rowtype; balance numeric; note text:=btrim(coalesce(p_note,''));
BEGIN
 IF auth.uid() IS NULL OR public.fivip_is_super_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'No autorizado' USING errcode='42501'; END IF;
 SELECT * INTO r FROM public.fivip_shipment_payment_requests WHERE id=p_id FOR UPDATE;
 IF NOT FOUND OR public.fivip_can_manage_company(r.company_id) IS DISTINCT FROM true THEN RAISE EXCEPTION 'No autorizado'; END IF;
 IF r.status<>'PENDING' THEN RETURN r.status; END IF;
 SELECT * INTO s FROM public.encomiendas WHERE id=r.shipment_id FOR UPDATE;
 IF p_approve IS NULL OR length(note)>300 OR (NOT p_approve AND length(note)<3) THEN RAISE EXCEPTION 'Indica el motivo'; END IF;
 IF p_approve THEN
  IF s.estado='Devuelta' OR coalesce(s.importe_cobro_usd,0)<=0 OR (r.currency='PEN' AND r.pen_per_usd IS DISTINCT FROM s.tipo_cambio_pen_cobro) THEN RAISE EXCEPTION 'Revisa la cotización y estado antes de aprobar'; END IF;
  INSERT INTO public.fivip_shipment_cash_entries(id,company_id,shipment_id,kind,currency,amount,pen_per_usd,entry_day,reference)
  VALUES(r.id,r.company_id,r.shipment_id,'payment',r.currency,r.amount,r.pen_per_usd,p_day,'Abono APP · '||r.reference);
  UPDATE public.fivip_shipment_payment_requests SET status='APPROVED',cash_entry_id=r.id,reviewed_at=now(),reviewed_by=auth.uid(),review_note=note WHERE id=r.id;
 ELSE
  UPDATE public.fivip_shipment_payment_requests SET status='REJECTED',reviewed_at=now(),reviewed_by=auth.uid(),review_note=note WHERE id=r.id;
 END IF;
 SELECT greatest(s.importe_cobro_usd-coalesce(sum(CASE WHEN reversal_of IS NULL THEN amount_usd ELSE -amount_usd END),0),0) INTO balance FROM public.fivip_shipment_cash_entries WHERE shipment_id=s.id AND company_id=s.company_id AND kind='payment';
 IF r.customer_id IS NOT NULL THEN
 INSERT INTO public.fivip_notifications(company_id,audience,customer_id,event_type,entity_id,title,body)
 VALUES(s.company_id,'customer',r.customer_id,'shipment_payment_reviewed',r.id,CASE WHEN p_approve THEN 'Abono confirmado' ELSE 'Abono rechazado' END,
 left(coalesce(s.codigo_env,s.codigo)||' · '||r.amount::text||' '||r.currency||CASE WHEN p_approve THEN ' · Saldo: US$ '||balance::text ELSE ' · '||note END,300));
 END IF;
 RETURN CASE WHEN p_approve THEN 'APPROVED' ELSE 'REJECTED' END;
END $$;
