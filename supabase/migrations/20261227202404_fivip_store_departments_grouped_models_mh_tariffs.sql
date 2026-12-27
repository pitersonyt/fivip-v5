ALTER TABLE public.fivip_store_products
 ADD COLUMN department text NOT NULL DEFAULT 'GENERAL' CHECK (department IN ('HOMBRE','MUJER','NINO','GENERAL')),
 ADD COLUMN model_group uuid,
 ADD COLUMN variant_color text CHECK (variant_color IS NULL OR length(trim(variant_color)) BETWEEN 1 AND 24),
 ADD COLUMN variant_size text CHECK (variant_size IS NULL OR length(trim(variant_size)) BETWEEN 1 AND 10),
 ADD CONSTRAINT fivip_store_group_metadata CHECK ((model_group IS NULL AND variant_color IS NULL AND variant_size IS NULL) OR (model_group IS NOT NULL AND variant_color IS NOT NULL AND variant_size IS NOT NULL));
GRANT INSERT(department,model_group,variant_color,variant_size) ON public.fivip_store_products TO authenticated;
GRANT UPDATE(department) ON public.fivip_store_products TO authenticated;
ALTER TABLE public.fivip_store_mh_catalog
 ADD COLUMN model_code text CHECK (model_code IS NULL OR length(trim(model_code)) BETWEEN 1 AND 40),
 ADD COLUMN color text CHECK (color IS NULL OR length(trim(color)) BETWEEN 1 AND 40),
 ADD COLUMN gramaje_20_01 boolean,
 ADD COLUMN manga_larga boolean,
 ADD CONSTRAINT mh_group_pair CHECK ((model_code IS NULL AND color IS NULL) OR (model_code IS NOT NULL AND color IS NOT NULL));
