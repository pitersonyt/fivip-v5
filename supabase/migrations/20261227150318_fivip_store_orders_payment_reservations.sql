-- Orders are separate from remittances and bank ledgers. No automatic money movement.
ALTER TABLE public.fivip_store_products ADD COLUMN reserved integer NOT NULL DEFAULT 0 CHECK(reserved>=0 AND reserved<=stock);
CREATE TABLE public.fivip_store_orders(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 request_key uuid NOT NULL,
 customer_id uuid NOT NULL REFERENCES public.customer_profiles(id),
 store_id uuid NOT NULL REFERENCES public.fivip_storefronts(id),
 store_name text NOT NULL, store_slug text NOT NULL,
 customer_name text NOT NULL, customer_phone text NOT NULL DEFAULT '',
 currency text NOT NULL, total numeric(18,2) NOT NULL CHECK(total>0),
 status text NOT NULL DEFAULT 'REQUESTED' CHECK(status IN ('REQUESTED','AWAITING_PAYMENT','REVIEW','PAID','DELIVERED','CANCELLED')),
 customer_note text NOT NULL DEFAULT '', payment_instructions text, proof_path text,
 review_note text, paid_at timestamptz, paid_by uuid, delivered_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(customer_id,request_key)
);
CREATE TABLE public.fivip_store_order_items(
 order_id uuid NOT NULL REFERENCES public.fivip_store_orders(id),
 product_id uuid NOT NULL REFERENCES public.fivip_store_products(id),
 sku text NOT NULL, name text NOT NULL, variant text NOT NULL,
 quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 99),
 unit_price numeric(14,2) NOT NULL CHECK(unit_price>0),
 fulfillment text NOT NULL CHECK(fulfillment IN ('OWN','ON_ORDER')),
 PRIMARY KEY(order_id,product_id)
);
CREATE TABLE public.fivip_store_order_costs(
 order_id uuid PRIMARY KEY REFERENCES public.fivip_store_orders(id),
 estimated_cost numeric(18,2) NOT NULL CHECK(estimated_cost>=0)
);
CREATE INDEX fivip_store_orders_customer ON public.fivip_store_orders(customer_id,created_at DESC);
CREATE INDEX fivip_store_orders_store ON public.fivip_store_orders(store_id,created_at DESC);
ALTER TABLE public.fivip_store_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fivip_store_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fivip_store_order_costs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.fivip_store_orders,public.fivip_store_order_items,public.fivip_store_order_costs FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.fivip_store_orders,public.fivip_store_order_items,public.fivip_store_order_costs TO authenticated;
CREATE POLICY store_order_read ON public.fivip_store_orders FOR SELECT TO authenticated USING(customer_id=(SELECT auth.uid()) OR EXISTS(SELECT 1 FROM public.fivip_storefronts s WHERE s.id=store_id));
CREATE POLICY store_order_items_read ON public.fivip_store_order_items FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.fivip_store_orders o WHERE o.id=order_id));
CREATE POLICY store_order_cost_read ON public.fivip_store_order_costs FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.fivip_store_orders o JOIN public.fivip_storefronts s ON s.id=o.store_id WHERE o.id=order_id));
-- Create against server-side catalog, reject stale displayed amount, no collection yet.
CREATE FUNCTION public.fivip_store_order_create(p_slug text,p_key uuid,p_items jsonb,p_note text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid:=auth.uid(); s public.fivip_storefronts%ROWTYPE; c public.customer_profiles%ROWTYPE; p public.fivip_store_products%ROWTYPE; x jsonb; qty integer; curr text; amount numeric:=0; oid uuid; existing uuid; 
BEGIN
 IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM auth.users WHERE id=uid AND email_confirmed_at IS NOT NULL) THEN RAISE EXCEPTION 'Inicia sesión con una cuenta confirmada'; END IF;
 SELECT * INTO c FROM public.customer_profiles WHERE id=uid; IF NOT FOUND THEN RAISE EXCEPTION 'Completa tu perfil'; END IF;
 IF p_key IS NULL OR jsonb_typeof(p_items) IS DISTINCT FROM 'array' OR jsonb_array_length(p_items) NOT BETWEEN 1 AND 30 OR length(coalesce(p_note,''))>500 THEN RAISE EXCEPTION 'Pedido inválido'; END IF;
 -- Serialize submissions per buyer, including duplicate clicks.
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text,17));
 SELECT id INTO existing FROM public.fivip_store_orders WHERE customer_id=uid AND request_key=p_key; IF FOUND THEN RETURN existing; END IF;
 IF (SELECT count(*) FROM public.fivip_store_orders WHERE customer_id=uid AND status IN ('REQUESTED','AWAITING_PAYMENT','REVIEW'))>=10 THEN RAISE EXCEPTION 'Tienes demasiados pedidos pendientes'; END IF;
 SELECT * INTO s FROM public.fivip_storefronts WHERE slug=p_slug AND published AND (agent_id IS NULL OR EXISTS(SELECT 1 FROM public.fivip_agents a WHERE a.id=agent_id AND a.status='active'));
 IF NOT FOUND THEN RAISE EXCEPTION 'Tienda no disponible'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_items) i GROUP BY i->>'sku' HAVING count(*)>1) THEN RAISE EXCEPTION 'Producto repetido'; END IF;
 oid:=gen_random_uuid();
 FOR x IN SELECT value FROM jsonb_array_elements(p_items) ORDER BY value->>'sku' LOOP
  IF coalesce(x->>'quantity','') !~ '^[1-9][0-9]?$' OR coalesce(x->>'price','') !~ '^[0-9]{1,12}(\.[0-9]{1,2})?$' THEN RAISE EXCEPTION 'Cantidad o precio inválido'; END IF;
  qty:=(x->>'quantity')::integer;
  SELECT * INTO p FROM public.fivip_store_products WHERE store_id=s.id AND sku=x->>'sku' AND active FOR SHARE;
  IF NOT FOUND OR p.price<>(x->>'price')::numeric OR p.currency IS DISTINCT FROM x->>'currency' OR (p.fulfillment='OWN' AND p.stock-p.reserved<qty) THEN RAISE EXCEPTION 'Cambió el precio o disponibilidad; actualiza el catálogo'; END IF;
  IF curr IS NOT NULL AND curr<>p.currency THEN RAISE EXCEPTION 'Usa una sola moneda por pedido'; END IF;
  curr:=p.currency; amount:=amount+p.price*qty;
 END LOOP;
 INSERT INTO public.fivip_store_orders(id,request_key,customer_id,store_id,store_name,store_slug,customer_name,customer_phone,currency,total,customer_note)
 VALUES(oid,p_key,uid,s.id,s.name,s.slug,c.full_name,coalesce(c.whatsapp,''),curr,amount,coalesce(p_note,''));
 FOR x IN SELECT value FROM jsonb_array_elements(p_items) LOOP
  SELECT * INTO STRICT p FROM public.fivip_store_products WHERE store_id=s.id AND sku=x->>'sku';
  INSERT INTO public.fivip_store_order_items VALUES(oid,p.id,p.sku,p.name,p.variant,(x->>'quantity')::integer,p.price,p.fulfillment);
 END LOOP;
 RETURN oid;
