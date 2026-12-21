-- Test-only request workflow. Never creates real monetary balances or transfers.
create schema if not exists fivip_points_private;
revoke all on schema fivip_points_private from public, anon, authenticated;
grant usage on schema fivip_points_private to authenticated;
create table public.fp_test_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.customer_profiles(id),
  kind text not null check (kind in ('TEST_CREDIT','TEST_DEBIT')),
  points integer not null check (points between 1 and 1000000),
  status text not null default 'PENDING' check (status in ('PENDING','APPROVED','REJECTED')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id),
  check ((status='PENDING' and reviewed_at is null and reviewed_by is null) or
    (status in ('APPROVED','REJECTED') and reviewed_at is not null and reviewed_by is not null))
);
create unique index fp_test_requests_pending_once on public.fp_test_requests(user_id,kind) where status='PENDING';
create index fp_test_requests_user_created on public.fp_test_requests(user_id,created_at desc);
create index fp_test_requests_status_created on public.fp_test_requests(status,created_at);
alter table public.fp_test_requests enable row level security;
revoke all on public.fp_test_requests from public, anon, authenticated;
grant select (id,user_id,kind,points,status,created_at,reviewed_at) on public.fp_test_requests to authenticated;
create policy fp_test_requests_read on public.fp_test_requests for select to authenticated
  using ((select auth.uid())=user_id or (select public.fivip_is_super_admin()));

create function fivip_points_private.submit_test_request(p_kind text,p_points integer) returns uuid
language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_id uuid; v_existing integer;
begin
  if v_user is null or not exists(select 1 from auth.users where id=v_user and email='prueba@fivip.example' and email_confirmed_at is not null and deleted_at is null) then raise exception 'Solo la cuenta de prueba puede solicitar FP'; end if;
  if p_kind is null or p_kind not in ('TEST_CREDIT','TEST_DEBIT') or p_points is null or p_points not between 1 and 1000000 then raise exception 'Solicitud de prueba inválida'; end if;
  perform id from public.customer_profiles where id=v_user for update;
  if not found then raise exception 'Perfil no disponible'; end if;
  select id,points into v_id,v_existing from public.fp_test_requests where user_id=v_user and kind=p_kind and status='PENDING';
  if found then
    if v_existing=p_points then return v_id; end if;
    raise exception 'Ya existe una solicitud de este tipo pendiente';
  end if;
  if p_kind='TEST_DEBIT' and p_points>public.fivip_get_test_balance() then raise exception 'Puntos de prueba insuficientes'; end if;
  insert into public.fp_test_requests(user_id,kind,points) values(v_user,p_kind,p_points) returning id into v_id;
  return v_id;
end $$;
create function fivip_points_private.review_test_request(p_id uuid,p_approve boolean) returns text
language plpgsql security definer set search_path='' as $$
declare v_row public.fp_test_requests%rowtype; v_status text;
begin
  if auth.uid() is null or not coalesce(public.fivip_is_super_admin(),false) then raise exception 'Acceso no autorizado'; end if;
  if p_approve is null then raise exception 'Decisión inválida'; end if;
  select * into v_row from public.fp_test_requests where id=p_id for update;
  if not found then raise exception 'Solicitud no disponible'; end if;
  if v_row.status<>'PENDING' then return v_row.status; end if;
  if p_approve then
    -- The existing adjustment RPC independently validates admin, test account, reference and balance.
    perform public.fivip_adjust_test_points(v_row.user_id,v_row.kind,v_row.points,'FP-TEST-REQ-'||v_row.id::text,'Solicitud simulada de FP aprobada');
    v_status:='APPROVED';
  else v_status:='REJECTED'; end if;
  update public.fp_test_requests set status=v_status,reviewed_at=now(),reviewed_by=auth.uid() where id=v_row.id;
  return v_status;
end $$;
revoke all on function fivip_points_private.submit_test_request(text,integer),fivip_points_private.review_test_request(uuid,boolean) from public,anon,authenticated;
grant execute on function fivip_points_private.submit_test_request(text,integer),fivip_points_private.review_test_request(uuid,boolean) to authenticated;
create function public.fivip_submit_test_fp_request(p_kind text,p_points integer) returns uuid language sql security invoker set search_path='' as $$ select fivip_points_private.submit_test_request(p_kind,p_points) $$;
create function public.fivip_review_test_fp_request(p_id uuid,p_approve boolean) returns text language sql security invoker set search_path='' as $$ select fivip_points_private.review_test_request(p_id,p_approve) $$;
revoke all on function public.fivip_submit_test_fp_request(text,integer),public.fivip_review_test_fp_request(uuid,boolean) from public,anon,authenticated;
grant execute on function public.fivip_submit_test_fp_request(text,integer),public.fivip_review_test_fp_request(uuid,boolean) to authenticated;
