-- New V6 shipments only. Keep historical amounts untouched.
alter table public.encomiendas
 add column fob_por_paquete jsonb,
 add column flete_usd numeric(16,2),
 add column flete_pen numeric(16,2),
 add column cargo_fob_usd numeric(16,2),
 add column cargo_fob_pen numeric(16,2);

create function fivip_envios_private.cargo_fob(p_total numeric, p_cantidad integer, p_detalle jsonb)
returns numeric language plpgsql immutable set search_path='' as $$
declare v numeric; suma numeric:=0; cargo numeric:=0; valor jsonb;
begin
 if p_total is null or p_total::text in ('NaN','Infinity','-Infinity') or p_total <= 0 or p_total <> round(p_total,2) or p_cantidad is null or p_cantidad < 1 or p_cantidad > 50 then
   raise exception 'Confirma un valor FOB positivo antes de registrar.';
 end if;
 if p_cantidad=1 then return round(greatest(5,p_total*0.01),2); end if;
 if jsonb_typeof(p_detalle) is distinct from 'array' then raise exception 'Indica el FOB de cada paquete.'; end if;
 if jsonb_array_length(p_detalle) <> p_cantidad then raise exception 'Indica el FOB de cada paquete.'; end if;
 for valor in select value from jsonb_array_elements(p_detalle) loop
   if jsonb_typeof(valor) <> 'number' then raise exception 'FOB por paquete inválido.'; end if;
   v:=(valor #>> '{}')::numeric;
   if v<=0 or v<>round(v,2) then raise exception 'FOB por paquete inválido.'; end if;
   suma:=suma+v;
   cargo:=cargo+round(greatest(5,v*0.01),2);
 end loop;
 if suma<>p_total then raise exception 'La suma FOB por paquete debe coincidir con el FOB total.'; end if;
 return cargo;
end;$$;
revoke all on function fivip_envios_private.cargo_fob(numeric,integer,jsonb) from public,anon,authenticated;

-- Runs after cotizar_encomienda_insert; reuses its stored freight and exchange rate.
create function fivip_envios_private.cotizar_fob()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 new.flete_usd:=null; new.flete_pen:=null; new.cargo_fob_usd:=null; new.cargo_fob_pen:=null;
 if new.source_system is distinct from 'V6' or new.company_id is distinct from '4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'::uuid then
   new.fob_por_paquete:=null; return new;
 end if;
 if new.cantidad_paquetes=1 then new.fob_por_paquete:=jsonb_build_array(new.valor_fob); end if;
 new.cargo_fob_usd:=fivip_envios_private.cargo_fob(new.valor_fob,new.cantidad_paquetes,new.fob_por_paquete);
 new.flete_usd:=new.importe_cobro_usd; new.flete_pen:=new.importe_cobro_pen;
 new.importe_cobro_usd:=new.flete_usd+new.cargo_fob_usd;
 if new.tipo_cambio_pen_cobro is not null then
   new.importe_cobro_pen:=round(new.importe_cobro_usd*new.tipo_cambio_pen_cobro,2);
   new.cargo_fob_pen:=new.importe_cobro_pen-new.flete_pen;
 end if;
 return new;
end;$$;
revoke all on function fivip_envios_private.cotizar_fob() from public,anon,authenticated;
create trigger cotizar_fob_insert before insert on public.encomiendas for each row execute function fivip_envios_private.cotizar_fob();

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
 INSERT INTO public.encomiendas(premium_cliente,user_id,codigo_env,preregistro_id,remitente_nombre,remitente_documento,remitente_telefono,remitente_direccion,remitente_ciudad,remitente_pais,remitente_email,destinatario_nombre,destinatario_documento,destinatario_telefono,destinatario_estado,destinatario_ciudad,destinatario_observaciones,agencia_zoom_id,agencia_zoom,agencia_zoom_direccion,contenido_declarado,codigo_guia,valor_fob,estado,fecha_recepcion,fecha_salida,fecha_llegada_estimada,observaciones,cantidad_paquetes,peso_fisico_total,peso_volumetrico_total,peso_facturable_total,delivery_mode,delivery_address,fob_por_paquete)
 VALUES(s.premium_cliente,auth.uid(),s.codigo_env,s.preregistro_id,s.remitente_nombre,s.remitente_documento,s.remitente_telefono,s.remitente_direccion,s.remitente_ciudad,s.remitente_pais,s.remitente_email,s.destinatario_nombre,s.destinatario_documento,s.destinatario_telefono,s.destinatario_estado,s.destinatario_ciudad,s.destinatario_observaciones,s.agencia_zoom_id,s.agencia_zoom,s.agencia_zoom_direccion,s.contenido_declarado,s.codigo_guia,s.valor_fob,s.estado,s.fecha_recepcion,s.fecha_salida,s.fecha_llegada_estimada,s.observaciones,v_count,v_physical,v_volume,v_billable,coalesce(pre.delivery_mode,'AGENCY'),pre.delivery_address,s.fob_por_paquete) RETURNING id INTO v_id;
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

do $$
begin
 if fivip_envios_private.cargo_fob(100,1,null)<>5
 or fivip_envios_private.cargo_fob(800,1,null)<>8
 or fivip_envios_private.cargo_fob(900,2,'[100,800]')<>13
 or fivip_envios_private.cargo_fob(500,2,'[200,300]')<>10 then raise exception 'FOB calculation failed'; end if;
 begin
  perform fivip_envios_private.cargo_fob(900,2,'[100,700]');
  raise exception 'FOB mismatch accepted' using errcode='XX000';
 exception when raise_exception then null; end;
end;$$;
