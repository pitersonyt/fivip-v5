-- Expose only the customer's own shipping price and confirmed net payments; no internal costs.
CREATE OR REPLACE FUNCTION public.fivip_customer_shipping_context()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); rate numeric; quota integer;
begin
 if u is null or public.fivip_is_super_admin() is distinct from false or exists(select 1 from public.fivip_my_agent_access()) or exists(select 1 from public.fivip_my_company_access()) or not exists(select 1 from public.customer_profiles where id=u) or not exists(select 1 from auth.users where id=u and email_confirmed_at is not null) then raise exception 'Acceso no autorizado' using errcode='42501'; end if;
 select round(reference_per_usdt,8) into rate from public.fivip_fx_routes where company_id='4b3e0add-49d9-4657-9952-2ba6c3ee3c7a' and country_code='PE' and currency_code='PEN' and payment_channel='general' and active and reference_per_usdt>0 and reference_at is not null order by reference_at desc limit 1;
 select disponibles into quota from public.fivip_envio_cupos() where cliente=u limit 1;
 return jsonb_build_object('standard_pen',round(rate*11,8),'premium_pen',round(rate*10,8),'premium_kg',coalesce(quota,0),'premium',quota is not null,'agencies',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'estado',estado,'ciudad',ciudad,'nombre_agencia',nombre_agencia,'direccion',direccion) order by estado,ciudad,nombre_agencia),'[]') from public.zoom_agencias where active),'door_shipments',(select coalesce(jsonb_agg(jsonb_build_object('shipment_id',e.id,'address',e.delivery_address)),'[]') from public.encomiendas e join auth.users au on au.id=u where e.company_id='4b3e0add-49d9-4657-9952-2ba6c3ee3c7a' and e.delivery_mode='DOOR' and (e.premium_cliente=u or (e.premium_cliente is null and lower(btrim(e.remitente_email))=lower(au.email) and au.email<>''))),'shipment_charges',(select coalesce(jsonb_agg(jsonb_build_object(
 'shipment_id',e.id,'flete_usd',e.flete_usd,'flete_pen',e.flete_pen,
 'cargo_fob_usd',e.cargo_fob_usd,'cargo_fob_pen',e.cargo_fob_pen,
 'total_usd',e.importe_cobro_usd,'total_pen',e.importe_cobro_pen,
 'paid_usd',round(coalesce(pay.paid,0),2),
 'balance_usd',case when e.estado='Devuelta' or e.importe_cobro_usd is null then null else round(greatest(e.importe_cobro_usd-coalesce(pay.paid,0),0),2) end
 ) order by e.created_at desc),'[]'::jsonb)
 from public.encomiendas e join auth.users au on au.id=u and au.email_confirmed_at is not null and au.deleted_at is null
 left join lateral (select sum(m.amount_usd*case when m.reversal_of is null then 1 else -1 end) as paid
 from public.fivip_shipment_cash_entries m where m.company_id=e.company_id and m.shipment_id=e.id and m.kind='payment') pay on true
 where e.company_id='4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'::uuid
 and (e.premium_cliente=u or (e.premium_cliente is null and lower(btrim(e.remitente_email))=lower(au.email) and au.email<>''))),'requests',(select coalesce(jsonb_agg(to_jsonb(r) order by created_at desc),'[]') from (select id,codigo_env,estado,destinatario_estado,destinatario_ciudad,agencia_zoom,cantidad_paquetes,created_at,delivery_mode,delivery_address,expires_at from public.encomienda_preregistros where user_id=u and customer_packages is not null order by created_at desc limit 100) r));
end; $function$
;

CREATE OR REPLACE FUNCTION public.fivip_my_shipment_receipt(p_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
select jsonb_build_object('codigo',coalesce(e.codigo_env,e.codigo),'fecha_recepcion',e.fecha_recepcion,'remitente',e.remitente_nombre,'remitente_documento',e.remitente_documento,'remitente_telefono',e.remitente_telefono,'destinatario',e.destinatario_nombre,'destinatario_documento',e.destinatario_documento,'destinatario_telefono',e.destinatario_telefono,'destino',concat_ws(', ',e.destinatario_ciudad,e.destinatario_estado,'Venezuela'),'agencia',e.agencia_zoom,'direccion',e.agencia_zoom_direccion,'delivery_mode',e.delivery_mode,'delivery_address',e.delivery_address,'paquetes',e.cantidad_paquetes,'peso',e.peso_facturable_total,'usd',e.importe_cobro_usd,'pen',e.importe_cobro_pen,'fob',e.valor_fob,'flete_usd',e.flete_usd,'flete_pen',e.flete_pen,'cargo_fob_usd',e.cargo_fob_usd,'cargo_fob_pen',e.cargo_fob_pen,'premium_kg',e.premium_kg,'fecha_salida',e.fecha_salida,'fecha_llegada',e.fecha_llegada_estimada)
from auth.users u join public.customer_profiles p on p.id=u.id join public.encomiendas e on e.id=p_id and e.company_id='4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'::uuid and (e.premium_cliente=u.id or (e.premium_cliente is null and lower(btrim(e.remitente_email))=lower(u.email) and u.email<>''))
where u.id=auth.uid() and u.email_confirmed_at is not null and u.deleted_at is null
$function$
;