END $$;
-- Manager verifies availability, reserves stock, supplies payment instructions; buyer attaches proof.
CREATE FUNCTION public.fivip_store_order_transition(p_id uuid,p_action text,p_text text DEFAULT '') RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid:=auth.uid(); o public.fivip_store_orders%ROWTYPE; s public.fivip_storefronts%ROWTYPE; i record; p public.fivip_store_products%ROWTYPE; mgr boolean; buyer boolean; cost_total numeric:=0; note text:=trim(coalesce(p_text,''));
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;
 SELECT * INTO o FROM public.fivip_store_orders WHERE id=p_id FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Pedido no disponible'; END IF;
 SELECT * INTO s FROM public.fivip_storefronts WHERE id=o.store_id;
 mgr:=fivip_store_private.can_manage(s.agent_id); buyer:=uid=o.customer_id;
 IF NOT (mgr OR buyer) THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;
 IF p_action='accept' AND mgr AND o.status='REQUESTED' AND length(note) BETWEEN 8 AND 1000 THEN
  FOR i IN SELECT * FROM public.fivip_store_order_items WHERE order_id=o.id ORDER BY product_id LOOP
   SELECT * INTO STRICT p FROM public.fivip_store_products WHERE id=i.product_id FOR UPDATE;
   IF p.store_id<>o.store_id OR NOT p.active OR p.fulfillment<>i.fulfillment OR p.currency<>o.currency OR p.price<>i.unit_price OR (p.fulfillment='OWN' AND p.stock-p.reserved<i.quantity) THEN RAISE EXCEPTION 'Precio o inventario cambió; solicita un nuevo pedido'; END IF;
   IF p.fulfillment='OWN' THEN UPDATE public.fivip_store_products SET reserved=reserved+i.quantity WHERE id=p.id; END IF;
   cost_total:=cost_total+p.cost*i.quantity;
  END LOOP;
  INSERT INTO public.fivip_store_order_costs VALUES(o.id,cost_total);
  UPDATE public.fivip_store_orders SET status='AWAITING_PAYMENT',payment_instructions=note,updated_at=now() WHERE id=o.id;
 ELSIF p_action='proof' AND buyer AND o.status='AWAITING_PAYMENT' AND note ~ ('^'||o.id::text||'/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$') THEN
  IF NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='fivip-store-proofs' AND name=note AND owner_id=uid::text) THEN RAISE EXCEPTION 'Comprobante no encontrado'; END IF;
  UPDATE public.fivip_store_orders SET status='REVIEW',proof_path=note,review_note=NULL,updated_at=now() WHERE id=o.id;
 ELSIF p_action='paid' AND mgr AND o.status='REVIEW' AND o.proof_path IS NOT NULL AND note='VERIFICADO' THEN
  FOR i IN SELECT * FROM public.fivip_store_order_items WHERE order_id=o.id AND fulfillment='OWN' ORDER BY product_id LOOP
   UPDATE public.fivip_store_products SET stock=stock-i.quantity,reserved=reserved-i.quantity WHERE id=i.product_id AND store_id=o.store_id AND stock>=i.quantity AND reserved>=i.quantity;
   IF NOT FOUND THEN RAISE EXCEPTION 'Reserva inconsistente; no se registró el pago'; END IF;
  END LOOP;
  UPDATE public.fivip_store_orders SET status='PAID',paid_by=uid,paid_at=now(),updated_at=now() WHERE id=o.id;
 ELSIF p_action='retry' AND mgr AND o.status='REVIEW' AND length(note) BETWEEN 5 AND 500 THEN
  UPDATE public.fivip_store_orders SET status='AWAITING_PAYMENT',review_note=note,updated_at=now() WHERE id=o.id;
 ELSIF p_action='deliver' AND mgr AND o.status='PAID' THEN
  UPDATE public.fivip_store_orders SET status='DELIVERED',delivered_at=now(),updated_at=now() WHERE id=o.id;
 ELSIF p_action='cancel' AND note='SIN_ABONO' AND (((mgr OR buyer) AND o.status IN ('REQUESTED','AWAITING_PAYMENT') AND o.proof_path IS NULL) OR (mgr AND o.status IN ('AWAITING_PAYMENT','REVIEW'))) THEN
  IF o.status IN ('AWAITING_PAYMENT','REVIEW') THEN
   FOR i IN SELECT * FROM public.fivip_store_order_items WHERE order_id=o.id AND fulfillment='OWN' ORDER BY product_id LOOP
    UPDATE public.fivip_store_products SET reserved=reserved-i.quantity WHERE id=i.product_id AND store_id=o.store_id AND reserved>=i.quantity;
    IF NOT FOUND THEN RAISE EXCEPTION 'Reserva inconsistente'; END IF;
   END LOOP;
  END IF;
  UPDATE public.fivip_store_orders SET status='CANCELLED',updated_at=now() WHERE id=o.id;
 ELSE RAISE EXCEPTION 'Acción no permitida para este pedido';
 END IF;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.fivip_store_order_create(text,uuid,jsonb,text),public.fivip_store_order_transition(uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fivip_store_order_create(text,uuid,jsonb,text),public.fivip_store_order_transition(uuid,text,text) TO authenticated;
-- Proofs never use the public catalog image bucket.
INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
VALUES('fivip-store-proofs','fivip-store-proofs',false,2097152,ARRAY['image/jpeg','image/png','image/webp','application/pdf']);
CREATE POLICY store_proof_upload ON storage.objects FOR INSERT TO authenticated WITH CHECK(
 bucket_id='fivip-store-proofs' AND name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$' AND EXISTS(SELECT 1 FROM public.fivip_store_orders o WHERE o.id::text=(storage.foldername(name))[1] AND o.customer_id=(SELECT auth.uid()) AND o.status='AWAITING_PAYMENT'));
CREATE POLICY store_proof_read ON storage.objects FOR SELECT TO authenticated USING(
 bucket_id='fivip-store-proofs' AND EXISTS(SELECT 1 FROM public.fivip_store_orders o WHERE o.id::text=(storage.foldername(name))[1]));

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
 SELECT jsonb_agg(to_jsonb(p)) FROM (SELECT sku,name,category,variant,description,currency,price,CASE WHEN fulfillment='ON_ORDER' THEN 'ON_ORDER' WHEN stock>reserved THEN 'AVAILABLE' ELSE 'SOLD_OUT' END availability,image_path FROM public.fivip_store_products WHERE store_id=s.id AND active ORDER BY (fulfillment='OWN' AND stock>reserved) DESC,category,name,sku LIMIT 200) p
 ),'[]'::jsonb)) FROM stores s) END
