-- Disable the customer-only demonstration and preserve the audit records.
create or replace function public.fivip_zoom_demo_enabled() returns boolean
language sql stable security invoker set search_path='' as $$select false$$;
revoke execute on function public.fivip_zoom_demo_notice(text) from public,anon,authenticated;
-- Hide only test notices; real shipment notifications remain unchanged.
create policy fivip_no_customer_zoom_demo_notices on public.fivip_notifications
 as restrictive for select to authenticated
 using (audience <> 'customer' or event_type not in ('zoom_demo_pickup','zoom_demo_delivered'));
