-- FIVIP Encomiendas: único correlativo global, prefijo según estado.
lock table public.encomienda_preregistros, public.encomiendas in share row exclusive mode;
with refs as (
 select codigo_env as code from public.encomienda_preregistros
 union all select codigo_env from public.encomiendas
 union all select codigo from public.encomiendas
), max_code as (
 select coalesce(max(split_part(code,'-',2)::bigint),0) as ultimo from refs where code ~ '^[A-Z]{3}-[0-9]{5,18}$'
), max_counter as (
 select coalesce(max(ultimo),0) as ultimo from fivip_envios_private.contadores_estado
)
insert into fivip_envios_private.contadores_estado(prefijo,ultimo)
select 'GLB',greatest(max_code.ultimo,max_counter.ultimo) from max_code,max_counter
on conflict(prefijo) do update set ultimo=greatest(fivip_envios_private.contadores_estado.ultimo,excluded.ultimo);
CREATE OR REPLACE FUNCTION fivip_envios_private.asignar_codigo_envio()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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

  -- One global sequence; the state only supplies the displayed prefix.
  insert into fivip_envios_private.contadores_estado(prefijo, ultimo)
  values ('GLB', 1)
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
$function$
;
revoke all on function fivip_envios_private.asignar_codigo_envio() from public, anon, authenticated;
