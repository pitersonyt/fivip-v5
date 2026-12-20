-- Only notify for confirmed internal FIVIP milestones, not scheduled or estimated dates.
-- Keep the existing registration event key to avoid duplicate receipt notices.
create or replace function fivip_envios_private.confirmed_shipment_notice_event(
  p_status text, p_received date, p_dispatched date, p_today date
) returns text
language sql immutable security invoker set search_path = ''
as $$
  select case
    when p_status = 'Recibida' and p_received <= p_today
      then 'zoom_shipment_registered'
    when p_status = 'Despachada' and p_received <= p_dispatched and p_dispatched <= p_today
      then 'zoom_shipment_dispatched'
    else null
  end
$$;
revoke all on function fivip_envios_private.confirmed_shipment_notice_event(text,date,date,date) from public, anon, authenticated;

-- Assert the eligibility rules before replacing the production trigger function.
do $$
declare failures integer;
begin
  select count(*) into failures from (values
    ('Recibida', date '2026-12-20', null::date, 'zoom_shipment_registered'),
    ('Recibida', date '2026-12-19', date '2026-12-24', 'zoom_shipment_registered'),
    ('Recibida', null::date, null::date, null::text),
    ('Recibida', date '2026-12-21', null::date, null::text),
    ('Pre-registrada', date '2026-12-20', null::date, null::text),
    ('En preparación', date '2026-12-20', null::date, null::text),
    ('Despachada', date '2026-12-19', date '2026-12-20', 'zoom_shipment_dispatched'),
    ('Despachada', date '2026-12-19', date '2026-12-21', null::text),
    ('Despachada', date '2026-12-19', null::date, null::text),
    ('Despachada', null::date, date '2026-12-20', null::text),
    ('Despachada', date '2026-12-20', date '2026-12-19', null::text),
    ('Devuelta', date '2026-12-19', date '2026-12-20', null::text),
    ('En agencia ZOOM', date '2026-12-19', date '2026-12-20', null::text),
    ('Entregada', date '2026-12-19', date '2026-12-20', null::text)
  ) as c(status, received, dispatched, expected)
  where fivip_envios_private.confirmed_shipment_notice_event(c.status,c.received,c.dispatched,date '2026-12-20') is distinct from c.expected;
  if failures <> 0 then raise exception 'Confirmed shipment notice: % failed assertions', failures; end if;
end $$;

create or replace function public.fivip_notify_shipment_status()
returns trigger language plpgsql security definer set search_path = ''
as $function$
declare
  s public.encomiendas%rowtype;
  sid uuid;
  np integer;
  validp integer;
  notice_event text;
  notice_title text;
  notice_body text;
begin
  if tg_table_name = 'encomiendas' then sid := new.id; else sid := new.encomienda_id; end if;
  select * into s from public.encomiendas where id = sid;
  if not found or s.company_id is distinct from '4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'::uuid
    or s.source_system is distinct from 'V6'
    or coalesce(s.cantidad_paquetes,0) < 1
    or nullif(btrim(s.destinatario_estado),'') is null
    or nullif(btrim(s.destinatario_ciudad),'') is null
    or not coalesce((s.delivery_mode = 'AGENCY' and nullif(btrim(s.agencia_zoom),'') is not null)
      or (s.delivery_mode = 'DOOR' and nullif(btrim(s.delivery_address),'') is not null), false)
  then return new; end if;

  notice_event := fivip_envios_private.confirmed_shipment_notice_event(
    s.estado, s.fecha_recepcion, s.fecha_salida, timezone('America/Lima',now())::date);
  if notice_event is null then return new; end if;

  select count(*),count(*) filter(where peso_fisico>0 and peso_facturable>0 and ancho>0 and largo>0 and alto>0)
    into np,validp from public.encomienda_paquetes where encomienda_id=s.id;
  if np<>s.cantidad_paquetes or validp<>np then return new; end if;

  if notice_event = 'zoom_shipment_registered' then
    notice_title := 'Recibida en almacén · '||coalesce(s.codigo_env,s.codigo);
    notice_body := 'Confirmamos la recepción física de tu encomienda en FIVIP el '||to_char(s.fecha_recepcion,'DD/MM/YYYY')||'. Consulta los detalles en Mis encomiendas.';
  else
    notice_title := 'Encomienda despachada · '||coalesce(s.codigo_env,s.codigo);
    notice_body := 'FIVIP confirmó el despacho de tu encomienda el '||to_char(s.fecha_salida,'DD/MM/YYYY')||'. Consulta el seguimiento en Mis encomiendas.';
  end if;

  -- Preserve the verified customer matching and existing per-event unique index.
  insert into public.fivip_notifications(company_id,customer_id,audience,event_type,entity_id,title,body)
  select s.company_id,u.id,'customer',notice_event,s.id,notice_title,left(notice_body,300)
    from auth.users u join public.customer_profiles p on p.id=u.id
    where u.email_confirmed_at is not null and u.deleted_at is null
      and (s.premium_cliente=u.id or (s.premium_cliente is null and lower(btrim(s.remitente_email))=lower(u.email) and u.email<>''))
  on conflict (customer_id,entity_id,event_type) where audience='customer' do nothing;
  return new;
end $function$;
-- No historical backfill. The existing immediate and deferred triggers call this function.
