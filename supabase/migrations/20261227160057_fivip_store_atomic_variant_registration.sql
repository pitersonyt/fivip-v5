-- One transaction for all variant rows and optional wholesale settings.
-- The invoker remains subject to existing storefront/product RLS and column grants.
CREATE FUNCTION public.fivip_store_create_variants(p_store uuid,p_rows jsonb,p_wholesale_currency text DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE r record; sid uuid; owner_id uuid; n integer:=0;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;
 SELECT id,agent_id INTO sid,owner_id FROM public.fivip_storefronts WHERE id=p_store;
 IF NOT FOUND OR NOT fivip_store_private.can_manage(owner_id) THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;
 IF p_wholesale_currency IS NOT NULL AND (owner_id IS NOT NULL OR public.fivip_is_super_admin() IS DISTINCT FROM true) THEN RAISE EXCEPTION 'Solo almacén central' USING ERRCODE='42501'; END IF;
 IF jsonb_typeof(p_rows) IS DISTINCT FROM 'array' OR jsonb_array_length(p_rows) NOT BETWEEN 1 AND 48 THEN RAISE EXCEPTION 'Variantes inválidas'; END IF;
 FOR r IN SELECT * FROM jsonb_to_recordset(p_rows) AS x(sku text,name text,category text,variant text,description text,currency text,cost numeric,price numeric,stock integer,active boolean,image_path text,wholesale_price numeric,suggested_price numeric)
 LOOP
  IF r.sku IS NULL OR r.sku !~ '^[A-Z0-9][A-Z0-9-]{0,59}$' OR r.variant IS NULL OR length(trim(r.variant))=0 OR r.cost IS NULL OR r.price IS NULL OR round(r.cost,2)<>r.cost OR round(r.price,2)<>r.price OR r.stock IS NULL OR r.active IS NULL THEN RAISE EXCEPTION 'Variante inválida'; END IF;
  INSERT INTO public.fivip_store_products(store_id,sku,name,category,variant,description,currency,cost,price,stock,fulfillment,active,image_path)
  VALUES(p_store,r.sku,r.name,r.category,r.variant,r.description,r.currency,r.cost,r.price,r.stock,'OWN',r.active,r.image_path)
  RETURNING id INTO sid;
  IF p_wholesale_currency IS NOT NULL THEN
   IF public.fivip_store_wholesale_config_v2(sid,true,r.wholesale_price,r.suggested_price,p_wholesale_currency) IS DISTINCT FROM true THEN RAISE EXCEPTION 'Precio mayorista inválido'; END IF;
  END IF;
  n:=n+1;
 END LOOP;
 RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.fivip_store_create_variants(uuid,jsonb,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fivip_store_create_variants(uuid,jsonb,text) TO authenticated;
