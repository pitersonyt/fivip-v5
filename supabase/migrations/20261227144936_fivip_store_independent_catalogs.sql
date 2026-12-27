-- FIVIP STORE phase 1. Independent catalogs, no orders or accounting changes.
CREATE SCHEMA IF NOT EXISTS fivip_store_private;
REVOKE ALL ON SCHEMA fivip_store_private FROM PUBLIC,anon,authenticated;
GRANT USAGE ON SCHEMA fivip_store_private TO authenticated;

CREATE TABLE public.fivip_storefronts(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 agent_id uuid REFERENCES public.fivip_agents(id),
 slug text NOT NULL UNIQUE CHECK(slug ~ '^[a-z0-9][a-z0-9-]{2,39}$'),
 name text NOT NULL CHECK(length(trim(name)) BETWEEN 3 AND 90),
 description text NOT NULL DEFAULT '' CHECK(length(description)<=400),
 whatsapp text CHECK(whatsapp IS NULL OR whatsapp ~ '^[1-9][0-9]{7,14}$'),
 logo_path text,
 published boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(logo_path IS NULL OR logo_path ~ ('^'||id::text||'/[0-9a-f-]{36}\.(jpg|png|webp)$'))
);
CREATE UNIQUE INDEX fivip_storefront_one_agent ON public.fivip_storefronts(agent_id) WHERE agent_id IS NOT NULL;
CREATE UNIQUE INDEX fivip_storefront_one_central ON public.fivip_storefronts((agent_id IS NULL)) WHERE agent_id IS NULL;
CREATE TABLE public.fivip_store_products(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 store_id uuid NOT NULL REFERENCES public.fivip_storefronts(id),
 sku text NOT NULL CHECK(length(trim(sku)) BETWEEN 1 AND 60),
 name text NOT NULL CHECK(length(trim(name)) BETWEEN 2 AND 120),
 category text NOT NULL DEFAULT 'General' CHECK(length(trim(category)) BETWEEN 1 AND 60),
 variant text NOT NULL DEFAULT '' CHECK(length(variant)<=100),
 description text NOT NULL DEFAULT '' CHECK(length(description)<=600),
 currency text NOT NULL CHECK(currency IN ('PEN','USD','USDT','COP','VES','ARS','CLP','EUR','MXN','CRC','BRL','BOB','UYU','PYG')),
 cost numeric(14,2) NOT NULL CHECK(cost>=0 AND cost<1000000000000),
 price numeric(14,2) NOT NULL CHECK(price>0 AND price<1000000000000),
 stock integer NOT NULL DEFAULT 0 CHECK(stock BETWEEN 0 AND 1000000),
 fulfillment text NOT NULL DEFAULT 'OWN' CHECK(fulfillment IN ('OWN','ON_ORDER')),
 active boolean NOT NULL DEFAULT false,
 image_path text,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(image_path IS NULL OR image_path ~ ('^'||store_id::text||'/[0-9a-f-]{36}\.(jpg|png|webp)$')),
 CHECK(fulfillment='OWN' OR stock=0)
);
CREATE UNIQUE INDEX fivip_store_product_sku ON public.fivip_store_products(store_id,lower(trim(sku)));
CREATE INDEX fivip_store_product_catalog ON public.fivip_store_products(store_id,active,category,name);
ALTER TABLE public.fivip_storefronts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fivip_store_products ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.fivip_storefronts,public.fivip_store_products FROM PUBLIC,anon,authenticated;

-- Only a current active agent of the principal FIVIP company, or superadmin.
CREATE FUNCTION fivip_store_private.can_manage(p_agent uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT auth.uid() IS NOT NULL AND (public.fivip_is_super_admin() OR EXISTS(
 SELECT 1 FROM public.fivip_agents a JOIN public.fivip_companies c ON c.id=a.company_id
 WHERE a.id=p_agent AND a.user_id=auth.uid() AND a.status='active' AND c.slug='fivip' AND c.company_type='principal'))
$$;
REVOKE ALL ON FUNCTION fivip_store_private.can_manage(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION fivip_store_private.can_manage(uuid) TO authenticated;
GRANT SELECT ON public.fivip_storefronts,public.fivip_store_products TO authenticated;
GRANT UPDATE(name,description,whatsapp,logo_path) ON public.fivip_storefronts TO authenticated;
GRANT INSERT(store_id,sku,name,category,variant,description,currency,cost,price,stock,fulfillment,active,image_path) ON public.fivip_store_products TO authenticated;
GRANT UPDATE(sku,name,category,variant,description,currency,cost,price,stock,fulfillment,active,image_path) ON public.fivip_store_products TO authenticated;
CREATE POLICY storefront_read ON public.fivip_storefronts FOR SELECT TO authenticated USING (fivip_store_private.can_manage(agent_id));
CREATE POLICY storefront_edit ON public.fivip_storefronts FOR UPDATE TO authenticated USING (fivip_store_private.can_manage(agent_id)) WITH CHECK (fivip_store_private.can_manage(agent_id));
CREATE POLICY product_read ON public.fivip_store_products FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.fivip_storefronts s WHERE s.id=store_id));
CREATE POLICY product_insert ON public.fivip_store_products FOR INSERT TO authenticated WITH CHECK (EXISTS(SELECT 1 FROM public.fivip_storefronts s WHERE s.id=store_id));
CREATE POLICY product_edit ON public.fivip_store_products FOR UPDATE TO authenticated USING (EXISTS(SELECT 1 FROM public.fivip_storefronts s WHERE s.id=store_id)) WITH CHECK (EXISTS(SELECT 1 FROM public.fivip_storefronts s WHERE s.id=store_id));

