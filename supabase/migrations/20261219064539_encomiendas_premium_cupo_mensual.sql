alter table public.encomiendas add column premium_cliente uuid, add column premium_ciclo timestamptz, add column premium_kg integer not null default 0 check(premium_kg between 0 and 10);
create index env_premium_ciclo_idx on public.encomiendas(premium_cliente,premium_ciclo) where premium_cliente is not null;
create function fivip_envios_private.ciclo_envio(inicio timestamptz, instante timestamptz) returns timestamptz language sql immutable strict set search_path='' as $$
with fechas as (select inicio at time zone 'America/Lima' a, instante at time zone 'America/Lima' b),
mes as (select a,b,((extract(year from b)-extract(year from a))*12+extract(month from b)-extract(month from a))::int n from fechas)
select (a+make_interval(months=>case when a+make_interval(months=>n)>b then n-1 else n end)) at time zone 'America/Lima' from mes
$$;
revoke all on function fivip_envios_private.ciclo_envio(timestamptz,timestamptz) from public,anon,authenticated;
create function public.fivip_envio_cupos() returns table(cliente uuid,nombre text,disponibles integer,ciclo timestamptz)
language sql stable security definer set search_path='' as $$
select m.user_id,coalesce(nullif(p.full_name,''),'Cliente') || case when length(p.whatsapp)>=4 then ' · Tel. …'||right(p.whatsapp,4) else ' · ID …'||right(m.user_id::text,6) end,
greatest(0,10-coalesce((select sum(e.premium_kg) from public.encomiendas e where e.premium_cliente=m.user_id and e.premium_ciclo=c.inicio),0))::int,c.inicio
from public.customer_memberships m join public.customer_profiles p on p.id=m.user_id join public.membership_plans mp on mp.code=m.plan_code and mp.active
cross join lateral (select fivip_envios_private.ciclo_envio(m.starts_at,now()) inicio) c
where m.plan_code='PREMIUM' and m.status='ACTIVE' and m.starts_at<=now() and m.expires_at>now()
and (auth.uid()=m.user_id or (public.fivip_is_super_admin() and public.fivip_can_manage_company('4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'))) order by 2
$$;
revoke all on function public.fivip_envio_cupos() from public,anon;
grant execute on function public.fivip_envio_cupos() to authenticated;
CREATE OR REPLACE FUNCTION fivip_envios_private.cotizar_encomienda()
 RETURNS trigger
 LANGUAGE plpgsql security definer
 SET search_path TO ''
AS $function$
declare inicio timestamptz; usados int;
begin
  new.premium_kg:=0;
  new.premium_ciclo:=null;
  if new.premium_cliente is not null then
    if public.fivip_is_super_admin() is not true or public.fivip_can_manage_company(new.company_id) is not true then raise exception 'Acceso denegado'; end if;
    select m.starts_at into inicio from public.customer_memberships m join public.membership_plans mp on mp.code=m.plan_code and mp.active
    where m.user_id=new.premium_cliente and m.plan_code='PREMIUM' and m.status='ACTIVE' and m.starts_at<=now() and m.expires_at>now() for update of m;
    if inicio is null then raise exception 'Membresía inactiva. Actualiza el formulario.'; end if;
    new.premium_ciclo:=fivip_envios_private.ciclo_envio(inicio,now());
    select coalesce(sum(premium_kg),0) into usados from public.encomiendas where premium_cliente=new.premium_cliente and premium_ciclo=new.premium_ciclo;
    new.premium_kg:=least(greatest(10-usados,0),greatest(0,floor(new.peso_facturable_total)));
    if new.premium_kg>0 then
      perform public.fivip_register_customer_benefit(new.premium_cliente,'SHIPPING','ENCOMIENDA_V6',new.id::text,'PREMIUM','USD',new.peso_facturable_total*11,new.peso_facturable_total*11-new.premium_kg,1,'Descuento mensual de encomiendas');
    end if;
  end if;
  new.tarifa_usd_kg := 11.00;
  new.margen_cambio_pct := 2.00;
  new.importe_cobro_usd := pg_catalog.round(new.peso_facturable_total * new.tarifa_usd_kg-new.premium_kg,2);
  new.tipo_cambio_pen_base := null;
  new.tipo_cambio_pen_cobro := null;
  new.importe_cobro_pen := null;
  new.tipo_cambio_pen_referencia_at := null;
  new.tipo_cambio_pen_fuente := null;
  -- La referencia PEN/USDT configurada en FIVIP es la cotización Binance
  -- en soles que operaciones usa como referencia del dólar.
  select r.reference_per_usdt, r.reference_at, r.reference_source
    into new.tipo_cambio_pen_base, new.tipo_cambio_pen_referencia_at, new.tipo_cambio_pen_fuente
  from public.fivip_fx_routes r
  where r.company_id = new.company_id and r.country_code='PE'
    and r.currency_code='PEN' and r.payment_channel='general'
    and r.active and r.reference_per_usdt>0 and r.reference_at is not null
  order by r.reference_at desc limit 1;
  if new.tipo_cambio_pen_base is not null then
    new.tipo_cambio_pen_cobro := pg_catalog.round(new.tipo_cambio_pen_base * (1 + new.margen_cambio_pct/100),8);
    new.importe_cobro_pen := pg_catalog.round(new.importe_cobro_usd * new.tipo_cambio_pen_cobro,2);
  end if;
  return new;
