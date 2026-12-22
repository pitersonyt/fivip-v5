-- Country-specific fixed pricing and authenticated private payment receipts.
create table public.fazzil_local_prices (
 country_code text primary key check(country_code ~ '^[A-Z]{2}$'),
 currency text not null check(currency ~ '^[A-Z]{3}$'),
 standard_month numeric(14,2) not null check(standard_month>0),
 premium_month numeric(14,2) not null check(premium_month>0),
 active boolean not null default false
);
alter table public.fazzil_local_prices enable row level security;
revoke all on public.fazzil_local_prices from public,anon,authenticated;
grant select,insert,update on public.fazzil_local_prices to authenticated;
create policy fazzil_price_admin on public.fazzil_local_prices for all to authenticated
 using ((select public.fivip_is_super_admin())) with check ((select public.fivip_is_super_admin()));
insert into public.fazzil_local_prices(country_code,currency,standard_month,premium_month,active) values
 ('CO','COP',15000,30000,true),('AR','ARS',7500,15000,true),
 ('CR','CRC',2000,4000,true),('PA','USD',4,8,true),('EC','USD',4,8,true),('US','USD',4,8,true),
 ('PE','PEN',15,30,true),('CL','CLP',4500,9000,true),('MX','MXN',85,170,true),
 ('VE','VES',4500,9000,true),('EU','EUR',4,8,true);

alter table public.fazzil_requests
 add column payment_country text,
 add column payment_currency text,
 add column payment_amount numeric(14,2),
 add column payment_account_id uuid references public.fivip_remittance_accounts(id),
 add column payment_method_snapshot jsonb,
 add column payment_proof_path text,
 add column payment_submitted_at timestamptz;
alter table public.fazzil_requests add constraint fazzil_payment_complete check (
 (payment_proof_path is null and payment_submitted_at is null and payment_currency is null and payment_amount is null and payment_account_id is null and payment_method_snapshot is null)
 or (payment_proof_path is not null and payment_submitted_at is not null and payment_currency is not null and payment_amount>0 and payment_account_id is not null and payment_method_snapshot is not null and payment_country is not null));
create unique index fazzil_proof_once on public.fazzil_requests(payment_proof_path) where payment_proof_path is not null;
grant select(payment_country,payment_currency,payment_amount,payment_account_id,payment_method_snapshot,payment_proof_path,payment_submitted_at) on public.fazzil_requests to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('fivip-fazzil-payments','fivip-fazzil-payments',false,5242880,array['image/jpeg','image/png','image/webp']);
create policy fazzil_proof_upload on storage.objects for insert to authenticated with check (
 bucket_id='fivip-fazzil-payments' and (storage.foldername(name))[1]=(select auth.uid())::text
 and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'
 and exists(select 1 from public.customer_profiles p where p.id=(select auth.uid())));
create policy fazzil_proof_read on storage.objects for select to authenticated using (
 bucket_id='fivip-fazzil-payments' and (
 (storage.foldername(name))[1]=(select auth.uid())::text or
 ((select public.fivip_is_super_admin()) and exists(select 1 from public.fazzil_requests r where r.payment_proof_path=name))));
create policy fazzil_proof_cleanup on storage.objects for delete to authenticated using (
 bucket_id='fivip-fazzil-payments' and (storage.foldername(name))[1]=(select auth.uid())::text
 and not exists(select 1 from public.fazzil_requests r where r.payment_proof_path=name));

