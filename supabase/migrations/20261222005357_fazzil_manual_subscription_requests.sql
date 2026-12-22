-- Manual subscription requests. No payments or provider credentials are stored.
create schema if not exists fivip_fazzil_private;
revoke all on schema fivip_fazzil_private from public,anon,authenticated;
grant usage on schema fivip_fazzil_private to authenticated;
create table public.fazzil_requests (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.customer_profiles(id),
 plan text not null check(plan in ('PREMIUM','PERSONAL','MULTI')),
 status text not null default 'PENDING' check(status in ('PENDING','CONFIRMED','REJECTED')),
 created_at timestamptz not null default now(),
 reviewed_at timestamptz,
 reviewed_by uuid references auth.users(id),
 expires_at timestamptz,
 check ((status='PENDING' and reviewed_at is null and reviewed_by is null and expires_at is null)
 or (status='REJECTED' and reviewed_at is not null and reviewed_by is not null and expires_at is null)
 or (status='CONFIRMED' and reviewed_at is not null and reviewed_by is not null and expires_at is not null and expires_at>reviewed_at))
);
create unique index fazzil_one_pending on public.fazzil_requests(user_id) where status='PENDING';
create index fazzil_user_created on public.fazzil_requests(user_id,created_at desc);
create index fazzil_status_created on public.fazzil_requests(status,created_at);
alter table public.fazzil_requests enable row level security;
revoke all on public.fazzil_requests from public,anon,authenticated;
grant select(id,user_id,plan,status,created_at,reviewed_at,expires_at) on public.fazzil_requests to authenticated;
create policy fazzil_read_own_or_admin on public.fazzil_requests for select to authenticated
 using ((select auth.uid())=user_id or (select public.fivip_is_super_admin()));
create function fivip_fazzil_private.submit_request(p_plan text) returns uuid
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); request_id uuid;
begin
 if u is null or not exists(select 1 from auth.users where id=u and email_confirmed_at is not null and deleted_at is null)
 or public.fivip_is_super_admin() or exists(select 1 from public.fivip_my_agent_access())
 or exists(select 1 from public.fivip_my_company_access()) then raise exception 'Acceso no autorizado'; end if;
 if p_plan is null or p_plan not in ('PREMIUM','PERSONAL','MULTI') then raise exception 'Plan inválido'; end if;
 perform id from public.customer_profiles where id=u for update;
 if not found then raise exception 'Perfil no disponible'; end if;
 if p_plan='PREMIUM' and public.fivip_effective_plan()<>'PREMIUM' then raise exception 'Premium no vigente'; end if;
 select id into request_id from public.fazzil_requests where user_id=u and status='PENDING';
 if found then raise exception 'Ya existe una solicitud pendiente'; end if;
 if exists(select 1 from public.fazzil_requests where user_id=u and status='CONFIRMED' and expires_at>now()+interval '7 days'
 and (plan<>'PREMIUM' or public.fivip_effective_plan()='PREMIUM')) then raise exception 'Suscripción aún vigente'; end if;
 insert into public.fazzil_requests(user_id,plan) values(u,p_plan) returning id into request_id;
 return request_id;
end $$;
create function fivip_fazzil_private.review_request(p_id uuid,p_confirm boolean,p_expires date) returns text
language plpgsql security definer set search_path='' as $$
declare req public.fazzil_requests%rowtype; exp timestamptz; member_exp timestamptz;
begin
 if auth.uid() is null or not public.fivip_is_super_admin() then raise exception 'Acceso no autorizado'; end if;
 if p_confirm is null then raise exception 'Decisión inválida'; end if;
 select * into req from public.fazzil_requests where id=p_id for update;
 if not found then raise exception 'Solicitud no disponible'; end if;
 if req.status<>'PENDING' then return req.status; end if;
 if p_confirm then
  if p_expires is null then raise exception 'Indica vencimiento'; end if;
  exp := (p_expires+1)::timestamp at time zone 'America/Lima';
  if exp<=now() or exp>now()+interval '2 years' then raise exception 'Vencimiento inválido'; end if;
  if req.plan='PREMIUM' then
   select m.expires_at into member_exp from public.customer_memberships m join public.membership_plans p on p.code=m.plan_code
   where m.user_id=req.user_id and m.status='ACTIVE' and m.plan_code='PREMIUM' and m.expires_at>now() and p.active=true;
   if member_exp is null then raise exception 'Premium no vigente'; end if;
   exp:=least(exp,member_exp);
  end if;
  update public.fazzil_requests set status='CONFIRMED',reviewed_at=now(),reviewed_by=auth.uid(),expires_at=exp where id=p_id;
  return 'CONFIRMED';
 end if;
 update public.fazzil_requests set status='REJECTED',reviewed_at=now(),reviewed_by=auth.uid() where id=p_id;
 return 'REJECTED';
end $$;
revoke all on function fivip_fazzil_private.submit_request(text),fivip_fazzil_private.review_request(uuid,boolean,date) from public,anon,authenticated;
grant execute on function fivip_fazzil_private.submit_request(text),fivip_fazzil_private.review_request(uuid,boolean,date) to authenticated;
create function public.fivip_fazzil_submit(p_plan text) returns uuid language sql security invoker set search_path='' as $$select fivip_fazzil_private.submit_request(p_plan)$$;
create function public.fivip_fazzil_review(p_id uuid,p_confirm boolean,p_expires date) returns text language sql security invoker set search_path='' as $$select fivip_fazzil_private.review_request(p_id,p_confirm,p_expires)$$;
revoke all on function public.fivip_fazzil_submit(text),public.fivip_fazzil_review(uuid,boolean,date) from public,anon,authenticated;
grant execute on function public.fivip_fazzil_submit(text),public.fivip_fazzil_review(uuid,boolean,date) to authenticated;