$$;
REVOKE ALL ON FUNCTION public.fivip_store_public_catalog(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fivip_store_public_catalog(text) TO anon,authenticated;

-- In-app notices: no financial account data or private buyer details on lock screens.
CREATE FUNCTION fivip_store_private.order_notice() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE company uuid; agent uuid; event text; title text; body text; audience text;
BEGIN
 SELECT id INTO STRICT company FROM public.fivip_companies WHERE slug='fivip' AND company_type='principal';
 SELECT agent_id INTO agent FROM public.fivip_storefronts WHERE id=NEW.store_id;
 IF TG_OP='INSERT' OR NEW.status='REVIEW' THEN
  audience:=CASE WHEN agent IS NULL THEN 'manager' ELSE 'agent' END;
  event:=CASE WHEN TG_OP='INSERT' THEN 'store_order_new' ELSE 'store_order_proof' END;
  title:=CASE WHEN TG_OP='INSERT' THEN 'Nuevo pedido FIVIP STORE' ELSE 'Comprobante de tienda recibido' END;
  body:=NEW.store_name||' · '||NEW.total::text||' '||NEW.currency||'. Revisa el pedido en la app.';
  INSERT INTO public.fivip_notifications(company_id,agent_id,audience,event_type,entity_id,title,body)
  VALUES(company,agent,audience,event,NEW.id,title,body) ON CONFLICT DO NOTHING;
 ELSE
  IF OLD.status=NEW.status THEN RETURN NEW; END IF;
  event:='store_order_'||lower(NEW.status);
  title:=CASE NEW.status WHEN 'AWAITING_PAYMENT' THEN 'Tu pedido: revisa el pago' WHEN 'PAID' THEN 'Pago de pedido confirmado' WHEN 'DELIVERED' THEN 'Pedido entregado' WHEN 'CANCELLED' THEN 'Pedido anulado' ELSE NULL END;
  IF title IS NOT NULL THEN
   INSERT INTO public.fivip_notifications(company_id,customer_id,audience,event_type,entity_id,title,body)
   VALUES(company,NEW.customer_id,'customer',event,NEW.id,title,'Abre Mis pedidos para consultar.') ON CONFLICT DO NOTHING;
  END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION fivip_store_private.order_notice() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER store_order_notice AFTER INSERT OR UPDATE OF status ON public.fivip_store_orders FOR EACH ROW EXECUTE FUNCTION fivip_store_private.order_notice();
-- Extend existing push dispatcher without replacing unrelated event logic.
DO $$
DECLARE src text; old_src text;
BEGIN
 SELECT pg_get_functiondef('public.fivip_dispatch_push_device(uuid,uuid,text)'::regprocedure) INTO src;
 old_src:=src;
 src:=replace(src,'  FOR v_device IN', '  IF left(n.event_type,12)=''store_order_'' THEN
   v_url:=CASE n.audience WHEN ''agent'' THEN ''/agente/tienda/pedidos'' WHEN ''manager'' THEN ''/empresa/tienda/pedidos'' ELSE ''/cliente/tienda'' END;
   v_title:=n.title; v_body:=coalesce(n.body,''Consulta tu pedido en FIVIP STORE.'');
  END IF;
  FOR v_device IN');
 IF src=old_src THEN RAISE EXCEPTION 'Dispatcher structure changed'; END IF;
 old_src:=src;
 src:=replace(src,'or left(n.event_type,17)=''shipment_payment_'' then','or left(n.event_type,17)=''shipment_payment_'' or left(n.event_type,12)=''store_order_'' then');
 IF src=old_src THEN RAISE EXCEPTION 'Dispatcher URL structure changed'; END IF;
 EXECUTE src;
END $$;
