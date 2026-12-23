-- Private address book for parcel recipients, independent of remittance beneficiaries.
create table public.customer_shipping_recipients (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references public.customer_profiles(id) on delete cascade,
 name text not null check (char_length(btrim(name)) between 1 and 300),
 document_number text not null check (char_length(btrim(document_number)) between 1 and 300),
 phone text not null check (char_length(btrim(phone)) between 1 and 300),
 region text not null check (char_length(btrim(region)) between 1 and 300),
 city text not null check (char_length(btrim(city)) between 1 and 300),
 agency_id uuid references public.zoom_agencias(id) on delete set null,
 delivery_mode text not null check (delivery_mode in ('AGENCY','DOOR')),
 delivery_address text check (delivery_address is null or char_length(btrim(delivery_address)) between 5 and 300),
 updated_at timestamptz not null default now(),
 unique(owner_id, document_number),
 check (delivery_mode <> 'DOOR' or (agency_id is null and delivery_address is not null)),
 check (delivery_mode <> 'AGENCY' or delivery_address is null)
);
alter table public.customer_shipping_recipients enable row level security;
revoke all on public.customer_shipping_recipients from public, anon, authenticated;
grant select, insert, update, delete on public.customer_shipping_recipients to authenticated;
create policy customer_shipping_recipients_select on public.customer_shipping_recipients
 for select to authenticated using ((select auth.uid())=owner_id);
create policy customer_shipping_recipients_insert on public.customer_shipping_recipients
 for insert to authenticated with check ((select auth.uid())=owner_id);
create policy customer_shipping_recipients_update on public.customer_shipping_recipients
 for update to authenticated using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);
create policy customer_shipping_recipients_delete on public.customer_shipping_recipients
 for delete to authenticated using ((select auth.uid())=owner_id);
create index customer_shipping_recipients_agency_idx on public.customer_shipping_recipients(agency_id);