create function fivip_fazzil_private.profile_country(p_country text) returns text
 language sql immutable set search_path='' as $$
 select case lower(trim(coalesce(p_country,'')))
 when 'perú' then 'PE' when 'pe' then 'PE' when 'venezuela' then 'VE' when 've' then 'VE'
 when 'colombia' then 'CO' when 'co' then 'CO' when 'chile' then 'CL' when 'cl' then 'CL'
 when 'estados unidos' then 'US' when 'us' then 'US' when 'argentina' then 'AR' when 'ar' then 'AR'
 when 'méxico' then 'MX' when 'mx' then 'MX' when 'ecuador' then 'EC' when 'ec' then 'EC'
 when 'panamá' then 'PA' when 'pa' then 'PA' when 'costa rica' then 'CR' when 'cr' then 'CR'
 when 'españa' then 'EU' when 'portugal' then 'EU' when 'italia' then 'EU' when 'francia' then 'EU' when 'alemania' then 'EU' when 'es' then 'EU' when 'eu' then 'EU'
 else 'ZZ' end
 $$;
revoke all on function fivip_fazzil_private.profile_country(text) from public,anon,authenticated;

create function fivip_fazzil_private.checkout_options() returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); v_country text; v_price jsonb; options jsonb; stock jsonb;
begin
 if u is null or not exists(select 1 from auth.users where id=u and email_confirmed_at is not null and deleted_at is null)
 or public.fivip_is_super_admin() or exists(select 1 from public.fivip_my_agent_access()) or exists(select 1 from public.fivip_my_company_access()) then raise exception 'Acceso no autorizado'; end if;
 select p.country into v_country from public.customer_profiles p where p.id=u;
 if not found then raise exception 'Perfil no disponible'; end if;
 select to_jsonb(t) into v_price from public.fazzil_local_prices t where t.country_code=fivip_fazzil_private.profile_country(v_country) and t.active;
 select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'currency',c.currency_code,'method',a.method_name,'label',a.account_label,'holder',a.account_holder,'details',a.account_details,'instructions',a.instructions) order by (c.currency_code='USDT'),a.method_name,a.id),'[]'::jsonb) into options
 from public.fivip_remittance_accounts a join public.fivip_remittance_channels c on c.id=a.channel_id
 join public.fivip_companies co on co.id=c.company_id and co.slug='fivip' and co.company_type='principal'
 where a.active and a.receive_enabled and c.receive_enabled and c.channel_code='general'
 and nullif(trim(a.account_details),'') is not null and
 ((c.country_code=fivip_fazzil_private.profile_country(v_country) and c.currency_code=v_price->>'currency')
 or (c.country_code='ZZ' and c.currency_code='USDT'));
 select coalesce(jsonb_object_agg(provider||':'||term_months::text,quantity),'{}'::jsonb) into stock from (select provider,term_months,count(*) quantity from public.fazzil_inventory where request_id is null group by provider,term_months) i;
 return jsonb_build_object('country',v_country,'country_code',fivip_fazzil_private.profile_country(v_country),'price',v_price,'methods',options,'stock',stock);
end $$;

