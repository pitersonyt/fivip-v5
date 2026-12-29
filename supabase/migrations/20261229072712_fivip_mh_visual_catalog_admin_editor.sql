alter table public.fivip_store_mh_catalog
 add column if not exists hidden boolean not null default false,
 add column if not exists is_cover boolean not null default false,
 add column if not exists manual_entry boolean not null default false;
alter table public.fivip_store_mh_catalog add constraint mh_cover_has_model check (not is_cover or model_code is not null);
create unique index if not exists mh_one_cover_per_model on public.fivip_store_mh_catalog(category,model_code) where is_cover;
create or replace function public.fivip_mh_edit_catalog(p_action text,p_category text,p_codes text[],p_model text default null,p_colors jsonb default '{}'::jsonb,p_cover text default null)
returns integer language plpgsql security invoker set search_path='' as $$
declare n integer; v_model text; v_code text; v_color text;
begin
 if auth.uid() is null or public.fivip_is_super_admin() is distinct from true then raise exception 'Acceso no autorizado' using errcode='42501'; end if;
 if p_category is null or p_category not in ('regular','slim','boxy') or p_action is null or p_action not in ('group','ungroup','hide','show','cover','add') or p_codes is null or cardinality(p_codes) not between 1 and 100 or array_position(p_codes,null) is not null or (select count(distinct x) from unnest(p_codes) x)<>cardinality(p_codes) then raise exception 'Selección inválida'; end if;
 if exists(select 1 from unnest(p_codes) x where x<>trim(x) or x !~ '^[A-Za-z0-9][A-Za-z0-9#._/ +(){}-]{0,79}$') then raise exception 'Código inválido'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('fivip_mh_editor:'||p_category));
 if p_action='add' then
  if cardinality(p_codes)<>1 then raise exception 'Agrega una referencia a la vez'; end if;
  insert into public.fivip_store_mh_catalog(category,source_code,available_sizes,checked_at,manual_entry)
  values(p_category,p_codes[1],array[]::text[],'1970-01-01 00:00:00+00'::timestamptz,true) on conflict(category,source_code) do nothing;
  get diagnostics n=row_count;
  if n<>1 then raise exception 'Este código ya existe'; end if;
  return n;
 end if;
 perform 1 from public.fivip_store_mh_catalog where category=p_category order by source_code for update;
 select count(*) into n from public.fivip_store_mh_catalog where category=p_category and source_code=any(p_codes);
 if n<>cardinality(p_codes) then raise exception 'Faltan referencias; actualiza el catálogo'; end if;
 if p_action='group' then
  v_model:=trim(p_model);
  if v_model is null or length(v_model) not between 1 and 40 or p_colors is null or jsonb_typeof(p_colors)<>'object' then raise exception 'Escribe un modelo y los colores'; end if;
  foreach v_code in array p_codes loop
   v_color:=trim(p_colors->>v_code);
   if v_color is null or length(v_color) not between 1 and 40 then raise exception 'Cada referencia necesita su color'; end if;
  end loop;
  if (select count(distinct lower(trim(p_colors->>x))) from unnest(p_codes) x)<>cardinality(p_codes) then raise exception 'No repitas colores dentro del modelo'; end if;
  if exists(select 1 from public.fivip_store_mh_catalog c where c.category=p_category and c.model_code=v_model and not(c.source_code=any(p_codes)) and lower(trim(c.color)) in (select lower(trim(p_colors->>x)) from unnest(p_codes) x)) then raise exception 'El modelo ya tiene uno de esos colores'; end if;
  update public.fivip_store_mh_catalog set model_code=v_model,color=trim(p_colors->>source_code),is_cover=false where category=p_category and source_code=any(p_codes);
  if p_cover is not null then
   if not(p_cover=any(p_codes)) then raise exception 'Portada inválida'; end if;
   update public.fivip_store_mh_catalog set is_cover=false where category=p_category and model_code=v_model and is_cover;
   update public.fivip_store_mh_catalog set is_cover=true where category=p_category and source_code=p_cover;
  end if;
 elsif p_action='ungroup' then
  update public.fivip_store_mh_catalog set model_code=null,color=null,is_cover=false where category=p_category and source_code=any(p_codes);
 elsif p_action='hide' or p_action='show' then
  update public.fivip_store_mh_catalog set hidden=(p_action='hide') where category=p_category and source_code=any(p_codes);
 elsif p_action='cover' then
  if cardinality(p_codes)<>1 then raise exception 'Selecciona una sola portada'; end if;
  select model_code into v_model from public.fivip_store_mh_catalog where category=p_category and source_code=p_codes[1] and not hidden;
  if v_model is null then raise exception 'La portada debe ser una referencia visible y agrupada'; end if;
  update public.fivip_store_mh_catalog set is_cover=false where category=p_category and model_code=v_model and is_cover;
  update public.fivip_store_mh_catalog set is_cover=true where category=p_category and source_code=p_codes[1];
 end if;
 return n;
end;
$$;
revoke all on function public.fivip_mh_edit_catalog(text,text,text[],text,jsonb,text) from public,anon;
grant execute on function public.fivip_mh_edit_catalog(text,text,text[],text,jsonb,text) to authenticated;