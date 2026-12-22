-- Internal inventory of manually provisioned subscriptions. No provider automation.
alter table public.fazzil_requests
 add column term_months integer not null default 1,
 add column price_usd numeric(10,2),
 add column inventory_required boolean not null default false,
 add column payment_verified_at timestamptz,
 add column activated_on date;
update public.fazzil_requests set price_usd=case plan when 'PREMIUM' then 0 when 'PERSONAL' then 4 else 8 end;
alter table public.fazzil_requests alter column price_usd set not null;
alter table public.fazzil_requests drop constraint fazzil_requests_plan_check, drop constraint fazzil_requests_status_check, drop constraint fazzil_requests_check;
alter table public.fazzil_requests
 add constraint fazzil_requests_plan_check check(plan in ('PREMIUM','PERSONAL','MULTI','UPGRADE')),
 add constraint fazzil_requests_status_check check(status in ('PENDING','ASSIGNED','CONFIRMED','REJECTED')),
 add constraint fazzil_requests_terms_check check(
  (plan='PERSONAL' and term_months in (1,3,7) and price_usd=case term_months when 1 then 4 when 3 then 12 else 24 end) or
  (plan='PREMIUM' and term_months=1 and price_usd=0) or
  (plan='UPGRADE' and term_months=1 and price_usd=4) or
  (plan='MULTI' and term_months=1 and price_usd=8)),
 add constraint fazzil_requests_check check(
  (status='PENDING' and reviewed_at is null and reviewed_by is null and expires_at is null) or
  (status='REJECTED' and reviewed_at is not null and reviewed_by is not null and expires_at is null) or
  (status='ASSIGNED' and inventory_required and reviewed_at is not null and reviewed_by is not null and expires_at is null) or
  (status='CONFIRMED' and reviewed_at is not null and reviewed_by is not null and expires_at is not null and expires_at>reviewed_at)),
 add constraint fazzil_requests_payment_check check(not inventory_required or status not in ('ASSIGNED','CONFIRMED') or price_usd=0 or payment_verified_at is not null);
grant select(term_months,price_usd,inventory_required,payment_verified_at,activated_on) on public.fazzil_requests to authenticated;
create unique index fazzil_one_unactivated on public.fazzil_requests(user_id) where status in ('PENDING','ASSIGNED');
create table public.fazzil_inventory(
 id uuid primary key default gen_random_uuid(),
 provider text not null check(provider in ('OLEADA','STELLA')),
 term_months integer not null check((provider='OLEADA' and term_months in (1,3,7)) or (provider='STELLA' and term_months=1)),
 credential_cipher text not null check(length(credential_cipher) between 30 and 12000),
 username_digest text not null check(username_digest ~ '^[a-f0-9]{64}$'),
 username_hint text not null check(length(username_hint) between 1 and 12),
 cost_usd numeric(10,2) not null check(cost_usd>=0),
 created_at timestamptz not null default now(),
 created_by uuid not null references auth.users(id),
 request_id uuid unique references public.fazzil_requests(id),
 assigned_at timestamptz,
 check((request_id is null)=(assigned_at is null)),
 unique(provider,username_digest)
);
create index fazzil_inventory_stock on public.fazzil_inventory(provider,term_months,created_at) where request_id is null;
alter table public.fazzil_inventory enable row level security;
revoke all on public.fazzil_inventory from public,anon,authenticated;
grant select(id,provider,term_months,username_hint,cost_usd,created_at,request_id,assigned_at) on public.fazzil_inventory to authenticated;
create policy fazzil_inventory_admin_read on public.fazzil_inventory for select to authenticated using ((select public.fivip_is_super_admin()));

create function fivip_fazzil_private.add_stock(p_provider text,p_months integer,p_cipher text,p_digest text,p_hint text,p_cost numeric) returns uuid
language plpgsql security definer set search_path='' as $$
declare v_id uuid;
begin
 if auth.uid() is null or not coalesce(public.fivip_is_super_admin(),false) then raise exception 'Acceso no autorizado'; end if;
 insert into public.fazzil_inventory(provider,term_months,credential_cipher,username_digest,username_hint,cost_usd,created_by)
 values(p_provider,p_months,p_cipher,p_digest,p_hint,p_cost,auth.uid()) returning id into v_id;
 return v_id;
end $$;

