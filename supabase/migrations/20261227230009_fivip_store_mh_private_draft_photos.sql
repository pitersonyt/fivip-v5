ALTER TABLE public.fivip_store_mh_catalog
 ADD COLUMN photo_path text,
 ADD COLUMN photo_confirmed_at timestamptz,
 ADD CONSTRAINT mh_photo_pair CHECK (
  (photo_path IS NULL AND photo_confirmed_at IS NULL) OR
  (photo_path IS NOT NULL AND photo_confirmed_at IS NOT NULL
   AND photo_path ~ '^(regular|slim|boxy)/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.]jpg$'
   AND split_part(photo_path,'/',1)=category)
 );
INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 VALUES('fivip-store-mh-drafts','fivip-store-mh-drafts',false,460800,ARRAY['image/jpeg']);
CREATE POLICY mh_draft_photo_admin_read ON storage.objects FOR SELECT TO authenticated
 USING (bucket_id='fivip-store-mh-drafts' AND (SELECT public.fivip_is_super_admin()) IS TRUE);
CREATE POLICY mh_draft_photo_admin_insert ON storage.objects FOR INSERT TO authenticated
 WITH CHECK (bucket_id='fivip-store-mh-drafts' AND name ~ '^(regular|slim|boxy)/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.]jpg$' AND (SELECT public.fivip_is_super_admin()) IS TRUE);
CREATE POLICY mh_draft_photo_admin_cleanup ON storage.objects FOR DELETE TO authenticated
 USING (bucket_id='fivip-store-mh-drafts' AND (SELECT public.fivip_is_super_admin()) IS TRUE AND NOT EXISTS (SELECT 1 FROM public.fivip_store_mh_catalog m WHERE m.photo_path=name));