-- Creation only in draft; no agent can self-approve, change owners or change the slug.
CREATE FUNCTION public.fivip_store_create(p_agent uuid,p_slug text,p_name text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE result uuid;
BEGIN
 IF NOT fivip_store_private.can_manage(p_agent) THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;
 IF p_agent IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.fivip_agents a JOIN public.fivip_companies c ON c.id=a.company_id WHERE a.id=p_agent AND a.status='active' AND c.slug='fivip' AND c.company_type='principal') THEN RAISE EXCEPTION 'Agente no activo'; END IF;
 INSERT INTO public.fivip_storefronts(agent_id,slug,name) VALUES(p_agent,lower(trim(p_slug)),trim(p_name)) RETURNING id INTO result;
 RETURN result;
END $$;
CREATE FUNCTION public.fivip_store_publish(p_store uuid,p_published boolean) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR public.fivip_is_super_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;
 UPDATE public.fivip_storefronts s SET published=p_published WHERE s.id=p_store AND (NOT p_published OR s.agent_id IS NULL OR EXISTS(SELECT 1 FROM public.fivip_agents a WHERE a.id=s.agent_id AND a.status='active'));
 RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.fivip_store_create(uuid,text,text),public.fivip_store_publish(uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fivip_store_create(uuid,text,text),public.fivip_store_publish(uuid,boolean) TO authenticated;

-- Only curated published catalog information is available anonymously.
CREATE FUNCTION public.fivip_store_public_catalog(p_slug text DEFAULT NULL) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 WITH stores AS MATERIALIZED (
 SELECT s.id,s.slug,s.name,s.description,s.whatsapp,s.logo_path
 FROM public.fivip_storefronts s
 WHERE s.published AND (p_slug IS NULL OR s.slug=p_slug)
 AND (s.agent_id IS NULL OR EXISTS(SELECT 1 FROM public.fivip_agents a WHERE a.id=s.agent_id AND a.status='active'))
 ORDER BY s.agent_id NULLS FIRST,s.name LIMIT 100
 )
 SELECT CASE WHEN p_slug IS NULL THEN jsonb_build_object('stores',coalesce((SELECT jsonb_agg(jsonb_build_object('slug',slug,'name',name,'description',description,'logo_path',logo_path)) FROM stores),'[]'::jsonb))
 ELSE (SELECT jsonb_build_object('store',jsonb_build_object('slug',s.slug,'name',s.name,'description',s.description,'whatsapp',s.whatsapp,'logo_path',s.logo_path),'products',coalesce((
 SELECT jsonb_agg(to_jsonb(p)) FROM (SELECT sku,name,category,variant,description,currency,price,CASE WHEN fulfillment='ON_ORDER' THEN 'ON_ORDER' WHEN stock>0 THEN 'AVAILABLE' ELSE 'SOLD_OUT' END availability,image_path FROM public.fivip_store_products WHERE store_id=s.id AND active ORDER BY (fulfillment='OWN' AND stock>0) DESC,category,name,sku LIMIT 200) p
 ),'[]'::jsonb)) FROM stores s) END
$$;
REVOKE ALL ON FUNCTION public.fivip_store_public_catalog(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fivip_store_public_catalog(text) TO anon,authenticated;

-- This bucket is for intentionally public product/brand images only, never documents.
INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
VALUES('fivip-store-images','fivip-store-images',true,1048576,ARRAY['image/jpeg','image/png','image/webp']);
CREATE POLICY fivip_store_image_upload ON storage.objects FOR INSERT TO authenticated WITH CHECK (
 bucket_id='fivip-store-images' AND name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$' AND
 EXISTS(SELECT 1 FROM public.fivip_storefronts s WHERE s.id::text=(storage.foldername(name))[1])
);
-- Unpublished central store, no invented inventory or sales.
INSERT INTO public.fivip_storefronts(agent_id,slug,name,description) VALUES(NULL,'fivip','FIVIP STORE','Tienda oficial FIVIP');
