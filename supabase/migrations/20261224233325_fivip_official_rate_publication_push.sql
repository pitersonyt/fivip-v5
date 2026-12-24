-- Broadcast only real changes to the officially published FIVIP commercial rates.
-- The current PushToggle explicitly registers a device on opt-in and deletes it on opt-out.
-- Respect the announcement preference in addition to that per-device subscription.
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
  IF n.event_type='fx_rates_published' THEN
   v_title:=n.title;
   v_body:=n.body;
   v_url:=CASE n.audience WHEN 'agent' THEN '/agente/tasas' WHEN 'manager' THEN '/empresa/tasas/'||n.company_id::text ELSE '/cliente/tasas' END;
  END IF;
  FOR v_device IN
  SELECT d.endpoint,d.user_id,d.p256dh,d.auth FROM public.fivip_push_devices d
  WHERE (p_only_user IS NULL OR d.user_id=p_only_user)
  AND (p_device_key IS NULL OR md5(d.endpoint)=p_device_key)
  AND (n.event_type<>'fx_rates_published' OR NOT EXISTS (
   SELECT 1 FROM public.notification_preferences np WHERE np.user_id=d.user_id AND np.announcements_enabled IS FALSE
  ))
  AND CASE WHEN n.audience='agent' THEN EXISTS (
   SELECT 1 FROM public.fivip_agents a WHERE a.id=n.agent_id AND a.company_id=n.company_id AND a.user_id=d.user_id AND a.status='active'
  ) WHEN n.audience='manager' THEN public.fivip_push_manager_allowed(d.user_id,n.company_id) AND ((left(n.event_type,7)<>'fazzil_' AND n.event_type<>'shipment_payment_received') OR EXISTS(SELECT 1 FROM public.admin_users au WHERE au.user_id=d.user_id AND au.role='SUPER_ADMIN' AND au.active)) WHEN n.audience='customer' THEN d.user_id=n.customer_id
  ELSE false END
 LOOP
  BEGIN
   SELECT net.http_post(
    url:=case when n.event_type='fx_rates_published' or left(n.event_type,5)='zoom_' or left(n.event_type,7)='fazzil_' or left(n.event_type,7)='prereg_' or left(n.event_type,17)='shipment_payment_' then 'https://fivip-pro-gestion.vercel.app/api/fivip-push' else 'https://fivip-v5-development-git-fivip-v6-superapp-fivip-corp.vercel.app/api/fivip-push' end,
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

CREATE OR REPLACE FUNCTION public.fivip_fx_commercial_snapshot(p_rates jsonb)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_array(r.country_code,r.currency_code,r.payment_channel,r.standard_rate,r.premium_rate,r.agent_rate)
 ORDER BY r.country_code,r.currency_code,r.payment_channel),'[]'::jsonb)
 FROM jsonb_to_recordset(p_rates) AS r(country_code text,currency_code text,payment_channel text,standard_rate numeric,premium_rate numeric,agent_rate numeric)
$$;
REVOKE ALL ON FUNCTION public.fivip_fx_commercial_snapshot(jsonb) FROM PUBLIC, anon, authenticated;

CREATE UNIQUE INDEX IF NOT EXISTS fivip_fx_notice_agent_once ON public.fivip_notifications(company_id,agent_id,entity_id) WHERE event_type='fx_rates_published' AND audience='agent';
CREATE UNIQUE INDEX IF NOT EXISTS fivip_fx_notice_manager_once ON public.fivip_notifications(company_id,entity_id) WHERE event_type='fx_rates_published' AND audience='manager';

CREATE OR REPLACE FUNCTION public.fivip_notify_fx_publication()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 previous_rates jsonb;
 local_hour int;
 notice_title text:='FIVIP PRO · Tasas actualizadas';
 notice_body text;
BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.fivip_companies c WHERE c.id=NEW.company_id AND c.slug='fivip' AND c.company_type='principal') THEN RETURN NEW; END IF;
 SELECT p.rates INTO previous_rates FROM public.fivip_fx_publications p
 WHERE p.company_id=NEW.company_id AND p.id<>NEW.id AND p.published_at<=NEW.published_at
 ORDER BY p.published_at DESC,p.id DESC LIMIT 1;
 IF FOUND AND public.fivip_fx_commercial_snapshot(previous_rates)=public.fivip_fx_commercial_snapshot(NEW.rates) THEN RETURN NEW; END IF;
 local_hour:=extract(hour FROM NEW.published_at AT TIME ZONE 'America/Lima');
 notice_body:='Ya están disponibles las tasas de '||CASE WHEN local_hour<12 THEN 'la mañana' WHEN local_hour<19 THEN 'la tarde' ELSE 'la noche' END||'. Consulta las tasas vigentes en la app antes de enviar.';
 -- Managers already receive company-scoped push notices; create only one for this publication.
 IF EXISTS (SELECT 1 FROM public.fivip_push_devices d WHERE public.fivip_push_manager_allowed(d.user_id,NEW.company_id) AND NOT EXISTS (SELECT 1 FROM public.notification_preferences np WHERE np.user_id=d.user_id AND np.announcements_enabled IS FALSE)) THEN
  INSERT INTO public.fivip_notifications(company_id,audience,event_type,entity_id,title,body)
  VALUES(NEW.company_id,'manager','fx_rates_published',NEW.id,notice_title,notice_body) ON CONFLICT DO NOTHING;
 END IF;
 -- Each registered user is notified once for their appropriate app role.
 INSERT INTO public.fivip_notifications(company_id,agent_id,audience,event_type,entity_id,title,body)
 SELECT NEW.company_id,a.id,'agent','fx_rates_published',NEW.id,notice_title,notice_body
 FROM (SELECT DISTINCT ON (a.user_id) a.id,a.user_id FROM public.fivip_agents a
 WHERE a.company_id=NEW.company_id AND a.status='active' ORDER BY a.user_id,a.id) a
 WHERE EXISTS (SELECT 1 FROM public.fivip_push_devices d WHERE d.user_id=a.user_id)
 AND NOT public.fivip_push_manager_allowed(a.user_id,NEW.company_id)
 AND NOT EXISTS (SELECT 1 FROM public.notification_preferences np WHERE np.user_id=a.user_id AND np.announcements_enabled IS FALSE)
 ON CONFLICT DO NOTHING;

 INSERT INTO public.fivip_notifications(company_id,customer_id,audience,event_type,entity_id,title,body)
 SELECT NEW.company_id,c.id,'customer','fx_rates_published',NEW.id,notice_title,notice_body
 FROM public.customer_profiles c
 WHERE EXISTS (SELECT 1 FROM public.fivip_push_devices d WHERE d.user_id=c.id)
 AND NOT public.fivip_push_manager_allowed(c.id,NEW.company_id)
 AND NOT EXISTS (SELECT 1 FROM public.fivip_agents a WHERE a.user_id=c.id AND a.company_id=NEW.company_id AND a.status='active')
 AND NOT EXISTS (SELECT 1 FROM public.notification_preferences np WHERE np.user_id=c.id AND np.announcements_enabled IS FALSE)
 ON CONFLICT DO NOTHING;
 RETURN NEW;
EXCEPTION WHEN OTHERS THEN
 RAISE WARNING 'FIVIP: no se pudieron generar los avisos de publicación de tasas (%).',SQLSTATE;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.fivip_notify_fx_publication() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS fivip_fx_publication_notify ON public.fivip_fx_publications;
CREATE TRIGGER fivip_fx_publication_notify AFTER INSERT ON public.fivip_fx_publications FOR EACH ROW EXECUTE FUNCTION public.fivip_notify_fx_publication();
