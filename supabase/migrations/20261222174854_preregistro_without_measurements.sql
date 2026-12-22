-- Pre-registration stores declared contents only; actual measurements belong to warehouse reception.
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
 if n not between 1 and 10 then raise exception 'Registra entre 1 y 10 paquetes'; end if;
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
 if n not between 1 and 10 then raise exception 'Registra entre 1 y 10 paquetes'; end if;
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

CREATE OR REPLACE FUNCTION public.fivip_create_shipment_v6(p_shipment jsonb, p_packages jsonb, p_content jsonb, p_guides jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE s public.encomiendas%ROWTYPE; pre public.encomienda_preregistros%ROWTYPE; v_id uuid; v_count int; v_physical numeric; v_volume numeric; v_billable numeric;
BEGIN
 IF auth.uid() IS NULL OR public.fivip_can_manage_company('4b3e0add-49d9-4657-9952-2ba6c3ee3c7a') IS DISTINCT FROM true OR public.fivip_is_super_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;
 IF jsonb_typeof(p_shipment) IS DISTINCT FROM 'object' OR jsonb_typeof(p_packages) IS DISTINCT FROM 'array' OR jsonb_typeof(p_content) IS DISTINCT FROM 'array' OR jsonb_typeof(p_guides) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Datos inválidos'; END IF;
 IF jsonb_array_length(p_packages) NOT BETWEEN 1 AND 50 OR jsonb_array_length(p_content)>30 OR jsonb_array_length(p_guides)>20 THEN RAISE EXCEPTION 'Número de paquetes, guías o líneas inválido'; END IF;
 s:=jsonb_populate_record(null::public.encomiendas,p_shipment);
 IF s.preregistro_id IS NOT NULL THEN
  SELECT * INTO pre FROM public.encomienda_preregistros WHERE id=s.preregistro_id FOR UPDATE;
  IF pre.id IS NULL OR pre.estado<>'Pendiente' THEN RAISE EXCEPTION 'Este pre-registro ya fue convertido o no existe'; END IF;
  IF pre.codigo_env IS NOT NULL THEN s.codigo_env:=pre.codigo_env; END IF;
  IF pre.delivery_mode='DOOR' THEN
   IF (p_shipment->>'door_confirmed') IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Confirma cobertura, dirección y condiciones de entrega a domicilio'; END IF;
   IF s.destinatario_estado IS DISTINCT FROM pre.destinatario_estado OR s.destinatario_ciudad IS DISTINCT FROM pre.destinatario_ciudad OR s.agencia_zoom_id IS NULL THEN RAISE EXCEPTION 'Selecciona agencia logística de la ciudad solicitada'; END IF;
  END IF;
 END IF;
 IF s.estado IS NULL OR s.destinatario_nombre IS NULL OR s.remitente_nombre IS NULL OR s.destinatario_ciudad IS NULL THEN RAISE EXCEPTION 'Datos de la encomienda inválidos';END IF;
 IF s.fecha_salida<s.fecha_recepcion OR s.fecha_llegada_estimada<s.fecha_salida THEN RAISE EXCEPTION 'Fechas inválidas';END IF;
 IF s.preregistro_id IS NOT NULL AND EXISTS (SELECT 1 FROM jsonb_to_recordset(p_packages) AS x(peso_fisico numeric,ancho numeric,largo numeric,alto numeric) WHERE coalesce(peso_fisico,0)<=0 OR coalesce(ancho,0)<=0 OR coalesce(largo,0)<=0 OR coalesce(alto,0)<=0) THEN RAISE EXCEPTION 'Completa el peso y las medidas reales de todos los paquetes antes de convertir'; END IF;
 IF EXISTS (SELECT 1 FROM jsonb_to_recordset(p_packages) AS x(numero int,peso_fisico numeric,ancho numeric,largo numeric,alto numeric) WHERE numero IS NULL OR numero<1 OR peso_fisico IS NULL OR peso_fisico<0 OR ancho<0 OR largo<0 OR alto<0) THEN RAISE EXCEPTION 'Medidas inválidas'; END IF;
 WITH p AS (SELECT numero,peso_fisico,CASE WHEN ancho>0 AND largo>0 AND alto>0 THEN round(ancho*largo*alto/5000,2) ELSE NULL END volume FROM jsonb_to_recordset(p_packages) AS x(numero int,peso_fisico numeric,ancho numeric,largo numeric,alto numeric))
 SELECT count(*),round(sum(peso_fisico),2),coalesce(round(sum(volume),2),0),sum(ceil(greatest(peso_fisico,coalesce(volume,0)))) INTO v_count,v_physical,v_volume,v_billable FROM p;
 INSERT INTO public.encomiendas(premium_cliente,user_id,codigo_env,preregistro_id,remitente_nombre,remitente_documento,remitente_telefono,remitente_direccion,remitente_ciudad,remitente_pais,remitente_email,destinatario_nombre,destinatario_documento,destinatario_telefono,destinatario_estado,destinatario_ciudad,destinatario_observaciones,agencia_zoom_id,agencia_zoom,agencia_zoom_direccion,contenido_declarado,codigo_guia,valor_fob,estado,fecha_recepcion,fecha_salida,fecha_llegada_estimada,observaciones,cantidad_paquetes,peso_fisico_total,peso_volumetrico_total,peso_facturable_total,delivery_mode,delivery_address)
 VALUES(s.premium_cliente,auth.uid(),s.codigo_env,s.preregistro_id,s.remitente_nombre,s.remitente_documento,s.remitente_telefono,s.remitente_direccion,s.remitente_ciudad,s.remitente_pais,s.remitente_email,s.destinatario_nombre,s.destinatario_documento,s.destinatario_telefono,s.destinatario_estado,s.destinatario_ciudad,s.destinatario_observaciones,s.agencia_zoom_id,s.agencia_zoom,s.agencia_zoom_direccion,s.contenido_declarado,s.codigo_guia,s.valor_fob,s.estado,s.fecha_recepcion,s.fecha_salida,s.fecha_llegada_estimada,s.observaciones,v_count,v_physical,v_volume,v_billable,coalesce(pre.delivery_mode,'AGENCY'),pre.delivery_address) RETURNING id INTO v_id;
 IF s.premium_cliente is not null and (select premium_kg from public.encomiendas where id=v_id) is distinct from (p_shipment->>'kg_previstos')::int then raise exception 'El saldo Premium cambió. Actualiza la página y revisa el importe.'; end if;
 INSERT INTO public.encomienda_paquetes(encomienda_id,user_id,numero,ancho,largo,alto,peso_fisico,peso_volumetrico,peso_facturable)
 SELECT v_id,auth.uid(),numero,ancho,largo,alto,peso_fisico,CASE WHEN ancho>0 AND largo>0 AND alto>0 THEN round(ancho*largo*alto/5000,2) ELSE NULL END,ceil(greatest(peso_fisico,CASE WHEN ancho>0 AND largo>0 AND alto>0 THEN round(ancho*largo*alto/5000,2) ELSE 0 END))
 FROM jsonb_to_recordset(p_packages) AS x(numero int,ancho numeric,largo numeric,alto numeric,peso_fisico numeric);
 INSERT INTO public.encomienda_contenido(encomienda_id,user_id,linea,descripcion,marca,cantidad,valor_usd)
 SELECT v_id,auth.uid(),linea,descripcion,marca,cantidad,valor_usd FROM jsonb_to_recordset(p_content) AS x(linea int,descripcion text,marca text,cantidad numeric,valor_usd numeric);
 INSERT INTO public.encomienda_guias(encomienda_id,user_id,numero_guia,peso,estado,paquete_numero)
 SELECT v_id,auth.uid(),numero_guia,peso,estado,paquete_numero FROM jsonb_to_recordset(p_guides) AS x(numero_guia text,peso numeric,estado text,paquete_numero integer);
 INSERT INTO public.encomienda_eventos(encomienda_id,user_id,evento,estado_nuevo) VALUES(v_id,auth.uid(),CASE WHEN pre.id IS NULL THEN 'Encomienda registrada' ELSE 'Encomienda registrada desde pre-registro' END,s.estado);
 IF pre.id IS NOT NULL THEN UPDATE public.encomienda_preregistros SET estado='Convertido',encomienda_id=v_id,updated_at=now() WHERE id=pre.id; END IF;
 RETURN v_id;
END;$function$;