create function fivip_fazzil_private.checkout(p_plan text,p_months integer,p_account uuid,p_amount numeric,p_proof text,p_existing uuid default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare opts jsonb; method jsonb; price jsonb; due numeric; usd numeric; req uuid; rowdata public.fazzil_requests%rowtype; membership text;
begin
 opts:=fivip_fazzil_private.checkout_options();
 if nullif(trim(opts->>'country'),'') is null then raise exception 'Completa tu país de residencia'; end if;
 if p_plan is null or p_months is null or not ((p_plan='PERSONAL' and p_months in (1,3,7)) or (p_plan in ('PREMIUM','MULTI','UPGRADE') and p_months=1)) then raise exception 'Plan inválido'; end if;
 membership:=coalesce(public.fivip_effective_plan(),'STANDARD');
 if p_existing is null and membership='PREMIUM' and p_months=1 then
  if p_plan='PERSONAL' then p_plan:='PREMIUM'; elsif p_plan='MULTI' then p_plan:='UPGRADE'; end if;
 end if;
 if p_plan in ('PREMIUM','UPGRADE') and membership<>'PREMIUM' then raise exception 'Premium no vigente'; end if;
 if p_existing is not null then
  select * into rowdata from public.fazzil_requests where id=p_existing and user_id=auth.uid() for update;
  if not found or rowdata.status<>'PENDING' or rowdata.payment_proof_path is not null or rowdata.plan<>p_plan or rowdata.term_months<>p_months then raise exception 'Solicitud no disponible'; end if;
  usd:=rowdata.price_usd;
 else
  usd:=case p_plan when 'PREMIUM' then 0 when 'UPGRADE' then 4 when 'MULTI' then 8 else case p_months when 1 then 4 when 3 then 12 else 24 end end;
 end if;
 if usd>0 then
  select m into method from jsonb_array_elements(opts->'methods') m where m->>'id'=p_account::text;
  if method is null then raise exception 'Método no disponible'; end if;
  price:=opts->'price';
  due:=case when method->>'currency'='USDT' then usd when p_plan='UPGRADE' then (price->>'premium_month')::numeric/2 when p_plan='MULTI' then (price->>'premium_month')::numeric else (price->>'standard_month')::numeric*case p_months when 7 then 6 else p_months end end;
  due:=round(due,2);
  if due is null or due<=0 or p_amount is distinct from due then raise exception 'Precio cambió; no repitas el pago y consulta a FIVIP'; end if;
  if p_proof is null or p_proof !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$' or split_part(p_proof,'/',1)<>auth.uid()::text
   or not exists(select 1 from storage.objects where bucket_id='fivip-fazzil-payments' and name=p_proof) then raise exception 'Adjunta el comprobante'; end if;
 else
  if p_account is not null or p_proof is not null or coalesce(p_amount,0)<>0 then raise exception 'Beneficio sin pago'; end if;
 end if;
 if p_existing is null then req:=fivip_fazzil_private.submit_order(p_plan,p_months); else req:=p_existing; end if;
 if usd>0 then
  update public.fazzil_requests set payment_country=opts->>'country',payment_currency=method->>'currency',payment_amount=due,payment_account_id=p_account,payment_method_snapshot=method-'details'-'instructions',payment_proof_path=p_proof,payment_submitted_at=now() where id=req;
 else
  update public.fazzil_requests set payment_country=opts->>'country' where id=req;
 end if;
 return req;
end $$;
revoke all on function fivip_fazzil_private.checkout_options(),fivip_fazzil_private.checkout(text,integer,uuid,numeric,text,uuid) from public,anon,authenticated;
grant execute on function fivip_fazzil_private.checkout_options(),fivip_fazzil_private.checkout(text,integer,uuid,numeric,text,uuid) to authenticated;
create function public.fivip_fazzil_checkout_options() returns jsonb language sql security invoker set search_path='' as $$select fivip_fazzil_private.checkout_options()$$;
create function public.fivip_fazzil_checkout(p_plan text,p_months integer,p_account uuid,p_amount numeric,p_proof text,p_existing uuid default null) returns uuid language sql security invoker set search_path='' as $$select fivip_fazzil_private.checkout(p_plan,p_months,p_account,p_amount,p_proof,p_existing)$$;
revoke all on function public.fivip_fazzil_checkout_options(),public.fivip_fazzil_checkout(text,integer,uuid,numeric,text,uuid) from public,anon,authenticated;
grant execute on function public.fivip_fazzil_checkout_options(),public.fivip_fazzil_checkout(text,integer,uuid,numeric,text,uuid) to authenticated;
-- Prevent legacy clients creating paid applications without checkout.
revoke execute on function public.fivip_fazzil_submit_order(text,integer),fivip_fazzil_private.submit_order(text,integer),fivip_fazzil_private.submit_request(text) from authenticated;
revoke execute on function public.fivip_fazzil_submit(text) from authenticated;

create function fivip_fazzil_private.checkout_guard() returns trigger
language plpgsql set search_path='' as $$
begin
 if old.status='PENDING' and new.status='ASSIGNED' and new.price_usd>0
  and (new.payment_proof_path is null or new.payment_submitted_at is null or new.payment_verified_at is null) then
  raise exception 'Verifica el pago y su comprobante antes de asignar';
 end if;
 return new;
end $$;
revoke all on function fivip_fazzil_private.checkout_guard() from public,anon,authenticated;
create trigger fazzil_require_paid_proof before update of status on public.fazzil_requests for each row execute function fivip_fazzil_private.checkout_guard();

create function fivip_fazzil_private.notify_checkout_update() returns trigger
language plpgsql security definer set search_path='' as $$
declare principal uuid; event text; title text; body text;
begin
 select id into strict principal from public.fivip_companies where slug='fivip' and company_type='principal';
 if old.payment_proof_path is null and new.payment_proof_path is not null and old.created_at<now() then
  insert into public.fivip_notifications(company_id,audience,event_type,entity_id,title,body)
  values(principal,'manager','fazzil_payment_received',new.id,'Comprobante FAZZIL TV recibido','Verifica el pago desde Solicitudes FAZZIL TV.');
 end if;
 if old.status=new.status then return new; end if;
 case new.status
 when 'ASSIGNED' then event:='fazzil_access_ready'; title:='Tu cuenta FAZZIL TV está lista'; body:='Abre FAZZIL TV para ver tu acceso privado y las instrucciones de instalación.';
 when 'CONFIRMED' then event:='fazzil_activated'; title:='FAZZIL TV activado'; body:='Consulta la vigencia y tu acceso en FAZZIL TV.';
 when 'REJECTED' then event:='fazzil_rejected'; title:='Solicitud FAZZIL TV no aprobada'; body:='Consulta tu solicitud o contacta con soporte antes de realizar otro pago.';
 else return new; end case;
 insert into public.fivip_notifications(company_id,audience,customer_id,event_type,entity_id,title,body)
 values(principal,'customer',new.user_id,event,new.id,title,body)
 on conflict (customer_id,entity_id,event_type) where audience='customer' do nothing;
 return new;
end $$;
revoke all on function fivip_fazzil_private.notify_checkout_update() from public,anon,authenticated;
create trigger fazzil_checkout_notices after update of status,payment_proof_path on public.fazzil_requests for each row execute function fivip_fazzil_private.notify_checkout_update();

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
  IF left(n.event_type,7)='fazzil_' AND n.audience='manager' THEN
   v_url:='/entretenimiento/fazzil'; v_title:=n.title;
   v_body:=coalesce(n.body,'Nueva solicitud. Revisa FAZZIL TV.');
  END IF;
  IF left(n.event_type,7)='fazzil_' AND n.audience='customer' THEN
   v_url:='/cliente/fazzil'; v_title:=n.title; v_body:=coalesce(n.body,'Consulta tu solicitud FAZZIL TV.');
  END IF;
  FOR v_device IN
  SELECT d.endpoint,d.user_id,d.p256dh,d.auth FROM public.fivip_push_devices d
  WHERE (p_only_user IS NULL OR d.user_id=p_only_user)
  AND (p_device_key IS NULL OR md5(d.endpoint)=p_device_key)
  AND CASE WHEN n.audience='agent' THEN EXISTS (
   SELECT 1 FROM public.fivip_agents a WHERE a.id=n.agent_id AND a.company_id=n.company_id AND a.user_id=d.user_id AND a.status='active'
  ) WHEN n.audience='manager' THEN public.fivip_push_manager_allowed(d.user_id,n.company_id) WHEN n.audience='customer' THEN d.user_id=n.customer_id
  ELSE false END
 LOOP
  BEGIN
   SELECT net.http_post(
    url:=case when left(n.event_type,5)='zoom_' or left(n.event_type,7)='fazzil_' then 'https://fivip-pro-gestion.vercel.app/api/fivip-push' else 'https://fivip-v5-development-git-fivip-v6-superapp-fivip-corp.vercel.app/api/fivip-push' end,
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
