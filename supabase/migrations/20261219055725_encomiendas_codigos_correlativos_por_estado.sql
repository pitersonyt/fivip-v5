-- Encomiendas: numeración correlativa permanente por estado de Venezuela.
-- Las referencias existentes se conservan; cada pre-registro reserva su código.
create schema if not exists fivip_envios_private;
revoke all on schema fivip_envios_private from public, anon, authenticated;

create table if not exists fivip_envios_private.contadores_estado (
  prefijo text primary key check (prefijo ~ '^[A-Z]{3}$'),
  ultimo bigint not null check (ultimo >= 0)
);
alter table fivip_envios_private.contadores_estado enable row level security;
revoke all on table fivip_envios_private.contadores_estado from public, anon, authenticated;

create or replace function fivip_envios_private.prefijo_estado(p_estado text)
returns text language sql immutable strict set search_path = '' as $$
 select case pg_catalog.regexp_replace(pg_catalog.translate(pg_catalog.lower(pg_catalog.btrim(p_estado)),
    'áéíóúü','aeiouu'), '\s+', ' ', 'g')
 when 'amazonas' then 'AMA'
 when 'anzoategui' then 'ANZ'
 when 'apure' then 'APU'
 when 'aragua' then 'ARA'
 when 'barinas' then 'BAR'
 when 'bolivar' then 'BOL'
 when 'carabobo' then 'CAR'
 when 'cojedes' then 'COJ'
 when 'delta amacuro' then 'DEL'
 when 'distrito capital' then 'DCA'
 when 'falcon' then 'FAL'
 when 'guarico' then 'GUA'
 when 'la guaira' then 'LAG'
 when 'vargas' then 'LAG'
 when 'lara' then 'LAR'
 when 'merida' then 'MER'
 when 'miranda' then 'MIR'
 when 'monagas' then 'MON'
 when 'nueva esparta' then 'NES'
 when 'portuguesa' then 'POR'
 when 'sucre' then 'SUC'
 when 'tachira' then 'TAC'
 when 'trujillo' then 'TRU'
 when 'yaracuy' then 'YAR'
 when 'zulia' then 'ZUL'
 else null end;
$$;
revoke all on function fivip_envios_private.prefijo_estado(text) from public, anon, authenticated;

-- Continue existing state-prefixed numbers if they were previously imported.
with refs as (
  select codigo_env as code from public.encomienda_preregistros
  union all select codigo_env from public.encomiendas
  union all select codigo from public.encomiendas
), maxima as (
  select pg_catalog.split_part(code, '-', 1) as prefijo,
         max(pg_catalog.split_part(code, '-', 2)::bigint) as ultimo
  from refs where code ~ '^[A-Z]{3}-[0-9]{5,18}$' group by 1
)
insert into fivip_envios_private.contadores_estado(prefijo, ultimo)
select prefijo, ultimo from maxima
on conflict (prefijo) do update
set ultimo = greatest(fivip_envios_private.contadores_estado.ultimo, excluded.ultimo);

create or replace function fivip_envios_private.asignar_codigo_envio()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_prefijo text;
  v_pre_codigo text;
  v_pre_estado text;
  v_numero bigint;
begin
  -- The application's RLS remains in force; this private trigger additionally
  -- validates the authenticated writer before accessing the shared counter.
  if v_actor is not null then
    if new.user_id is distinct from v_actor
       or not coalesce(public.fivip_can_manage_company(new.company_id), false)
       or not coalesce(public.fivip_is_super_admin(), false) then
      raise exception using errcode = '42501', message = 'No tienes permisos para generar el código de envío.';
    end if;
  elsif pg_catalog.current_setting('role', true) in ('anon', 'authenticated') then
    raise exception using errcode = '42501', message = 'Se requiere una sesión válida.';
  end if;

  v_prefijo := fivip_envios_private.prefijo_estado(new.destinatario_estado);
  if v_prefijo is null then
    raise exception using errcode = '22023', message = 'Selecciona un estado de destino válido para generar el código de envío.';
  end if;

  if tg_table_name = 'encomiendas' then
    if new.preregistro_id is not null then
      select p.codigo_env, p.destinatario_estado
        into v_pre_codigo, v_pre_estado
      from public.encomienda_preregistros p
      where p.id = new.preregistro_id and p.company_id = new.company_id
        and p.source_system = new.source_system and p.estado = 'Pendiente';
      if not found then
        raise exception using errcode = '22023', message = 'El pre-registro no está disponible para convertir.';
      end if;
      if v_pre_codigo is not null and pg_catalog.btrim(v_pre_codigo) <> '' then
        if v_pre_codigo ~ '^[A-Z]{3}-[0-9]{5,}$'
           and fivip_envios_private.prefijo_estado(v_pre_estado) is distinct from v_prefijo then
          raise exception using errcode = '22023', message = 'El código ya está asignado a otro estado. Anula el pre-registro y crea uno nuevo si cambió el estado de destino.';
        end if;
        new.codigo_env := v_pre_codigo;
        if v_pre_codigo ~ '^[A-Z]{3}-[0-9]{5,}$' then
          new.codigo := v_pre_codigo;
        end if;
        return new;
      end if;
    end if;
  end if;

  -- The atomic UPSERT serializes inserts for the same state even when two
  -- people submit at the same moment. Counters never reset or decrement.
  insert into fivip_envios_private.contadores_estado(prefijo, ultimo)
  values (v_prefijo, 1)
  on conflict (prefijo) do update
    set ultimo = fivip_envios_private.contadores_estado.ultimo + 1
  returning ultimo into v_numero;
  new.codigo_env := v_prefijo || '-' ||
    pg_catalog.lpad(v_numero::text, greatest(5, pg_catalog.length(v_numero::text)), '0');

  if tg_table_name = 'encomiendas' then
    new.codigo := new.codigo_env;
  end if;
  return new;
end;
$$;
revoke all on function fivip_envios_private.asignar_codigo_envio() from public, anon, authenticated;

create or replace function fivip_envios_private.proteger_codigo_envio()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.codigo_env ~ '^[A-Z]{3}-[0-9]{5,}$' then
    if new.codigo_env is distinct from old.codigo_env then
      raise exception using errcode = '22023', message = 'El código de envío asignado es permanente.';
    end if;
    if fivip_envios_private.prefijo_estado(new.destinatario_estado)
         is distinct from fivip_envios_private.prefijo_estado(old.destinatario_estado) then
      raise exception using errcode = '22023', message = 'No se puede cambiar el estado de destino de un código ya asignado.';
    end if;
  elsif new.codigo_env is distinct from old.codigo_env and new.codigo_env ~ '^[A-Z]{3}-[0-9]{5,}$' then
    raise exception using errcode = '22023', message = 'Los códigos correlativos solo se asignan al registrar un envío.';
  end if;
  return new;
end;
$$;
revoke all on function fivip_envios_private.proteger_codigo_envio() from public, anon, authenticated;

create trigger asignar_codigo_envio_insert before insert on public.encomienda_preregistros
for each row execute function fivip_envios_private.asignar_codigo_envio();
create trigger asignar_codigo_envio_insert before insert on public.encomiendas
for each row execute function fivip_envios_private.asignar_codigo_envio();
create trigger proteger_codigo_envio_update before update of codigo_env, destinatario_estado on public.encomienda_preregistros
for each row execute function fivip_envios_private.proteger_codigo_envio();
create trigger proteger_codigo_envio_update before update of codigo_env, destinatario_estado on public.encomiendas
for each row execute function fivip_envios_private.proteger_codigo_envio();