-- One transaction for all variant rows and optional wholesale settings.
-- The invoker remains subject to existing storefront/product RLS and column grants.
CREATE OR REPLACE FUNCTION public.fivip_store_create_variants(p_store uuid,p_rows jsonb,p_wholesale_currency text DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE r record; sid uuid; owner_id uuid; n integer:=0; group_id uuid:=gen_random_uuid();
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;
 SELECT id,agent_id INTO sid,owner_id FROM public.fivip_storefronts WHERE id=p_store;
 IF NOT FOUND OR NOT fivip_store_private.can_manage(owner_id) THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;
 IF p_wholesale_currency IS NOT NULL AND (owner_id IS NOT NULL OR public.fivip_is_super_admin() IS DISTINCT FROM true) THEN RAISE EXCEPTION 'Solo almacén central' USING ERRCODE='42501'; END IF;
 IF jsonb_typeof(p_rows) IS DISTINCT FROM 'array' OR jsonb_array_length(p_rows) NOT BETWEEN 1 AND 48 THEN RAISE EXCEPTION 'Variantes inválidas'; END IF;
 FOR r IN SELECT * FROM jsonb_to_recordset(p_rows) AS x(sku text,name text,category text,variant text,description text,currency text,cost numeric,price numeric,stock integer,active boolean,image_path text,wholesale_price numeric,suggested_price numeric,department text,variant_color text,variant_size text)
 LOOP
  IF r.sku IS NULL OR r.sku !~ '^[A-Z0-9][A-Z0-9-]{0,59}$' OR r.variant IS NULL OR length(trim(r.variant))=0 OR r.cost IS NULL OR r.price IS NULL OR round(r.cost,2)<>r.cost OR round(r.price,2)<>r.price OR r.stock IS NULL OR r.active IS NULL THEN RAISE EXCEPTION 'Variante inválida'; END IF;
  INSERT INTO public.fivip_store_products(store_id,sku,name,category,variant,description,currency,cost,price,stock,fulfillment,active,image_path,department,model_group,variant_color,variant_size)
  VALUES(p_store,r.sku,r.name,r.category,r.variant,r.description,r.currency,r.cost,r.price,r.stock,'OWN',r.active,r.image_path,coalesce(r.department,'GENERAL'),CASE WHEN r.variant_color IS NOT NULL AND r.variant_size IS NOT NULL THEN group_id ELSE NULL END,r.variant_color,r.variant_size)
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

CREATE OR REPLACE FUNCTION public.fivip_store_public_catalog(p_slug text DEFAULT NULL) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 WITH stores AS MATERIALIZED (
 SELECT s.id,s.slug,s.name,s.description,s.whatsapp,s.logo_path
 FROM public.fivip_storefronts s
 WHERE s.published AND (p_slug IS NULL OR s.slug=p_slug)
 AND (s.agent_id IS NULL OR EXISTS(SELECT 1 FROM public.fivip_agents a WHERE a.id=s.agent_id AND a.status='active'))
 ORDER BY s.agent_id NULLS FIRST,s.name LIMIT 100
 )
 SELECT CASE WHEN p_slug IS NULL THEN jsonb_build_object('stores',coalesce((SELECT jsonb_agg(jsonb_build_object('slug',slug,'name',name,'description',description,'logo_path',logo_path)) FROM stores),'[]'::jsonb))
 ELSE (SELECT jsonb_build_object('store',jsonb_build_object('slug',s.slug,'name',s.name,'description',s.description,'whatsapp',s.whatsapp,'logo_path',s.logo_path),'products',coalesce((
 SELECT jsonb_agg(to_jsonb(p)) FROM (SELECT p.sku,coalesce(src.name,p.name) name,coalesce(src.category,p.category) category,coalesce(src.variant,p.variant) variant,coalesce(src.description,p.description) description,p.currency,p.price,coalesce(src.department,p.department) department,coalesce(src.model_group,p.model_group) model_group,coalesce(src.variant_color,p.variant_color) variant_color,coalesce(src.variant_size,p.variant_size) variant_size,
 CASE WHEN p.source_product_id IS NOT NULL THEN CASE WHEN src.stock>src.reserved THEN 'ON_ORDER' ELSE 'SOLD_OUT' END WHEN p.fulfillment='ON_ORDER' THEN 'ON_ORDER' WHEN p.stock>p.reserved THEN 'AVAILABLE' ELSE 'SOLD_OUT' END availability,
 CASE WHEN p.source_product_id IS NOT NULL THEN src.image_path ELSE p.image_path END image_path
 FROM public.fivip_store_products p LEFT JOIN public.fivip_store_products src ON src.id=p.source_product_id
 WHERE p.store_id=s.id AND p.active AND (p.source_product_id IS NULL OR (src.wholesale_enabled AND p.cost=src.wholesale_price AND p.wholesale_currency=src.wholesale_currency AND (p.currency<>src.wholesale_currency OR p.price>=src.wholesale_price)))
 ORDER BY (p.fulfillment='OWN' AND p.stock>p.reserved) DESC,category,name,p.sku LIMIT 200) p
 ),'[]'::jsonb)) FROM stores s) END
$$;
REVOKE ALL ON FUNCTION public.fivip_store_public_catalog(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fivip_store_public_catalog(text) TO anon,authenticated;


CREATE TABLE public.fivip_store_mh_tariffs (
 id boolean PRIMARY KEY DEFAULT true CHECK (id),
 base_6 numeric(10,2) NOT NULL CHECK(base_6>0),
 base_12 numeric(10,2) NOT NULL CHECK(base_12>0),
 base_24 numeric(10,2) NOT NULL CHECK(base_24>0),
 base_36 numeric(10,2) NOT NULL CHECK(base_36>0),
 base_50 numeric(10,2) NOT NULL CHECK(base_50>0),
 base_100 numeric(10,2) NOT NULL CHECK(base_100>0),
 xl_extra numeric(10,2) NOT NULL CHECK(xl_extra>=0),
 gramaje_extra numeric(10,2) NOT NULL CHECK(gramaje_extra>=0),
 manga_extra numeric(10,2) NOT NULL CHECK(manga_extra>=0)
);
INSERT INTO public.fivip_store_mh_tariffs(id,base_6,base_12,base_24,base_36,base_50,base_100,xl_extra,gramaje_extra,manga_extra)
 VALUES(true,20,19,18.50,18,17.50,17,2,2,5);
ALTER TABLE public.fivip_store_mh_tariffs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.fivip_store_mh_tariffs FROM PUBLIC,anon,authenticated;
GRANT SELECT,UPDATE ON public.fivip_store_mh_tariffs TO authenticated;
CREATE POLICY mh_tariffs_read ON public.fivip_store_mh_tariffs FOR SELECT TO authenticated USING ((SELECT public.fivip_is_super_admin()) IS TRUE);
CREATE POLICY mh_tariffs_write ON public.fivip_store_mh_tariffs FOR UPDATE TO authenticated USING ((SELECT public.fivip_is_super_admin()) IS TRUE) WITH CHECK ((SELECT public.fivip_is_super_admin()) IS TRUE);
