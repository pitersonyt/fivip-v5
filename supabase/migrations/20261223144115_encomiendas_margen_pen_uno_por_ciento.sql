-- Reduce only the PEN conversion margin on new shipping quotes. Historical quotes unchanged.
CREATE OR REPLACE FUNCTION fivip_envios_private.cotizar_encomienda()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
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
  new.margen_cambio_pct := 1.00;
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

CREATE OR REPLACE FUNCTION public.fivip_customer_shipping_context()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); rate numeric; quota integer;
begin
 if u is null or public.fivip_is_super_admin() is distinct from false or exists(select 1 from public.fivip_my_agent_access()) or exists(select 1 from public.fivip_my_company_access()) or not exists(select 1 from public.customer_profiles where id=u) or not exists(select 1 from auth.users where id=u and email_confirmed_at is not null) then raise exception 'Acceso no autorizado' using errcode='42501'; end if;
 select round(reference_per_usdt*1.01,8) into rate from public.fivip_fx_routes where company_id='4b3e0add-49d9-4657-9952-2ba6c3ee3c7a' and country_code='PE' and currency_code='PEN' and payment_channel='general' and active and reference_per_usdt>0 and reference_at is not null order by reference_at desc limit 1;
 select disponibles into quota from public.fivip_envio_cupos() where cliente=u limit 1;
 return jsonb_build_object('standard_pen',round(rate*11,8),'premium_pen',round(rate*10,8),'premium_kg',coalesce(quota,0),'premium',quota is not null,'agencies',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'estado',estado,'ciudad',ciudad,'nombre_agencia',nombre_agencia,'direccion',direccion) order by estado,ciudad,nombre_agencia),'[]') from public.zoom_agencias where active),'door_shipments',(select coalesce(jsonb_agg(jsonb_build_object('shipment_id',e.id,'address',e.delivery_address)),'[]') from public.encomiendas e join auth.users au on au.id=u where e.company_id='4b3e0add-49d9-4657-9952-2ba6c3ee3c7a' and e.delivery_mode='DOOR' and (e.premium_cliente=u or (e.premium_cliente is null and lower(btrim(e.remitente_email))=lower(au.email) and au.email<>''))),'requests',(select coalesce(jsonb_agg(to_jsonb(r) order by created_at desc),'[]') from (select id,codigo_env,estado,destinatario_estado,destinatario_ciudad,agencia_zoom,cantidad_paquetes,created_at,delivery_mode,delivery_address,expires_at from public.encomienda_preregistros where user_id=u and customer_packages is not null order by created_at desc limit 100) r));
end; $function$
;
