CREATE TABLE public.fivip_store_mh_catalog (
 category text NOT NULL CHECK (category IN ('regular','slim','boxy')),
 source_code text NOT NULL CHECK (source_code ~ '^[A-Za-z0-9][A-Za-z0-9#._/-]{0,79}$'),
 available_sizes text[] NOT NULL CHECK (available_sizes <@ ARRAY['S','M','L','XL']::text[] AND array_position(available_sizes,NULL) IS NULL AND cardinality(available_sizes)<=4),
 checked_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (category,source_code)
);
ALTER TABLE public.fivip_store_mh_catalog ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.fivip_store_mh_catalog FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.fivip_store_mh_catalog TO authenticated;
CREATE POLICY mh_admin_select ON public.fivip_store_mh_catalog FOR SELECT TO authenticated USING ((SELECT public.fivip_is_super_admin()) IS TRUE);
CREATE POLICY mh_admin_insert ON public.fivip_store_mh_catalog FOR INSERT TO authenticated WITH CHECK ((SELECT public.fivip_is_super_admin()) IS TRUE);
CREATE POLICY mh_admin_update ON public.fivip_store_mh_catalog FOR UPDATE TO authenticated USING ((SELECT public.fivip_is_super_admin()) IS TRUE) WITH CHECK ((SELECT public.fivip_is_super_admin()) IS TRUE);
COMMENT ON TABLE public.fivip_store_mh_catalog IS 'Private observations from the supplier public catalog; not physical inventory, confirmed stock quantities, or published products.';
