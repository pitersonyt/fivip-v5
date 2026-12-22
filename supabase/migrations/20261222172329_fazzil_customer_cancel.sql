-- Customers can cancel their own pending request without admin intervention.
-- Keep the order and any payment proof for audit; no refund or stock change is performed.
alter table public.fazzil_requests drop constraint fazzil_requests_status_check, drop constraint fazzil_requests_check;
alter table public.fazzil_requests
 add constraint fazzil_requests_status_check check(status in ('PENDING','ASSIGNED','CONFIRMED','REJECTED','CANCELLED')),
 add constraint fazzil_requests_check check(
  (status='PENDING' and reviewed_at is null and reviewed_by is null and expires_at is null) or
  (status in ('REJECTED','CANCELLED') and reviewed_at is not null and reviewed_by is not null and expires_at is null) or
  (status='ASSIGNED' and inventory_required and reviewed_at is not null and reviewed_by is not null and expires_at is null) or
  (status='CONFIRMED' and reviewed_at is not null and reviewed_by is not null and expires_at is not null and expires_at>reviewed_at));

create function fivip_fazzil_private.cancel_request(p_id uuid) returns text
language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid();
 req public.fazzil_requests%rowtype;
 principal uuid;
begin
 if u is null or not exists(select 1 from auth.users where id=u and email_confirmed_at is not null and deleted_at is null)
 or coalesce(public.fivip_is_super_admin(),false) or exists(select 1 from public.fivip_my_agent_access())
 or exists(select 1 from public.fivip_my_company_access()) then raise exception 'Acceso no autorizado'; end if;
 -- Serialize against assignment, checkout and other cancellation attempts.
 select * into req from public.fazzil_requests where id=p_id and user_id=u for update;
 if not found then raise exception 'Solicitud no disponible'; end if;
 if req.status='CANCELLED' then return 'CANCELLED'; end if;
 if req.status<>'PENDING' or exists(select 1 from public.fazzil_inventory where request_id=p_id) then
  raise exception 'Solo puedes anular solicitudes pendientes sin cuenta asignada';
 end if;
 update public.fazzil_requests set status='CANCELLED',reviewed_at=now(),reviewed_by=u where id=p_id;
 select id into strict principal from public.fivip_companies where slug='fivip' and company_type='principal';
 insert into public.fivip_notifications(company_id,audience,event_type,entity_id,title,body)
 values(principal,'manager','fazzil_cancelled',p_id,'Solicitud FAZZIL TV anulada por cliente',
  case when req.payment_proof_path is not null then 'Solicitud anulada con comprobante. Revisa el pago; no se hizo devolución automática.' else 'Solicitud anulada antes de asignar cuenta.' end);
 return 'CANCELLED';
end $$;
revoke all on function fivip_fazzil_private.cancel_request(uuid) from public,anon,authenticated;
grant execute on function fivip_fazzil_private.cancel_request(uuid) to authenticated;
create function public.fivip_fazzil_cancel(p_id uuid) returns text language sql security invoker set search_path=''
as $$select fivip_fazzil_private.cancel_request(p_id)$$;
revoke all on function public.fivip_fazzil_cancel(uuid) from public,anon,authenticated;
grant execute on function public.fivip_fazzil_cancel(uuid) to authenticated;
