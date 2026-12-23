-- Private customer payment proofs and administrator verification into the existing cash ledger.
CREATE TABLE public.fivip_shipment_payment_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 company_id uuid NOT NULL REFERENCES public.fivip_companies(id),
 shipment_id uuid NOT NULL REFERENCES public.encomiendas(id),
 customer_id uuid NOT NULL REFERENCES auth.users(id),
 account_id uuid NOT NULL REFERENCES public.fivip_remittance_accounts(id),
 method_snapshot jsonb NOT NULL,
 currency text NOT NULL CHECK (currency IN ('USD','PEN')),
 amount numeric(14,2) NOT NULL CHECK (amount>0 AND amount<>'NaN'::numeric),
 pen_per_usd numeric(14,8) NOT NULL CHECK (pen_per_usd>0 AND pen_per_usd<>'NaN'::numeric),
 reference text NOT NULL CHECK (length(reference) BETWEEN 3 AND 150),
 proof_path text NOT NULL UNIQUE,
 status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED','REJECTED')),
 created_at timestamptz NOT NULL DEFAULT now(),
 reviewed_at timestamptz,
 reviewed_by uuid REFERENCES auth.users(id),
 review_note text,
 cash_entry_id uuid UNIQUE REFERENCES public.fivip_shipment_cash_entries(id),
 CHECK ((status='APPROVED')=(cash_entry_id IS NOT NULL))
);
CREATE INDEX shipment_payment_customer_idx ON public.fivip_shipment_payment_requests(customer_id,shipment_id,created_at);
CREATE INDEX shipment_payment_queue_idx ON public.fivip_shipment_payment_requests(company_id,status,created_at);
CREATE UNIQUE INDEX shipment_payment_reference_unique ON public.fivip_shipment_payment_requests(account_id,lower(regexp_replace(reference,'[[:space:]]','','g'))) WHERE status IN ('PENDING','APPROVED');
ALTER TABLE public.fivip_shipment_payment_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.fivip_shipment_payment_requests FROM public,anon,authenticated;
GRANT SELECT ON public.fivip_shipment_payment_requests TO authenticated;
CREATE POLICY shipment_payment_read ON public.fivip_shipment_payment_requests FOR SELECT TO authenticated USING (
 customer_id=(select auth.uid()) OR ((select public.fivip_is_super_admin()) AND public.fivip_can_manage_company(company_id))
);
INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
VALUES('fivip-shipment-payments','fivip-shipment-payments',false,5242880,ARRAY['image/jpeg','image/png','image/webp']);
CREATE FUNCTION fivip_envios_private.payment_owner(p_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.encomiendas e JOIN auth.users u ON u.id=auth.uid()
 JOIN public.customer_profiles p ON p.id=u.id
 WHERE e.id=p_id AND e.company_id='4b3e0add-49d9-4657-9952-2ba6c3ee3c7a' AND e.source_system='V6'
 AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL
 AND (e.premium_cliente=u.id OR (e.premium_cliente IS NULL AND lower(btrim(e.remitente_email))=lower(u.email) AND u.email<>''))
 AND NOT public.fivip_is_super_admin() AND NOT EXISTS(SELECT 1 FROM public.fivip_my_agent_access()) AND NOT EXISTS(SELECT 1 FROM public.fivip_my_company_access()));