end;
$function$
;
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
 END IF;
 IF s.estado IS NULL OR s.destinatario_nombre IS NULL OR s.remitente_nombre IS NULL OR s.destinatario_ciudad IS NULL THEN RAISE EXCEPTION 'Datos de la encomienda inválidos';END IF;
 IF s.fecha_salida<s.fecha_recepcion OR s.fecha_llegada_estimada<s.fecha_salida THEN RAISE EXCEPTION 'Fechas inválidas';END IF;
 IF EXISTS (SELECT 1 FROM jsonb_to_recordset(p_packages) AS x(numero int,peso_fisico numeric,ancho numeric,largo numeric,alto numeric) WHERE numero IS NULL OR numero<1 OR peso_fisico IS NULL OR peso_fisico<0 OR ancho<0 OR largo<0 OR alto<0) THEN RAISE EXCEPTION 'Medidas inválidas'; END IF;
 WITH p AS (SELECT numero,peso_fisico,CASE WHEN ancho>0 AND largo>0 AND alto>0 THEN round(ancho*largo*alto/5000,2) ELSE NULL END volume FROM jsonb_to_recordset(p_packages) AS x(numero int,peso_fisico numeric,ancho numeric,largo numeric,alto numeric))
 SELECT count(*),round(sum(peso_fisico),2),coalesce(round(sum(volume),2),0),sum(ceil(greatest(peso_fisico,coalesce(volume,0)))) INTO v_count,v_physical,v_volume,v_billable FROM p;
 INSERT INTO public.encomiendas(premium_cliente,user_id,codigo_env,preregistro_id,remitente_nombre,remitente_documento,remitente_telefono,remitente_direccion,remitente_ciudad,remitente_pais,remitente_email,destinatario_nombre,destinatario_documento,destinatario_telefono,destinatario_estado,destinatario_ciudad,destinatario_observaciones,agencia_zoom_id,agencia_zoom,agencia_zoom_direccion,contenido_declarado,codigo_guia,valor_fob,estado,fecha_recepcion,fecha_salida,fecha_llegada_estimada,observaciones,cantidad_paquetes,peso_fisico_total,peso_volumetrico_total,peso_facturable_total)
 VALUES(s.premium_cliente,auth.uid(),s.codigo_env,s.preregistro_id,s.remitente_nombre,s.remitente_documento,s.remitente_telefono,s.remitente_direccion,s.remitente_ciudad,s.remitente_pais,s.remitente_email,s.destinatario_nombre,s.destinatario_documento,s.destinatario_telefono,s.destinatario_estado,s.destinatario_ciudad,s.destinatario_observaciones,s.agencia_zoom_id,s.agencia_zoom,s.agencia_zoom_direccion,s.contenido_declarado,s.codigo_guia,s.valor_fob,s.estado,s.fecha_recepcion,s.fecha_salida,s.fecha_llegada_estimada,s.observaciones,v_count,v_physical,v_volume,v_billable) RETURNING id INTO v_id;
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
END;$function$
;
create function fivip_envios_private.fijar_cupo() returns trigger language plpgsql set search_path='' as $$
begin
 if (new.premium_cliente,new.premium_ciclo,new.premium_kg) is distinct from (old.premium_cliente,old.premium_ciclo,old.premium_kg) then raise exception 'El descuento registrado no se puede modificar.'; end if;
 return new;
end;$$;
revoke all on function fivip_envios_private.fijar_cupo() from public,anon,authenticated;
create trigger fijar_cupo before update on public.encomiendas for each row execute function fivip_envios_private.fijar_cupo();