-- Optional customer-owned shipping address; existing profiles remain valid.
alter table public.customer_profiles add column if not exists shipping_address text check (char_length(shipping_address)<=300);
grant select (shipping_address), update (shipping_address) on public.customer_profiles to authenticated;
CREATE OR REPLACE FUNCTION fivip_bank_internal.agent_submit_shipping(p_details jsonb, p_packages jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); client_email text; a public.zoom_agencias%rowtype; k text; p jsonb; declarations jsonb:='[]'; smart_text text; supplied jsonb; fob numeric:=0; n int; result uuid; mode text; address text; agent uuid; client_id uuid;
begin
 if u is null then raise exception 'Acceso no autorizado' using errcode='42501'; end if;
 select id into agent from public.fivip_agents where user_id=u and company_id='4b3e0add-49d9-4657-9952-2ba6c3ee3c7a' and status='active';
 if agent is null then raise exception 'Acceso no autorizado' using errcode='42501'; end if;
 client_email:=nullif(lower(trim(coalesce(p_details->>'remitente_email',''))),'');
 if client_email is not null and (length(client_email)>254 or client_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') then raise exception 'Correo de cliente inválido'; end if;
 select au.id into client_id from auth.users au join public.customer_profiles cp on cp.id=au.id where lower(au.email)=client_email and au.email_confirmed_at is not null limit 1;
 if jsonb_typeof(p_details) is distinct from 'object' or jsonb_typeof(p_packages) is distinct from 'array' then raise exception 'Datos inválidos'; end if;
 mode:=coalesce(nullif(p_details->>'delivery_mode',''),'AGENCY');
 if mode not in ('AGENCY','DOOR') then raise exception 'Modalidad inválida'; end if;
 if mode='DOOR' then
   if not exists(select 1 from public.customer_memberships m join public.membership_plans mp on mp.code=m.plan_code and mp.active where m.user_id=client_id and m.plan_code='PREMIUM' and m.status='ACTIVE' and m.starts_at<=now() and m.expires_at>now()) then raise exception 'Entrega a domicilio exclusiva Premium' using errcode='42501'; end if;
   address:=trim(coalesce(p_details->>'delivery_address',''));
   if length(address) not between 5 and 300 then raise exception 'Indica la dirección completa de entrega'; end if;
 end if;
 n:=jsonb_array_length(p_packages);
 if n<>1 then raise exception 'Solo se permite un paquete por pre-registro'; end if;
 foreach k in array array['remitente_nombre','remitente_documento','remitente_telefono','remitente_direccion','destinatario_nombre','destinatario_documento','destinatario_telefono'] loop
 if length(trim(coalesce(p_details->>k,''))) not between 1 and 300 then raise exception 'Completa los datos de contacto'; end if;
 end loop;
 if mode='DOOR' then
   a.estado:=trim(coalesce(p_details->>'destinatario_estado',''));
   a.ciudad:=trim(coalesce(p_details->>'destinatario_ciudad',''));
   if not exists(select 1 from public.zoom_agencias z where z.active and z.estado=a.estado and z.ciudad=a.ciudad) then raise exception 'Destino no disponible'; end if;
 else
   select * into a from public.zoom_agencias where id=(p_details->>'agencia_zoom_id')::uuid and active;
   if a.id is null then raise exception 'Agencia no disponible'; end if;
 end if;
 for p in select value from jsonb_array_elements(p_packages) loop
 if jsonb_typeof(p) is distinct from 'object' or length(trim(coalesce(p->>'contenido',''))) not between 1 and 200 then raise exception 'Describe el contenido de cada paquete'; end if;
 if jsonb_typeof(p->'fob') is distinct from 'number' or (p->>'fob')::numeric<=0 or (p->>'fob')::numeric>100000 or (p->>'fob')::numeric<>round((p->>'fob')::numeric,2) then raise exception 'Revisa el valor declarado'; end if;
 fob:=fob+(p->>'fob')::numeric;
 declarations:=declarations||jsonb_build_array(jsonb_build_object('cantidad','1','descripcion',trim(p->>'contenido'),'valor',to_char((p->>'fob')::numeric,'FM999999990.00')));
 end loop;
 smart_text:=p_details->>'smart_declaration';
 if smart_text is not null then
  perform fivip_guest_private.intake(p_details->>'declaration_key',null,null);
  if length(smart_text)>6000 or left(smart_text,length('FIVIP:declaracion:v1'||chr(10)))<>'FIVIP:declaracion:v1'||chr(10) then raise exception 'Declaración inválida'; end if;
  supplied:=substring(smart_text from length('FIVIP:declaracion:v1'||chr(10))+1)::jsonb;
  if jsonb_typeof(supplied) is distinct from 'array' or jsonb_array_length(supplied)<>10 or jsonb_typeof(supplied->0->'meta') is distinct from 'object' then raise exception 'Declaración inválida'; end if;
  if (select coalesce(sum(nullif(x->>'valor','')::numeric),0) from jsonb_array_elements(supplied) x)<>fob then raise exception 'FOB no coincide'; end if;
  if supplied->0->'meta'->>'kind'='electronic' and n<>1 then raise exception 'Electrónico: un paquete por guía'; end if;
  declarations:=supplied;
 end if;
 while jsonb_array_length(declarations)<10 loop declarations:=declarations||jsonb_build_array(jsonb_build_object('cantidad','','descripcion','','valor','')); end loop;
 perform pg_advisory_xact_lock(hashtextextended(u::text,0));
 if (select count(*) from public.encomienda_preregistros where user_id=u and created_at>now()-interval '1 hour') >=30 then raise exception 'Has alcanzado el límite temporal de solicitudes'; end if;
 insert into public.encomienda_preregistros(user_id,remitente_nombre,remitente_documento,remitente_telefono,remitente_direccion,remitente_email,destinatario_nombre,destinatario_documento,destinatario_telefono,destinatario_estado,destinatario_ciudad,agencia_zoom_id,agencia_zoom,agencia_zoom_direccion,cantidad_paquetes,contenido_declarado,valor_fob,customer_packages,observaciones,delivery_mode,delivery_address,registered_agent_id,agent_client_id)
 values(u,trim(p_details->>'remitente_nombre'),trim(p_details->>'remitente_documento'),trim(p_details->>'remitente_telefono'),trim(p_details->>'remitente_direccion'),client_email,trim(p_details->>'destinatario_nombre'),trim(p_details->>'destinatario_documento'),trim(p_details->>'destinatario_telefono'),a.estado,a.ciudad,a.id,a.nombre_agencia,a.direccion,n,'FIVIP:declaracion:v1'||chr(10)||declarations::text,fob,(select jsonb_agg(jsonb_build_object('peso',null,'ancho',null,'largo',null,'alto',null,'fob',x->'fob','contenido',x->'contenido')) from jsonb_array_elements(p_packages) x),'PRE-REGISTRO DE AGENTE: peso y medidas pendientes de recepción; verificar contenido y precio antes de confirmar.',mode,address,agent,client_id) returning id into result;
 return result;
end; $function$;

CREATE OR REPLACE FUNCTION public.fivip_customer_submit_shipping(p_details jsonb, p_packages jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); email text; a public.zoom_agencias%rowtype; k text; p jsonb; declarations jsonb:='[]'; smart_text text; supplied jsonb; fob numeric:=0; n int; result uuid; mode text; address text;
begin
 perform public.fivip_customer_shipping_context();
 select au.email into email from auth.users au where id=u;
 if jsonb_typeof(p_details) is distinct from 'object' or jsonb_typeof(p_packages) is distinct from 'array' then raise exception 'Datos inválidos'; end if;
 mode:=coalesce(nullif(p_details->>'delivery_mode',''),'AGENCY');
 if mode not in ('AGENCY','DOOR') then raise exception 'Modalidad inválida'; end if;
 if mode='DOOR' then
   if not exists(select 1 from public.fivip_envio_cupos() where cliente=u) then raise exception 'Entrega a domicilio exclusiva Premium' using errcode='42501'; end if;
   address:=trim(coalesce(p_details->>'delivery_address',''));
   if length(address) not between 5 and 300 then raise exception 'Indica la dirección completa de entrega'; end if;
 end if;
 n:=jsonb_array_length(p_packages);
 if n<>1 then raise exception 'Solo se permite un paquete por pre-registro'; end if;
 foreach k in array array['remitente_nombre','remitente_documento','remitente_telefono','remitente_direccion','destinatario_nombre','destinatario_documento','destinatario_telefono'] loop
 if length(trim(coalesce(p_details->>k,''))) not between 1 and 300 then raise exception 'Completa los datos de contacto'; end if;
 end loop;
 if mode='DOOR' then
   a.estado:=trim(coalesce(p_details->>'destinatario_estado',''));
   a.ciudad:=trim(coalesce(p_details->>'destinatario_ciudad',''));
   if not exists(select 1 from public.zoom_agencias z where z.active and z.estado=a.estado and z.ciudad=a.ciudad) then raise exception 'Destino no disponible'; end if;
 else
   select * into a from public.zoom_agencias where id=(p_details->>'agencia_zoom_id')::uuid and active;
   if a.id is null then raise exception 'Agencia no disponible'; end if;
 end if;
 for p in select value from jsonb_array_elements(p_packages) loop
 if jsonb_typeof(p) is distinct from 'object' or length(trim(coalesce(p->>'contenido',''))) not between 1 and 200 then raise exception 'Describe el contenido de cada paquete'; end if;
 if jsonb_typeof(p->'fob') is distinct from 'number' or (p->>'fob')::numeric<=0 or (p->>'fob')::numeric>100000 or (p->>'fob')::numeric<>round((p->>'fob')::numeric,2) then raise exception 'Revisa el valor declarado'; end if;
 fob:=fob+(p->>'fob')::numeric;
 declarations:=declarations||jsonb_build_array(jsonb_build_object('cantidad','1','descripcion',trim(p->>'contenido'),'valor',to_char((p->>'fob')::numeric,'FM999999990.00')));
 end loop;
 smart_text:=p_details->>'smart_declaration';
 if smart_text is not null then
  perform fivip_guest_private.intake(p_details->>'declaration_key',null,null);
  if length(smart_text)>6000 or left(smart_text,length('FIVIP:declaracion:v1'||chr(10)))<>'FIVIP:declaracion:v1'||chr(10) then raise exception 'Declaración inválida'; end if;
  supplied:=substring(smart_text from length('FIVIP:declaracion:v1'||chr(10))+1)::jsonb;
  if jsonb_typeof(supplied) is distinct from 'array' or jsonb_array_length(supplied)<>10 or jsonb_typeof(supplied->0->'meta') is distinct from 'object' then raise exception 'Declaración inválida'; end if;
  if (select coalesce(sum(nullif(x->>'valor','')::numeric),0) from jsonb_array_elements(supplied) x)<>fob then raise exception 'FOB no coincide'; end if;
  if supplied->0->'meta'->>'kind'='electronic' and n<>1 then raise exception 'Electrónico: un paquete por guía'; end if;
  declarations:=supplied;
 end if;
 while jsonb_array_length(declarations)<10 loop declarations:=declarations||jsonb_build_array(jsonb_build_object('cantidad','','descripcion','','valor','')); end loop;
 perform pg_advisory_xact_lock(hashtextextended(u::text,0));
 if (select count(*) from public.encomienda_preregistros where user_id=u and created_at>now()-interval '1 hour')>=10 then raise exception 'Has alcanzado el límite temporal de solicitudes'; end if;
 insert into public.encomienda_preregistros(user_id,remitente_nombre,remitente_documento,remitente_telefono,remitente_direccion,remitente_email,destinatario_nombre,destinatario_documento,destinatario_telefono,destinatario_estado,destinatario_ciudad,agencia_zoom_id,agencia_zoom,agencia_zoom_direccion,cantidad_paquetes,contenido_declarado,valor_fob,customer_packages,observaciones,delivery_mode,delivery_address)
 values(u,trim(p_details->>'remitente_nombre'),trim(p_details->>'remitente_documento'),trim(p_details->>'remitente_telefono'),trim(p_details->>'remitente_direccion'),email,trim(p_details->>'destinatario_nombre'),trim(p_details->>'destinatario_documento'),trim(p_details->>'destinatario_telefono'),a.estado,a.ciudad,a.id,a.nombre_agencia,a.direccion,n,'FIVIP:declaracion:v1'||chr(10)||declarations::text,fob,(select jsonb_agg(jsonb_build_object('peso',null,'ancho',null,'largo',null,'alto',null,'fob',x->'fob','contenido',x->'contenido')) from jsonb_array_elements(p_packages) x),'Prerregistro del cliente: peso y medidas pendientes de recepción; verificar contenido y precio antes de confirmar.',mode,address) returning id into result;
 return result;
end; $function$;

CREATE OR REPLACE FUNCTION fivip_guest_private.intake(p_key text, p_payload jsonb, p_ip_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a public.zoom_agencias%rowtype; v_id uuid; k text; phone text;
begin
 if p_key is null or length(p_key) <> 64 or encode(sha256(convert_to(p_key,'UTF8')),'hex') <> '2d55a230eb82ee183f07a593d0ff651d88abce2466a3ec8e7ff565f064091256' then
   raise exception using errcode='42501',message='No autorizado';
 end if;
 if p_payload is null then
   return coalesce((select jsonb_agg(jsonb_build_object('id',id,'estado',estado,'ciudad',ciudad,'nombre_agencia',nombre_agencia,'direccion',direccion,'active',active) order by estado,ciudad,nombre_agencia)
     from public.zoom_agencias where active),'[]'::jsonb);
 end if;
 if jsonb_typeof(p_payload) <> 'object' or octet_length(p_payload::text)>16000 or p_ip_hash is null or p_ip_hash !~ '^[0-9a-f]{64}$' then
   raise exception using errcode='22023',message='Solicitud inválida';
 end if;
 foreach k in array array['remitente_nombre','remitente_documento','remitente_telefono','remitente_direccion','destinatario_nombre','destinatario_documento','destinatario_telefono'] loop
   if coalesce(length(btrim(p_payload->>k)),0) not between 1 and 500 then raise exception using errcode='22023',message='Datos incompletos'; end if;
 end loop;
 if coalesce(p_payload->>'cantidad_paquetes','') <> '1' or coalesce(p_payload->>'valor_fob','') !~ '^[0-9]{1,10}(\.[0-9]{1,2})?$' or coalesce(length(p_payload->>'contenido_declarado'),0) not between 1 and 6000 then
   raise exception using errcode='22023',message='Datos de mercancía inválidos';
 end if;
 select * into a from public.zoom_agencias where id=(p_payload->>'agencia_zoom_id')::uuid and active;
 if not found then raise exception using errcode='22023',message='Agencia no disponible'; end if;
 phone:=regexp_replace(p_payload->>'remitente_telefono','[^0-9]','','g');
 if length(phone) not between 9 and 15 then raise exception using errcode='22023',message='Teléfono inválido'; end if;
 perform pg_advisory_xact_lock(hashtext('fivip_guest_intake_rate'));
 if (select count(*) from public.fivip_guest_preregistros where created_at>now()-interval '1 hour')>=100
 or (select count(*) from public.fivip_guest_preregistros where created_at>now()-interval '1 hour' and ip_hash=p_ip_hash)>=10
 or (select count(*) from public.fivip_guest_preregistros where created_at>now()-interval '1 hour' and regexp_replace(payload->>'remitente_telefono','[^0-9]','','g')=phone)>=5 then
    raise exception using errcode='P0001',message='Demasiados intentos. Intenta más tarde.';
 end if;
 -- Only canonical agency metadata from the catalog is retained.
 p_payload:=p_payload || jsonb_build_object('destinatario_estado',a.estado,'destinatario_ciudad',a.ciudad,'agencia_zoom',a.nombre_agencia,'agencia_zoom_direccion',a.direccion);
 insert into public.fivip_guest_preregistros(payload,ip_hash) values(p_payload,p_ip_hash) returning id into v_id;
 return jsonb_build_object('reference',upper(left(v_id::text,8)),'cancel_code',v_id::text);
end $function$;