create function fivip_fazzil_private.submit_order(p_plan text,p_months integer) returns uuid
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); request_id uuid; price numeric; membership text;
begin
 if u is null or not exists(select 1 from auth.users where id=u and email_confirmed_at is not null and deleted_at is null)
 or public.fivip_is_super_admin() or exists(select 1 from public.fivip_my_agent_access()) or exists(select 1 from public.fivip_my_company_access()) then raise exception 'Acceso no autorizado'; end if;
 if p_plan is null or p_months is null or not ((p_plan='PERSONAL' and p_months in (1,3,7)) or (p_plan in ('PREMIUM','MULTI','UPGRADE') and p_months=1)) then raise exception 'Plan inválido'; end if;
 perform id from public.customer_profiles where id=u for update;
 if not found then raise exception 'Perfil no disponible'; end if;
 membership:=coalesce(public.fivip_effective_plan(),'STANDARD');
 if p_plan in ('PREMIUM','UPGRADE') and membership<>'PREMIUM' then raise exception 'Premium no vigente'; end if;
 -- Apply the eligible monthly discount even if an older client sends the retail plan.
 if membership='PREMIUM' and p_months=1 then
  if p_plan='PERSONAL' then p_plan:='PREMIUM'; end if;
  if p_plan='MULTI' then p_plan:='UPGRADE'; end if;
 end if;
 if exists(select 1 from public.fazzil_requests where user_id=u and status in ('PENDING','ASSIGNED')) then raise exception 'Ya existe una solicitud pendiente'; end if;
 if exists(select 1 from public.fazzil_requests where user_id=u and status='CONFIRMED' and expires_at>now()+interval '7 days') then raise exception 'Suscripción aún vigente'; end if;
 price:=case p_plan when 'PREMIUM' then 0 when 'UPGRADE' then 4 when 'MULTI' then 8 else case p_months when 1 then 4 when 3 then 12 else 24 end end;
 insert into public.fazzil_requests(user_id,plan,term_months,price_usd,inventory_required) values(u,p_plan,p_months,price,true) returning id into request_id;
 return request_id;
end $$;
-- Preserve the old interface during deployment but route all new submissions through inventory.
create or replace function fivip_fazzil_private.submit_request(p_plan text) returns uuid
language sql security definer set search_path='' as $$select fivip_fazzil_private.submit_order(p_plan,1)$$;

create function fivip_fazzil_private.assign_stock(p_id uuid,p_verified boolean) returns uuid
language plpgsql security definer set search_path='' as $$
declare req public.fazzil_requests%rowtype; account uuid; selected_provider text;
begin
 if auth.uid() is null or not coalesce(public.fivip_is_super_admin(),false) then raise exception 'Acceso no autorizado'; end if;
 select * into req from public.fazzil_requests where id=p_id for update;
 if not found or not req.inventory_required then raise exception 'Solicitud no disponible'; end if;
 if req.status in ('ASSIGNED','CONFIRMED') then select id into account from public.fazzil_inventory where request_id=p_id; return account; end if;
 if req.status<>'PENDING' then raise exception 'Solicitud no pendiente'; end if;
 if req.price_usd>0 and p_verified is distinct from true then raise exception 'Verifica el pago'; end if;
 if req.plan in ('PREMIUM','UPGRADE') and not exists(select 1 from public.customer_memberships m join public.membership_plans p on p.code=m.plan_code where m.user_id=req.user_id and m.status='ACTIVE' and m.plan_code='PREMIUM' and m.expires_at>now() and p.active) then raise exception 'Premium no vigente'; end if;
 selected_provider:=case when req.plan in ('MULTI','UPGRADE') then 'STELLA' else 'OLEADA' end;
 select id into account from public.fazzil_inventory where provider=selected_provider and term_months=req.term_months and request_id is null order by created_at,id for update skip locked limit 1;
 if account is null then raise exception 'Sin inventario disponible'; end if;
 update public.fazzil_inventory set request_id=p_id,assigned_at=now() where id=account;
 update public.fazzil_requests set status='ASSIGNED',reviewed_at=now(),reviewed_by=auth.uid(),payment_verified_at=case when req.price_usd>0 then now() else null end where id=p_id;
 return account;
end $$;

create function fivip_fazzil_private.activate_stock(p_id uuid,p_start date,p_end date) returns text
language plpgsql security definer set search_path='' as $$
declare req public.fazzil_requests%rowtype; exp timestamptz; today date:=(now() at time zone 'America/Lima')::date;
begin
 if auth.uid() is null or not coalesce(public.fivip_is_super_admin(),false) then raise exception 'Acceso no autorizado'; end if;
 select * into req from public.fazzil_requests where id=p_id for update;
 if not found or not req.inventory_required or req.status<>'ASSIGNED' then raise exception 'Solicitud no asignada'; end if;
 if p_start is null or p_end is null or p_start>today or p_start<(req.reviewed_at at time zone 'America/Lima')::date or p_end<p_start or p_end>(p_start+make_interval(months=>req.term_months))::date then raise exception 'Fechas inválidas'; end if;
 exp:=(p_end+1)::timestamp at time zone 'America/Lima';
 if exp<=req.reviewed_at then raise exception 'Vencimiento inválido'; end if;
 update public.fazzil_requests set status='CONFIRMED',activated_on=p_start,expires_at=exp where id=p_id;
 return 'CONFIRMED';
end $$;