$$;
REVOKE ALL ON FUNCTION fivip_envios_private.payment_owner(uuid) FROM PUBLIC,anon,authenticated;
GRANT USAGE ON SCHEMA fivip_envios_private TO authenticated;
GRANT EXECUTE ON FUNCTION fivip_envios_private.payment_owner(uuid) TO authenticated;
CREATE POLICY shipment_payment_upload ON storage.objects FOR INSERT TO authenticated WITH CHECK (
 bucket_id='fivip-shipment-payments' AND (storage.foldername(name))[1]=(select auth.uid())::text
 AND name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'
 AND fivip_envios_private.payment_owner(CASE WHEN (storage.foldername(name))[2] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN (storage.foldername(name))[2]::uuid END)
);
CREATE POLICY shipment_payment_read ON storage.objects FOR SELECT TO authenticated USING (
 bucket_id='fivip-shipment-payments' AND ((storage.foldername(name))[1]=(select auth.uid())::text OR
 ((select public.fivip_is_super_admin()) AND EXISTS(SELECT 1 FROM public.fivip_shipment_payment_requests r WHERE r.proof_path=name AND public.fivip_can_manage_company(r.company_id))))
);
CREATE FUNCTION fivip_envios_private.payment_methods(p_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE methods jsonb;
BEGIN
 IF NOT fivip_envios_private.payment_owner(p_id) THEN RAISE EXCEPTION 'No autorizado' USING errcode='42501'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',a.id,'currency',c.currency_code,'method',a.method_name,'label',a.account_label,'holder',a.account_holder,'details',a.account_details,'instructions',a.instructions,'rate',CASE WHEN c.currency_code='USD' THEN 1 ELSE s.tipo_cambio_pen_cobro END) ORDER BY c.currency_code,a.method_name),'[]'::jsonb) INTO methods
 FROM public.fivip_remittance_accounts a JOIN public.fivip_remittance_channels c ON c.id=a.channel_id JOIN public.encomiendas s ON s.id=p_id
 WHERE c.company_id='4b3e0add-49d9-4657-9952-2ba6c3ee3c7a' AND a.active AND a.receive_enabled AND c.receive_enabled AND c.channel_code='general'
 AND nullif(trim(a.account_details),'') IS NOT NULL AND ((c.country_code='PE' AND c.currency_code='PEN') OR c.currency_code='USD')
 AND NOT (lower(a.method_name) LIKE '%paypal%' OR lower(a.account_label) LIKE '%paypal%');
 RETURN methods;
END $$;
CREATE FUNCTION fivip_envios_private.submit_payment(p_shipment uuid,p_account uuid,p_amount numeric,p_reference text,p_proof text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s public.encomiendas%rowtype; m jsonb; rate numeric; req uuid; ref text:=btrim(p_reference);
BEGIN
 IF NOT fivip_envios_private.payment_owner(p_shipment) THEN RAISE EXCEPTION 'No autorizado' USING errcode='42501'; END IF;
 SELECT * INTO s FROM public.encomiendas WHERE id=p_shipment FOR UPDATE;
 SELECT id INTO req FROM public.fivip_shipment_payment_requests WHERE proof_path=p_proof AND customer_id=auth.uid() AND shipment_id=p_shipment;
 IF req IS NOT NULL THEN RETURN req; END IF;
 IF s.estado NOT IN ('Recibida','En preparación') OR coalesce(s.importe_cobro_usd,0)<=0 OR fivip_envios_private.dispatch_paid(s.id,s.company_id,s.importe_cobro_usd) THEN RAISE EXCEPTION 'La encomienda no admite nuevos abonos'; END IF;
 SELECT v INTO m FROM jsonb_array_elements(fivip_envios_private.payment_methods(p_shipment)) v WHERE v->>'id'=p_account::text;
 IF m IS NULL THEN RAISE EXCEPTION 'Forma de pago no disponible'; END IF;
 rate:=CASE WHEN m->>'currency'='USD' THEN 1 ELSE s.tipo_cambio_pen_cobro END;
 IF rate IS NULL OR rate<=0 OR p_amount IS NULL OR p_amount='NaN'::numeric OR p_amount<=0 OR p_amount>10000000 OR p_amount<>round(p_amount,2) OR round(p_amount/rate,2)<=0 OR ref IS NULL OR length(ref) NOT BETWEEN 3 AND 150 THEN RAISE EXCEPTION 'Importe o referencia incorrectos'; END IF;
 IF p_proof IS NULL OR p_proof NOT LIKE auth.uid()::text||'/'||p_shipment::text||'/%' OR NOT EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='fivip-shipment-payments' AND o.name=p_proof AND o.owner_id=auth.uid()::text) THEN RAISE EXCEPTION 'Adjunta tu comprobante'; END IF;
 INSERT INTO public.fivip_shipment_payment_requests(company_id,shipment_id,customer_id,account_id,method_snapshot,currency,amount,pen_per_usd,reference,proof_path)
 VALUES(s.company_id,s.id,auth.uid(),p_account,m-'details'-'instructions'-'holder',m->>'currency',p_amount,rate,ref,p_proof) RETURNING id INTO req;
 INSERT INTO public.fivip_notifications(company_id,audience,event_type,entity_id,title,body)
 VALUES(s.company_id,'manager','shipment_payment_received',req,'Abono de encomienda · '||coalesce(s.codigo_env,s.codigo),left(s.remitente_nombre||' · '||p_amount::text||' '||(m->>'currency')||' · Verifica el ingreso real.',300));
 RETURN req;
END $$;
CREATE FUNCTION fivip_envios_private.review_payment(p_id uuid,p_approve boolean,p_note text,p_day date) RETURNS text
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
 INSERT INTO public.fivip_notifications(company_id,audience,customer_id,event_type,entity_id,title,body)
 VALUES(s.company_id,'customer',r.customer_id,'shipment_payment_reviewed',r.id,CASE WHEN p_approve THEN 'Abono confirmado' ELSE 'Abono rechazado' END,
 left(coalesce(s.codigo_env,s.codigo)||' · '||r.amount::text||' '||r.currency||CASE WHEN p_approve THEN ' · Saldo: US$ '||balance::text ELSE ' · '||note END,300));
 RETURN CASE WHEN p_approve THEN 'APPROVED' ELSE 'REJECTED' END;
END $$;
REVOKE ALL ON FUNCTION fivip_envios_private.payment_methods(uuid),fivip_envios_private.submit_payment(uuid,uuid,numeric,text,text),fivip_envios_private.review_payment(uuid,boolean,text,date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION fivip_envios_private.payment_methods(uuid),fivip_envios_private.submit_payment(uuid,uuid,numeric,text,text),fivip_envios_private.review_payment(uuid,boolean,text,date) TO authenticated;
CREATE FUNCTION public.fivip_shipment_payment_methods(p_id uuid) RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$ SELECT fivip_envios_private.payment_methods(p_id) $$;
CREATE FUNCTION public.fivip_submit_shipment_payment(p_shipment uuid,p_account uuid,p_amount numeric,p_reference text,p_proof text) RETURNS uuid LANGUAGE sql SET search_path='' AS $$ SELECT fivip_envios_private.submit_payment(p_shipment,p_account,p_amount,p_reference,p_proof) $$;
CREATE FUNCTION public.fivip_review_shipment_payment(p_id uuid,p_approve boolean,p_note text,p_day date) RETURNS text LANGUAGE sql SET search_path='' AS $$ SELECT fivip_envios_private.review_payment(p_id,p_approve,p_note,p_day) $$;
REVOKE ALL ON FUNCTION public.fivip_shipment_payment_methods(uuid),public.fivip_submit_shipment_payment(uuid,uuid,numeric,text,text),public.fivip_review_shipment_payment(uuid,boolean,text,date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fivip_shipment_payment_methods(uuid),public.fivip_submit_shipment_payment(uuid,uuid,numeric,text,text),public.fivip_review_shipment_payment(uuid,boolean,text,date) TO authenticated;
-- Include the payment due in the existing receipt notice, without backfilling historical notifications.
CREATE FUNCTION fivip_envios_private.shipment_notice_amount() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s public.encomiendas%rowtype;
BEGIN
 IF NEW.event_type='zoom_shipment_registered' AND NEW.audience='customer' THEN
  SELECT * INTO s FROM public.encomiendas WHERE id=NEW.entity_id AND company_id=NEW.company_id;
  IF s.importe_cobro_usd>0 THEN
   NEW.body:=left('Encomienda recibida. Total a pagar: US$ '||s.importe_cobro_usd::text||CASE WHEN s.importe_cobro_pen>0 THEN ' / S/ '||s.importe_cobro_pen::text ELSE '' END||'. Puedes enviar uno o varios abonos en Mis encomiendas.',300);
  END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION fivip_envios_private.shipment_notice_amount() FROM PUBLIC,anon,authenticated;
CREATE POLICY shipment_payment_manager_notice_admin_only ON public.fivip_notifications AS RESTRICTIVE FOR SELECT TO authenticated USING (
 event_type<>'shipment_payment_received' OR audience<>'manager' OR (select public.fivip_is_super_admin())
);
CREATE TRIGGER shipment_notice_amount BEFORE INSERT ON public.fivip_notifications FOR EACH ROW EXECUTE FUNCTION fivip_envios_private.shipment_notice_amount();
CREATE OR REPLACE FUNCTION public.fivip_dispatch_push_device(p_notification_id uuid, p_only_user uuid, p_device_key text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
 n public.fivip_notifications%ROWTYPE;
 v_secret text;
 v_bypass text;
 v_device record;
 v_request bigint;
 v_count integer:=0;
 v_agent text;
 v_type text;
 v_title text;
 v_body text;
 v_url text;
 v_ref text;
 v_receipt public.fivip_agent_receipts%ROWTYPE;
 v_remittance public.fivip_remittances%ROWTYPE;
BEGIN
 SELECT * INTO n FROM public.fivip_notifications WHERE id=p_notification_id;
 IF NOT FOUND THEN RETURN 0; END IF;
 SELECT decrypted_secret INTO v_secret FROM vault.decrypted_secrets WHERE name='fivip_push_webhook_secret' LIMIT 1;
 SELECT decrypted_secret INTO v_bypass FROM vault.decrypted_secrets WHERE name='fivip_vercel_bypass_secret' LIMIT 1;
 IF v_secret IS NULL OR v_bypass IS NULL THEN RETURN 0; END IF;
 SELECT left(a.display_name,70) INTO v_agent FROM public.fivip_agents a WHERE a.id=n.agent_id AND a.company_id=n.company_id;
 v_ref:=' #'||upper(left(replace(n.entity_id::text,'-',''),8));
 v_title:=n.title;
 v_body:='Operacion'||v_ref||'. Abre FIVIP para consultar.';
 v_url:=CASE WHEN n.audience='agent' THEN '/agente/remesas' ELSE '/remittances/historial' END;
 IF n.event_type LIKE 'receipt\_%' ESCAPE '\' THEN
  v_url:=CASE WHEN n.audience='agent' THEN '/agente/billetera' ELSE '/empresa/billeteras' END;
  SELECT * INTO v_receipt FROM public.fivip_agent_receipts WHERE id=n.entity_id AND company_id=n.company_id AND agent_id=n.agent_id;
  IF FOUND THEN
   v_type:=CASE WHEN v_receipt.currency_code='EUR' THEN 'Euros' ELSE 'Zelle' END;
   IF n.audience='manager' THEN
    v_title:='Nuevo '||CASE WHEN v_receipt.currency_code='EUR' THEN 'pago EUR' ELSE 'Zelle' END||' · '||coalesce(v_agent,'Agente');
    v_body:='Recibido: '||round(v_receipt.gross_amount,2)::text||' '||v_receipt.currency_code||'. Pendiente de aprobacion.'||v_ref;
   ELSE
    v_title:=v_type||CASE n.event_type WHEN 'receipt_confirmed' THEN ' aprobado' WHEN 'receipt_rejected' THEN ' rechazado' WHEN 'receipt_voided' THEN ' anulado' ELSE ' - actualizacion' END;
    v_body:='Recepcion: '||round(v_receipt.gross_amount,2)::text||' '||v_receipt.currency_code||'.';
    IF n.event_type='receipt_confirmed' AND v_receipt.credited_amount IS NOT NULL THEN
     v_body:=v_body||' Acreditado: '||round(v_receipt.credited_amount,2)::text||' '||coalesce(v_receipt.credit_currency_code,v_receipt.currency_code)||'.';
    ELSIF n.event_type='receipt_rejected' OR n.event_type='receipt_voided' THEN
     v_body:=v_body||' Consulta el motivo en tu billetera.';
    END IF;
    v_body:=v_body||v_ref;
   END IF;
  END IF;
 ELSIF n.event_type IN ('debt_due_soon','debt_due_today','debt_overdue') AND n.audience='manager' THEN
  v_url:='/empresa/deudas';
  v_body:='Revisa el vencimiento y saldo pendiente en Deudas.'||v_ref;
 ELSIF n.event_type LIKE 'remittance\_%' ESCAPE '\' THEN
  SELECT * INTO v_remittance FROM public.fivip_remittances WHERE id=n.entity_id AND company_id=n.company_id;
  IF n.audience='manager' THEN v_title:=n.title||' · '||coalesce(v_agent,'Cliente directo'); END IF;
  IF FOUND THEN
   v_body:='Remesa'||v_ref||'. '||n.title||'. Abre FIVIP para ver el detalle.';
  END IF;
 END IF;

  -- FIVIP_CUSTOMER_PUSH_96
  IF n.audience='customer' AND n.event_type IN ('zoom_demo_pickup','zoom_demo_delivered') THEN
   v_url:='/cliente/encomiendas'; v_title:='FIVIP PRO · PRUEBA'; v_body:=CASE WHEN n.event_type='zoom_demo_pickup' THEN 'Demostración: paquete disponible para retirar.' ELSE 'Demostración: entrega confirmada.' END;
  ELSIF n.audience='customer' AND n.event_type IN ('zoom_ready_for_pickup','zoom_delivered') THEN
   v_url:='/cliente/encomiendas'; v_title:='FIVIP PRO'; v_body:=CASE WHEN n.event_type='zoom_ready_for_pickup' THEN 'Tu paquete está disponible para retirar. Consulta los detalles.' ELSE 'Entrega confirmada. Consulta los detalles de tu envío.' END;
  ELSIF n.audience='customer' AND left(n.event_type,5)='zoom_' THEN
   v_url:='/cliente/encomiendas'; v_title:='FIVIP PRO'; v_body:=left(split_part(n.title,' · ',1),80)||'. Abre Mis encomiendas para consultar.';
  ELSIF n.audience='customer' THEN
   v_url:='/cliente/solicitudes'; v_title:='FIVIP PRO'; v_body:='Tienes una actualizacion de tu remesa. Abre tu cuenta para consultar.';
  ELSIF n.event_type='customer_request_created' THEN
   v_url:='/empresa/remesas/solicitudes'; v_title:=n.title; v_body:='Capture recibido. Verifica el deposito antes de procesar.';
  END IF;
  IF n.event_type IN ('commission_requested','commission_paid','commission_closed') THEN
   v_url:=CASE WHEN n.audience='agent' THEN '/agente/comisiones' ELSE '/empresa/comisiones' END;
   v_title:=n.title;
   v_body:=coalesce(n.body,CASE WHEN n.audience='agent' THEN 'Consulta tu liquidación quincenal por Binance Pay.' ELSE 'Revisa la liquidación quincenal de comisiones en FIVIP.' END);
  END IF;
  IF n.event_type='customer_registered' AND n.audience='manager' THEN
   v_url:='/clientes'; v_title:='Nuevo usuario registrado';
   v_body:='Una persona confirmó su cuenta en FIVIP. Abre la app para revisar sus datos.';
  END IF;
  IF left(n.event_type,7)='prereg_' AND n.audience='manager' THEN
   v_url:='/encomiendas/pre-registros'; v_title:=n.title;
   v_body:=coalesce(n.body,'Consulta los detalles de la encomienda en FIVIP PRO.');
  END IF;
  IF left(n.event_type,7)='fazzil_' AND n.audience='manager' THEN
   v_url:='/entretenimiento/fazzil?solicitud='||n.entity_id::text; v_title:=n.title;
   v_body:=coalesce(fivip_fazzil_private.notice_summary(n.entity_id),n.body,'Nueva solicitud. Revisa FAZZIL TV.');
  END IF;
  IF left(n.event_type,7)='fazzil_' AND n.audience='customer' THEN
   v_url:='/cliente/fazzil?solicitud='||n.entity_id::text; v_title:=n.title; v_body:=coalesce(n.body,'Consulta tu solicitud FAZZIL TV.');
  END IF;
  IF n.audience='customer' AND n.event_type='zoom_shipment_registered' THEN
   v_url:='/cliente/encomiendas/pagos?id='||n.entity_id::text; v_title:=n.title; v_body:=coalesce(n.body,'Consulta tu encomienda.');
  END IF;
  IF n.event_type='shipment_payment_received' AND n.audience='manager' THEN
   v_url:='/empresa/encomiendas/pagos?id='||n.entity_id::text; v_title:=n.title; v_body:=n.body;
  END IF;
  IF n.event_type='shipment_payment_reviewed' AND n.audience='customer' THEN
   v_url:='/cliente/encomiendas'; v_title:=n.title; v_body:=n.body;
  END IF;
  FOR v_device IN
  SELECT d.endpoint,d.user_id,d.p256dh,d.auth FROM public.fivip_push_devices d
  WHERE (p_only_user IS NULL OR d.user_id=p_only_user)
  AND (p_device_key IS NULL OR md5(d.endpoint)=p_device_key)
  AND CASE WHEN n.audience='agent' THEN EXISTS (
   SELECT 1 FROM public.fivip_agents a WHERE a.id=n.agent_id AND a.company_id=n.company_id AND a.user_id=d.user_id AND a.status='active'
  ) WHEN n.audience='manager' THEN public.fivip_push_manager_allowed(d.user_id,n.company_id) AND ((left(n.event_type,7)<>'fazzil_' AND n.event_type<>'shipment_payment_received') OR EXISTS(SELECT 1 FROM public.admin_users au WHERE au.user_id=d.user_id AND au.role='SUPER_ADMIN' AND au.active)) WHEN n.audience='customer' THEN d.user_id=n.customer_id
  ELSE false END
 LOOP
  BEGIN
   SELECT net.http_post(
    url:=case when left(n.event_type,5)='zoom_' or left(n.event_type,7)='fazzil_' or left(n.event_type,7)='prereg_' or left(n.event_type,17)='shipment_payment_' then 'https://fivip-pro-gestion.vercel.app/api/fivip-push' else 'https://fivip-v5-development-git-fivip-v6-superapp-fivip-corp.vercel.app/api/fivip-push' end,
    body:=jsonb_build_object('endpoint',v_device.endpoint,'p256dh',v_device.p256dh,'auth',v_device.auth,
      'notice',jsonb_build_object('id',n.id,'title',v_title,'body',v_body,'url',v_url)),
    headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||v_secret,'x-vercel-protection-bypass',v_bypass),
    timeout_milliseconds:=15000
   ) INTO v_request;
   INSERT INTO public.fivip_push_dispatch_log(notification_id,user_id,request_id,device_key) VALUES(n.id,v_device.user_id,v_request,md5(v_device.endpoint));
   v_count:=v_count+1;
  EXCEPTION WHEN OTHERS THEN RAISE WARNING 'FIVIP push: no se pudo encolar un dispositivo';
  END;
 END LOOP;
 RETURN v_count;
END $function$;
