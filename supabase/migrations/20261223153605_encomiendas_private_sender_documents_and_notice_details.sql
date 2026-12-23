-- Private, bounded document storage. Never included in the guest payload, QR or public record.
CREATE SCHEMA IF NOT EXISTS fivip_prereg_private;
REVOKE ALL ON SCHEMA fivip_prereg_private FROM PUBLIC,anon,authenticated;
CREATE TABLE fivip_prereg_private.documents (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 prereg_id uuid UNIQUE REFERENCES public.encomienda_preregistros(id) ON DELETE CASCADE,
 guest_id uuid UNIQUE REFERENCES public.fivip_guest_preregistros(id) ON DELETE CASCADE,
 front bytea NOT NULL CHECK(octet_length(front) BETWEEN 4 AND 286720),
 back bytea NOT NULL CHECK(octet_length(back) BETWEEN 4 AND 286720),
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK ((prereg_id IS NULL) <> (guest_id IS NULL))
);
ALTER TABLE fivip_prereg_private.documents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON fivip_prereg_private.documents FROM PUBLIC,anon,authenticated;
CREATE FUNCTION fivip_prereg_private.save_document(p_id uuid,p_guest boolean,p_document jsonb)
RETURNS void LANGUAGE plpgsql SET search_path='' AS $fn$
DECLARE a bytea; b bytea;
BEGIN
 IF p_document IS NULL OR p_document='null'::jsonb THEN RETURN; END IF;
 IF jsonb_typeof(p_document)<>'object' OR coalesce(length(p_document->>'front'),0) NOT BETWEEN 8 AND 382296 OR coalesce(length(p_document->>'back'),0) NOT BETWEEN 8 AND 382296 THEN RAISE EXCEPTION 'Adjunta las dos caras del documento' USING errcode='22023'; END IF;
 a:=decode(p_document->>'front','base64'); b:=decode(p_document->>'back','base64');
 IF octet_length(a)>286720 OR octet_length(b)>286720 OR substring(a from 1 for 3)<>decode('ffd8ff','hex') OR substring(b from 1 for 3)<>decode('ffd8ff','hex') THEN RAISE EXCEPTION 'Fotos inválidas' USING errcode='22023'; END IF;
 IF p_guest THEN
 INSERT INTO fivip_prereg_private.documents(guest_id,front,back) VALUES(p_id,a,b) ON CONFLICT(guest_id) DO UPDATE SET front=excluded.front,back=excluded.back,created_at=now();
 ELSE
 INSERT INTO fivip_prereg_private.documents(prereg_id,front,back) VALUES(p_id,a,b) ON CONFLICT(prereg_id) DO UPDATE SET front=excluded.front,back=excluded.back,created_at=now();
 END IF;
END $fn$;
REVOKE ALL ON FUNCTION fivip_prereg_private.save_document(uuid,boolean,jsonb) FROM PUBLIC,anon,authenticated;

