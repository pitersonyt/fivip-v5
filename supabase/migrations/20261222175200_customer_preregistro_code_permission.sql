-- Allow validated customer intake to generate its own ENV code; keep shipment and direct table privileges unchanged.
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
  v_agent_allowed boolean:=false;
  v_customer_allowed boolean:=false;
begin
  -- The application's RLS remains in force; this private trigger additionally
  -- validates the authenticated writer before accessing the shared counter.
  if v_actor is not null then
    if tg_table_name='encomienda_preregistros' then
      v_agent_allowed:=new.registered_agent_id is not null and new.user_id=v_actor and new.customer_packages is not null and exists(select 1 from public.fivip_agents a where a.id=new.registered_agent_id and a.company_id=new.company_id and a.user_id=v_actor and a.status='active');
      -- Only a confirmed ordinary customer creating their own pending pre-registration.
      -- Table RLS remains admin-only for direct INSERT; the validated customer RPC supplies this row.
      v_customer_allowed:=new.registered_agent_id is null and new.agent_client_id is null and new.user_id=v_actor and new.customer_packages is not null and new.estado='Pendiente' and new.encomienda_id is null
        and exists(select 1 from public.customer_profiles p join auth.users u on u.id=p.id where p.id=v_actor and u.email_confirmed_at is not null and u.deleted_at is null)
        and public.fivip_is_super_admin() is false and not exists(select 1 from public.fivip_my_agent_access()) and not exists(select 1 from public.fivip_my_company_access());
    end if;
    if new.user_id is distinct from v_actor
       or (not v_agent_allowed and not v_customer_allowed and (not coalesce(public.fivip_can_manage_company(new.company_id), false)
       or not coalesce(public.fivip_is_super_admin(), false))) then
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
$function$;