-- Legacy confirmations stay available only for legacy requests. New ones require a stock assignment.
create or replace function fivip_fazzil_private.review_request(p_id uuid,p_confirm boolean,p_expires date) returns text
language plpgsql security definer set search_path='' as $$
declare req public.fazzil_requests%rowtype; exp timestamptz; member_exp timestamptz;
begin
 if auth.uid() is null or not public.fivip_is_super_admin() then raise exception 'Acceso no autorizado'; end if;
 if p_confirm is null then raise exception 'Decisión inválida'; end if;
 select * into req from public.fazzil_requests where id=p_id for update;
 if not found then raise exception 'Solicitud no disponible'; end if;
 if req.status<>'PENDING' then return req.status; end if;
 if p_confirm then
  if req.inventory_required then raise exception 'Asigna una cuenta del inventario'; end if;
  if p_expires is null then raise exception 'Indica vencimiento'; end if;
  exp := (p_expires+1)::timestamp at time zone 'America/Lima';
  if exp<=now() or exp>now()+interval '2 years' then raise exception 'Vencimiento inválido'; end if;
  if req.plan='PREMIUM' then
   select m.expires_at into member_exp from public.customer_memberships m join public.membership_plans p on p.code=m.plan_code where m.user_id=req.user_id and m.status='ACTIVE' and m.plan_code='PREMIUM' and m.expires_at>now() and p.active=true;
   if member_exp is null then raise exception 'Premium no vigente'; end if;
   exp:=least(exp,member_exp);
  end if;
  update public.fazzil_requests set status='CONFIRMED',reviewed_at=now(),reviewed_by=auth.uid(),expires_at=exp where id=p_id;
  return 'CONFIRMED';
 end if;
 update public.fazzil_requests set status='REJECTED',reviewed_at=now(),reviewed_by=auth.uid() where id=p_id;
 return 'REJECTED';
end $$;

create function fivip_fazzil_private.read_stock(p_id uuid) returns text
language plpgsql security definer set search_path='' as $$
declare result text;
begin
 if auth.uid() is null then raise exception 'Acceso no autorizado'; end if;
 select i.credential_cipher into result from public.fazzil_inventory i left join public.fazzil_requests r on r.id=i.request_id
 where (public.fivip_is_super_admin() and i.id=p_id) or
 (r.id=p_id and r.user_id=auth.uid() and exists(select 1 from auth.users u where u.id=auth.uid() and u.deleted_at is null and u.email_confirmed_at is not null)
 and not exists(select 1 from public.fivip_my_agent_access()) and not exists(select 1 from public.fivip_my_company_access())
 and (r.status='ASSIGNED' or (r.status='CONFIRMED' and r.expires_at>now())) and (r.plan<>'PREMIUM' or public.fivip_effective_plan()='PREMIUM'));
 if result is null then raise exception 'Cuenta no disponible'; end if;
 return result;
end $$;

revoke all on function fivip_fazzil_private.add_stock(text,integer,text,text,text,numeric),fivip_fazzil_private.submit_order(text,integer),fivip_fazzil_private.assign_stock(uuid,boolean),fivip_fazzil_private.activate_stock(uuid,date,date),fivip_fazzil_private.read_stock(uuid) from public,anon,authenticated;
grant execute on function fivip_fazzil_private.add_stock(text,integer,text,text,text,numeric),fivip_fazzil_private.submit_order(text,integer),fivip_fazzil_private.assign_stock(uuid,boolean),fivip_fazzil_private.activate_stock(uuid,date,date),fivip_fazzil_private.read_stock(uuid) to authenticated;
create function public.fivip_fazzil_add_stock(p_provider text,p_months integer,p_cipher text,p_digest text,p_hint text,p_cost numeric) returns uuid language sql security invoker set search_path='' as $$select fivip_fazzil_private.add_stock(p_provider,p_months,p_cipher,p_digest,p_hint,p_cost)$$;
create function public.fivip_fazzil_submit_order(p_plan text,p_months integer) returns uuid language sql security invoker set search_path='' as $$select fivip_fazzil_private.submit_order(p_plan,p_months)$$;
create function public.fivip_fazzil_assign_stock(p_id uuid,p_verified boolean) returns uuid language sql security invoker set search_path='' as $$select fivip_fazzil_private.assign_stock(p_id,p_verified)$$;
create function public.fivip_fazzil_activate_stock(p_id uuid,p_start date,p_end date) returns text language sql security invoker set search_path='' as $$select fivip_fazzil_private.activate_stock(p_id,p_start,p_end)$$;
create function public.fivip_fazzil_read_stock(p_id uuid) returns text language sql security invoker set search_path='' as $$select fivip_fazzil_private.read_stock(p_id)$$;
revoke all on function public.fivip_fazzil_add_stock(text,integer,text,text,text,numeric),public.fivip_fazzil_submit_order(text,integer),public.fivip_fazzil_assign_stock(uuid,boolean),public.fivip_fazzil_activate_stock(uuid,date,date),public.fivip_fazzil_read_stock(uuid) from public,anon,authenticated;
grant execute on function public.fivip_fazzil_add_stock(text,integer,text,text,text,numeric),public.fivip_fazzil_submit_order(text,integer),public.fivip_fazzil_assign_stock(uuid,boolean),public.fivip_fazzil_activate_stock(uuid,date,date),public.fivip_fazzil_read_stock(uuid) to authenticated;