-- Reuse original validated submission paths; documents commit atomically with the request.
CREATE FUNCTION public.fivip_customer_shipping_with_document(p_details jsonb,p_packages jsonb,p_document jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE v_id uuid;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'No autorizado' USING errcode='42501'; END IF;
 v_id:=public.fivip_customer_submit_shipping(p_details,p_packages);
 PERFORM fivip_prereg_private.save_document(v_id,false,p_document);
 RETURN v_id;
END $fn$;
CREATE FUNCTION public.fivip_agent_shipping_with_document(p_details jsonb,p_packages jsonb,p_document jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE v_id uuid;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'No autorizado' USING errcode='42501'; END IF;
 v_id:=public.fivip_agent_submit_shipping(p_details,p_packages);
 PERFORM fivip_prereg_private.save_document(v_id,false,p_document);
 RETURN v_id;
END $fn$;
CREATE FUNCTION public.fivip_guest_shipping_with_document(p_key text,p_payload jsonb,p_ip_hash text,p_document jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE v_result jsonb;
BEGIN
 -- Original private intake checks the server key, agency, rate limits and payload.
 IF p_payload IS NULL THEN RAISE EXCEPTION 'Solicitud inválida' USING errcode='22023'; END IF;
 v_result:=public.fivip_guest_intake(p_key,p_payload,p_ip_hash);
 PERFORM fivip_prereg_private.save_document((v_result->>'cancel_code')::uuid,true,p_document);
 RETURN v_result;
END $fn$;
REVOKE ALL ON FUNCTION public.fivip_customer_shipping_with_document(jsonb,jsonb,jsonb),public.fivip_agent_shipping_with_document(jsonb,jsonb,jsonb),public.fivip_guest_shipping_with_document(text,jsonb,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fivip_customer_shipping_with_document(jsonb,jsonb,jsonb),public.fivip_agent_shipping_with_document(jsonb,jsonb,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.fivip_guest_shipping_with_document(text,jsonb,text,jsonb) TO anon,authenticated;

CREATE FUNCTION fivip_prereg_private.admin_allowed() RETURNS boolean LANGUAGE sql SET search_path='' AS $fn$
 SELECT auth.uid() IS NOT NULL AND coalesce(public.fivip_is_super_admin(),false) AND coalesce(public.fivip_can_manage_company('4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'),false)
$fn$;
REVOKE ALL ON FUNCTION fivip_prereg_private.admin_allowed() FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.fivip_prereg_document_admin(p_id uuid,p_guest boolean,p_document jsonb DEFAULT NULL,p_read boolean DEFAULT false) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE v_guest uuid; v_name text; v_code text; v_doc fivip_prereg_private.documents%ROWTYPE;
BEGIN
 IF NOT fivip_prereg_private.admin_allowed() THEN RAISE EXCEPTION 'No autorizado' USING errcode='42501'; END IF;
 IF p_guest THEN
 SELECT id,payload->>'remitente_nombre',upper(left(id::text,8)) INTO v_guest,v_name,v_code FROM public.fivip_guest_preregistros WHERE id=p_id;
 ELSE
 SELECT guest_id,remitente_nombre,codigo_env INTO v_guest,v_name,v_code FROM public.encomienda_preregistros WHERE id=p_id AND company_id='4b3e0add-49d9-4657-9952-2ba6c3ee3c7a';
 END IF;
 IF NOT FOUND THEN RETURN NULL; END IF;
 IF p_document IS NOT NULL AND p_document<>'null'::jsonb THEN
 PERFORM fivip_prereg_private.save_document(coalesce(v_guest,p_id),v_guest IS NOT NULL,p_document);
 END IF;
 SELECT * INTO v_doc FROM fivip_prereg_private.documents WHERE (v_guest IS NOT NULL AND guest_id=v_guest) OR (NOT p_guest AND prereg_id=p_id) ORDER BY created_at DESC LIMIT 1;
 RETURN jsonb_build_object('name',v_name,'reference',v_code,'present',v_doc.id IS NOT NULL,'front',CASE WHEN p_read THEN encode(v_doc.front,'base64') ELSE NULL END,'back',CASE WHEN p_read THEN encode(v_doc.back,'base64') ELSE NULL END);
END $fn$;
REVOKE ALL ON FUNCTION public.fivip_prereg_document_admin(uuid,boolean,jsonb,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fivip_prereg_document_admin(uuid,boolean,jsonb,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.fivip_notify_new_preregistro()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE account_name text;
BEGIN
 IF NEW.estado='Pendiente' AND NEW.guest_id IS NULL AND NEW.customer_packages IS NOT NULL AND NEW.company_id IS NOT NULL THEN
  SELECT full_name INTO account_name FROM public.customer_profiles WHERE id=coalesce(NEW.agent_client_id,NEW.user_id);
  INSERT INTO public.fivip_notifications(company_id,audience,event_type,entity_id,title,body)
  VALUES(NEW.company_id,'manager','prereg_created',NEW.id,
    'Nuevo pre-registro · '||coalesce(NEW.codigo_env,'Encomienda'),
    left(concat('Cliente: ',left(coalesce(account_name,NEW.remitente_nombre,'Sin nombre'),85),' · FOB: US$ ',to_char(coalesce(NEW.valor_fob,0),'FM999999999990.00'),' · Destino: ',left(concat_ws(', ',NEW.destinatario_ciudad,NEW.destinatario_estado),80),CASE WHEN account_name IS NOT NULL AND account_name<>NEW.remitente_nombre THEN ' · Remitente: '||left(NEW.remitente_nombre,70) ELSE '' END),300))
  ON CONFLICT DO NOTHING;
 END IF;
 RETURN NEW;
END;
$function$;
CREATE OR REPLACE FUNCTION public.fivip_notify_new_guest_preregistro()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 INSERT INTO public.fivip_notifications(company_id,audience,event_type,entity_id,title,body)
 VALUES('4b3e0add-49d9-4657-9952-2ba6c3ee3c7a','manager','prereg_guest_created',NEW.id,
   'Nuevo pre-registro web · '||upper(left(NEW.id::text,8)),
   left(concat('Remitente: ',left(NEW.payload->>'remitente_nombre',85),' · FOB: US$ ',NEW.payload->>'valor_fob',' · Destino: ',left(concat_ws(', ',NEW.payload->>'destinatario_ciudad',NEW.payload->>'destinatario_estado'),80),' · Enlace público'),300))
 ON CONFLICT DO NOTHING;
 RETURN NEW;
END;
$function$;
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
  FOR v_device IN
  SELECT d.endpoint,d.user_id,d.p256dh,d.auth FROM public.fivip_push_devices d
  WHERE (p_only_user IS NULL OR d.user_id=p_only_user)
  AND (p_device_key IS NULL OR md5(d.endpoint)=p_device_key)
  AND CASE WHEN n.audience='agent' THEN EXISTS (
   SELECT 1 FROM public.fivip_agents a WHERE a.id=n.agent_id AND a.company_id=n.company_id AND a.user_id=d.user_id AND a.status='active'
  ) WHEN n.audience='manager' THEN public.fivip_push_manager_allowed(d.user_id,n.company_id) AND (left(n.event_type,7)<>'fazzil_' OR EXISTS(SELECT 1 FROM public.admin_users au WHERE au.user_id=d.user_id AND au.role='SUPER_ADMIN' AND au.active)) WHEN n.audience='customer' THEN d.user_id=n.customer_id
  ELSE false END
 LOOP
  BEGIN
   SELECT net.http_post(
    url:=case when left(n.event_type,5)='zoom_' or left(n.event_type,7)='fazzil_' or left(n.event_type,7)='prereg_' then 'https://fivip-pro-gestion.vercel.app/api/fivip-push' else 'https://fivip-v5-development-git-fivip-v6-superapp-fivip-corp.vercel.app/api/fivip-push' end,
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
