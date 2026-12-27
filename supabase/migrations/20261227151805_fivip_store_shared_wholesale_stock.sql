-- Phase 3: catalog links point to a single central stock pool.
ALTER TABLE public.fivip_store_products
 ADD COLUMN wholesale_enabled boolean NOT NULL DEFAULT false,
 ADD COLUMN wholesale_price numeric(14,2),
 ADD COLUMN suggested_price numeric(14,2),
 ADD COLUMN source_product_id uuid REFERENCES public.fivip_store_products(id),
 ADD CONSTRAINT store_wholesale_prices CHECK(NOT wholesale_enabled OR (wholesale_price IS NOT NULL AND wholesale_price>0 AND wholesale_price>=cost AND suggested_price IS NOT NULL AND suggested_price>=wholesale_price AND fulfillment='OWN' AND source_product_id IS NULL)),
 ADD CONSTRAINT store_source_link CHECK(source_product_id IS NULL OR (source_product_id<>id AND fulfillment='ON_ORDER' AND stock=0 AND reserved=0 AND NOT wholesale_enabled AND image_path IS NULL));
CREATE UNIQUE INDEX store_one_wholesale_offer ON public.fivip_store_products(store_id,source_product_id) WHERE source_product_id IS NOT NULL;
CREATE INDEX store_source_product ON public.fivip_store_products(source_product_id) WHERE source_product_id IS NOT NULL;
-- New columns are deliberately not added to the original INSERT/UPDATE grants.
CREATE FUNCTION public.fivip_store_wholesale_config(p_product uuid,p_enabled boolean,p_price numeric,p_suggested numeric) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p public.fivip_store_products%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR public.fivip_is_super_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;
 SELECT pr.* INTO p FROM public.fivip_store_products pr JOIN public.fivip_storefronts s ON s.id=pr.store_id WHERE pr.id=p_product AND s.agent_id IS NULL AND pr.source_product_id IS NULL FOR UPDATE OF pr;
 IF NOT FOUND THEN RAISE EXCEPTION 'Producto central no disponible'; END IF;
 IF p_enabled IS NULL OR (p_enabled AND (p.fulfillment<>'OWN' OR p_price IS NULL OR p_price<=0 OR p_price<p.cost OR p_suggested IS NULL OR p_suggested<p_price OR p_suggested>=1000000000000 OR round(p_price,2)<>p_price OR round(p_suggested,2)<>p_suggested)) THEN RAISE EXCEPTION 'Precios mayoristas inválidos'; END IF;
 UPDATE public.fivip_store_products SET wholesale_enabled=p_enabled,wholesale_price=CASE WHEN p_enabled THEN p_price ELSE wholesale_price END,suggested_price=CASE WHEN p_enabled THEN p_suggested ELSE suggested_price END WHERE id=p.id;
 RETURN true;
END $$;
-- Active seller sees curated wholesale prices, but not central costs or exact inventory.
CREATE FUNCTION public.fivip_store_wholesale_catalog(p_store uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE s public.fivip_storefronts%ROWTYPE; result jsonb;
BEGIN
 SELECT * INTO s FROM public.fivip_storefronts WHERE id=p_store;
 IF NOT FOUND OR s.agent_id IS NULL OR NOT fivip_store_private.can_manage(s.agent_id) THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) INTO result FROM(
 SELECT p.id,p.sku,p.name,p.category,p.variant,p.description,p.currency,p.wholesale_price,p.suggested_price,p.image_path,p.wholesale_enabled,
 (p.stock>p.reserved AND p.wholesale_enabled) available,
 o.id offer_id,o.price offer_price,o.active offer_active,o.cost accepted_price,o.currency accepted_currency
 FROM public.fivip_store_products p JOIN public.fivip_storefronts central ON central.id=p.store_id AND central.agent_id IS NULL
 LEFT JOIN public.fivip_store_products o ON o.source_product_id=p.id AND o.store_id=s.id
 WHERE p.source_product_id IS NULL AND (p.wholesale_enabled OR o.id IS NOT NULL)
 ORDER BY p.name,p.id LIMIT 200) q;
 RETURN result;
END $$;
CREATE FUNCTION public.fivip_store_wholesale_offer(p_store uuid,p_source uuid,p_price numeric,p_active boolean) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s public.fivip_storefronts%ROWTYPE; p public.fivip_store_products%ROWTYPE; oid uuid;
BEGIN
 SELECT * INTO s FROM public.fivip_storefronts WHERE id=p_store;
 IF NOT FOUND OR s.agent_id IS NULL OR NOT fivip_store_private.can_manage(s.agent_id) OR NOT EXISTS(SELECT 1 FROM public.fivip_agents a WHERE a.id=s.agent_id AND a.status='active') THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;
 -- Lock offer before source, same ordering used by order acceptance.
 SELECT id INTO oid FROM public.fivip_store_products WHERE store_id=s.id AND source_product_id=p_source FOR UPDATE;
 IF p_active IS FALSE THEN
  IF oid IS NULL THEN RAISE EXCEPTION 'Oferta no disponible'; END IF;
  UPDATE public.fivip_store_products SET active=false WHERE id=oid; RETURN oid;
 END IF;
 SELECT pr.* INTO p FROM public.fivip_store_products pr JOIN public.fivip_storefronts central ON central.id=pr.store_id AND central.agent_id IS NULL
 WHERE pr.id=p_source AND pr.wholesale_enabled AND pr.source_product_id IS NULL AND pr.fulfillment='OWN' FOR SHARE OF pr;
 IF NOT FOUND OR p_active IS DISTINCT FROM true OR p_price IS NULL OR p_price<p.wholesale_price OR p_price>=1000000000000 OR round(p_price,2)<>p_price THEN RAISE EXCEPTION 'Revisa el precio mayorista vigente'; END IF;
 IF oid IS NULL THEN
  INSERT INTO public.fivip_store_products(store_id,sku,name,category,variant,description,currency,cost,price,stock,fulfillment,active,source_product_id)
  VALUES(s.id,'MAY-'||p.id::text,p.name,p.category,p.variant,p.description,p.currency,p.wholesale_price,p_price,0,'ON_ORDER',true,p.id)
  ON CONFLICT (store_id,source_product_id) WHERE source_product_id IS NOT NULL DO NOTHING RETURNING id INTO oid;
  IF oid IS NULL THEN RAISE EXCEPTION 'Oferta ya creada; actualiza el catálogo'; END IF;
 ELSE
  UPDATE public.fivip_store_products SET name=p.name,category=p.category,variant=p.variant,description=p.description,currency=p.currency,cost=p.wholesale_price,price=p_price,active=true WHERE id=oid;
 END IF;
 RETURN oid;
END $$;
-- Protect linked products from generic catalog editing, including direct REST writes.
CREATE FUNCTION fivip_store_private.guard_linked_offer() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p public.fivip_store_products%ROWTYPE;
BEGIN
 IF NEW.source_product_id IS NULL THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' AND NOT NEW.active AND (to_jsonb(NEW)-'active')=(to_jsonb(OLD)-'active') THEN RETURN NEW; END IF;
 SELECT pr.* INTO p FROM public.fivip_store_products pr JOIN public.fivip_storefronts central ON central.id=pr.store_id AND central.agent_id IS NULL
 WHERE pr.id=NEW.source_product_id AND pr.wholesale_enabled AND pr.source_product_id IS NULL AND pr.fulfillment='OWN';
 IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM public.fivip_storefronts s WHERE s.id=NEW.store_id AND s.agent_id IS NOT NULL)
 OR NEW.sku<>'MAY-'||p.id::text OR NEW.name<>p.name OR NEW.category<>p.category OR NEW.variant<>p.variant OR NEW.description<>p.description
 OR NEW.currency<>p.currency OR NEW.cost<>p.wholesale_price OR NEW.price<p.wholesale_price THEN RAISE EXCEPTION 'La oferta se gestiona desde el catálogo mayorista'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION fivip_store_private.guard_linked_offer() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER store_linked_offer_guard BEFORE INSERT OR UPDATE ON public.fivip_store_products FOR EACH ROW EXECUTE FUNCTION fivip_store_private.guard_linked_offer();
REVOKE ALL ON FUNCTION public.fivip_store_wholesale_config(uuid,boolean,numeric,numeric),public.fivip_store_wholesale_catalog(uuid),public.fivip_store_wholesale_offer(uuid,uuid,numeric,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fivip_store_wholesale_config(uuid,boolean,numeric,numeric),public.fivip_store_wholesale_catalog(uuid),public.fivip_store_wholesale_offer(uuid,uuid,numeric,boolean) TO authenticated;
-- Frozen wholesale fulfillment per accepted order, separate from remittances and ledgers.
CREATE TABLE public.fivip_store_wholesale_fulfillments(
 order_id uuid PRIMARY KEY REFERENCES public.fivip_store_orders(id),
 store_id uuid NOT NULL REFERENCES public.fivip_storefronts(id),
 currency text NOT NULL, wholesale_total numeric(18,2) NOT NULL CHECK(wholesale_total>0),
 status text NOT NULL DEFAULT 'RESERVED' CHECK(status IN ('RESERVED','WHOLESALE_PAID','DISPATCHED','CANCELLED')),
 payment_instructions text, payment_reference text,
 verified_by uuid, verified_at timestamptz, dispatched_by uuid, dispatched_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.fivip_store_wholesale_lines(
 order_id uuid NOT NULL REFERENCES public.fivip_store_wholesale_fulfillments(order_id),
 source_id uuid NOT NULL REFERENCES public.fivip_store_products(id),
 offer_id uuid NOT NULL REFERENCES public.fivip_store_products(id),
 name text NOT NULL, variant text NOT NULL, sku text NOT NULL, quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 99),
 wholesale_unit numeric(14,2) NOT NULL CHECK(wholesale_unit>0),
 PRIMARY KEY(order_id,source_id)
);
CREATE INDEX store_wholesale_fulfillment_store ON public.fivip_store_wholesale_fulfillments(store_id,created_at DESC);
ALTER TABLE public.fivip_store_wholesale_fulfillments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fivip_store_wholesale_lines ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.fivip_store_wholesale_fulfillments,public.fivip_store_wholesale_lines FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.fivip_store_wholesale_fulfillments,public.fivip_store_wholesale_lines TO authenticated;
CREATE POLICY wholesale_fulfillment_read ON public.fivip_store_wholesale_fulfillments FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.fivip_storefronts s WHERE s.id=store_id));
CREATE POLICY wholesale_line_read ON public.fivip_store_wholesale_lines FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.fivip_store_wholesale_fulfillments f WHERE f.order_id=fivip_store_wholesale_lines.order_id));
-- Validate the actual central product when the existing order is created.
CREATE FUNCTION fivip_store_private.check_shared_order_item() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p public.fivip_store_products%ROWTYPE; src public.fivip_store_products%ROWTYPE;
BEGIN
 SELECT * INTO STRICT p FROM public.fivip_store_products WHERE id=NEW.product_id;
 IF p.source_product_id IS NULL THEN RETURN NEW; END IF;
 SELECT pr.* INTO src FROM public.fivip_store_products pr JOIN public.fivip_storefronts s ON s.id=pr.store_id AND s.agent_id IS NULL WHERE pr.id=p.source_product_id AND pr.wholesale_enabled AND pr.fulfillment='OWN' FOR SHARE OF pr;
 IF NOT FOUND OR p.cost<>src.wholesale_price OR p.currency<>src.currency OR p.price<src.wholesale_price OR src.stock-src.reserved<NEW.quantity THEN RAISE EXCEPTION 'Cambió la disponibilidad o el precio mayorista'; END IF;
 NEW.name:=src.name; NEW.variant:=src.variant;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION fivip_store_private.check_shared_order_item() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER store_shared_item_guard BEFORE INSERT ON public.fivip_store_order_items FOR EACH ROW EXECUTE FUNCTION fivip_store_private.check_shared_order_item();
-- Augment the existing order transition atomically: shared stock reserves at acceptance,
-- stays reserved until the central business verifies wholesale payment AND physical dispatch.
CREATE FUNCTION fivip_store_private.shared_order_status() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE i record; src public.fivip_store_products%ROWTYPE; amount numeric:=0; f public.fivip_store_wholesale_fulfillments%ROWTYPE;
BEGIN
 IF OLD.status='REQUESTED' AND NEW.status='AWAITING_PAYMENT' THEN
  FOR i IN SELECT oi.*,p.source_product_id,p.cost,p.currency,p.price FROM public.fivip_store_order_items oi JOIN public.fivip_store_products p ON p.id=oi.product_id WHERE oi.order_id=NEW.id AND p.source_product_id IS NOT NULL ORDER BY p.source_product_id LOOP
   SELECT pr.* INTO src FROM public.fivip_store_products pr JOIN public.fivip_storefronts s ON s.id=pr.store_id AND s.agent_id IS NULL WHERE pr.id=i.source_product_id AND pr.wholesale_enabled AND pr.fulfillment='OWN' FOR UPDATE OF pr;
   IF NOT FOUND OR i.currency<>src.currency OR i.cost<>src.wholesale_price OR i.price<src.wholesale_price OR src.stock-src.reserved<i.quantity OR src.name<>i.name OR src.variant<>i.variant THEN RAISE EXCEPTION 'Mayorista: cambió precio, producto o stock; solicita un nuevo pedido'; END IF;
   UPDATE public.fivip_store_products SET reserved=reserved+i.quantity WHERE id=src.id;
   amount:=amount+src.wholesale_price*i.quantity;
   IF amount=src.wholesale_price*i.quantity THEN
    INSERT INTO public.fivip_store_wholesale_fulfillments(order_id,store_id,currency,wholesale_total) VALUES(NEW.id,NEW.store_id,NEW.currency,amount);
   ELSE UPDATE public.fivip_store_wholesale_fulfillments SET wholesale_total=amount WHERE order_id=NEW.id; END IF;
   INSERT INTO public.fivip_store_wholesale_lines(order_id,source_id,offer_id,name,variant,sku,quantity,wholesale_unit) VALUES(NEW.id,src.id,i.product_id,src.name,src.variant,src.sku,i.quantity,src.wholesale_price);
  END LOOP;
 ELSIF NEW.status='CANCELLED' AND OLD.status IN ('AWAITING_PAYMENT','REVIEW') THEN
  SELECT * INTO f FROM public.fivip_store_wholesale_fulfillments WHERE order_id=NEW.id FOR UPDATE;
  IF FOUND THEN
   IF f.status<>'RESERVED' THEN RAISE EXCEPTION 'Mayorista ya procesado'; END IF;
   FOR i IN SELECT * FROM public.fivip_store_wholesale_lines WHERE order_id=NEW.id ORDER BY source_id LOOP
    UPDATE public.fivip_store_products SET reserved=reserved-i.quantity WHERE id=i.source_id AND reserved>=i.quantity;
    IF NOT FOUND THEN RAISE EXCEPTION 'Reserva central inconsistente'; END IF;
   END LOOP;
   UPDATE public.fivip_store_wholesale_fulfillments SET status='CANCELLED' WHERE order_id=NEW.id;
  END IF;
 ELSIF NEW.status='DELIVERED' THEN
  IF EXISTS(SELECT 1 FROM public.fivip_store_wholesale_fulfillments WHERE order_id=NEW.id AND status<>'DISPATCHED') THEN RAISE EXCEPTION 'Espera el despacho mayorista de FIVIP'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION fivip_store_private.shared_order_status() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER store_shared_status BEFORE UPDATE OF status ON public.fivip_store_orders FOR EACH ROW EXECUTE FUNCTION fivip_store_private.shared_order_status();
CREATE FUNCTION public.fivip_store_wholesale_fulfill(p_order uuid,p_action text,p_note text DEFAULT '') RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE o public.fivip_store_orders%ROWTYPE; f public.fivip_store_wholesale_fulfillments%ROWTYPE; i record; note text:=trim(coalesce(p_note,''));
BEGIN
 IF auth.uid() IS NULL OR public.fivip_is_super_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;
 SELECT * INTO o FROM public.fivip_store_orders WHERE id=p_order FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Pedido no disponible'; END IF;
 SELECT * INTO f FROM public.fivip_store_wholesale_fulfillments WHERE order_id=o.id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'No existe pedido mayorista'; END IF;
 IF p_action='instructions' AND f.status='RESERVED' AND o.status IN ('AWAITING_PAYMENT','REVIEW','PAID') AND length(note) BETWEEN 8 AND 1000 THEN
  UPDATE public.fivip_store_wholesale_fulfillments SET payment_instructions=note WHERE order_id=o.id;
 ELSIF p_action='verify' AND f.status='RESERVED' AND o.status='PAID' AND length(note) BETWEEN 3 AND 120 AND f.payment_instructions IS NOT NULL THEN
  UPDATE public.fivip_store_wholesale_fulfillments SET status='WHOLESALE_PAID',payment_reference=note,verified_at=now(),verified_by=auth.uid() WHERE order_id=o.id;
 ELSIF p_action='dispatch' AND f.status='WHOLESALE_PAID' AND o.status='PAID' AND note='DESPACHO_FISICO' THEN
  FOR i IN SELECT * FROM public.fivip_store_wholesale_lines WHERE order_id=o.id ORDER BY source_id LOOP
   UPDATE public.fivip_store_products SET stock=stock-i.quantity,reserved=reserved-i.quantity WHERE id=i.source_id AND stock>=i.quantity AND reserved>=i.quantity;
   IF NOT FOUND THEN RAISE EXCEPTION 'Reserva central inconsistente; no se despachó'; END IF;
  END LOOP;
  UPDATE public.fivip_store_wholesale_fulfillments SET status='DISPATCHED',dispatched_at=now(),dispatched_by=auth.uid() WHERE order_id=o.id;
 ELSE RAISE EXCEPTION 'Acción no permitida para este pedido mayorista';
 END IF;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.fivip_store_wholesale_fulfill(uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fivip_store_wholesale_fulfill(uuid,text,text) TO authenticated;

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
 SELECT jsonb_agg(to_jsonb(p)) FROM (SELECT p.sku,coalesce(src.name,p.name) name,coalesce(src.category,p.category) category,coalesce(src.variant,p.variant) variant,coalesce(src.description,p.description) description,p.currency,p.price,
 CASE WHEN p.source_product_id IS NOT NULL THEN CASE WHEN src.stock>src.reserved THEN 'ON_ORDER' ELSE 'SOLD_OUT' END WHEN p.fulfillment='ON_ORDER' THEN 'ON_ORDER' WHEN p.stock>p.reserved THEN 'AVAILABLE' ELSE 'SOLD_OUT' END availability,
 CASE WHEN p.source_product_id IS NOT NULL THEN src.image_path ELSE p.image_path END image_path
 FROM public.fivip_store_products p LEFT JOIN public.fivip_store_products src ON src.id=p.source_product_id
 WHERE p.store_id=s.id AND p.active AND (p.source_product_id IS NULL OR (src.wholesale_enabled AND p.cost=src.wholesale_price AND p.currency=src.currency AND p.price>=src.wholesale_price))
 ORDER BY (p.fulfillment='OWN' AND p.stock>p.reserved) DESC,category,name,p.sku LIMIT 200) p
 ),'[]'::jsonb)) FROM stores s) END
$$;
REVOKE ALL ON FUNCTION public.fivip_store_public_catalog(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fivip_store_public_catalog(text) TO anon,authenticated;

-- Central and seller alerts use the established store notification routes.
CREATE FUNCTION fivip_store_private.wholesale_notice() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE company uuid; agent uuid; ename text; title text; audience text; body text;
BEGIN
 SELECT id INTO STRICT company FROM public.fivip_companies WHERE slug='fivip' AND company_type='principal';
 SELECT agent_id INTO agent FROM public.fivip_storefronts WHERE id=NEW.store_id;
 IF TG_OP='INSERT' THEN audience:='manager'; ename:='store_order_wholesale_reserved'; title:='Nuevo pedido mayorista reservado';
 ELSIF NEW.status='WHOLESALE_PAID' AND OLD.status<>NEW.status THEN audience:='agent'; ename:='store_order_wholesale_paid'; title:='Pago mayorista confirmado';
 ELSIF NEW.status='DISPATCHED' AND OLD.status<>NEW.status THEN audience:='agent'; ename:='store_order_wholesale_dispatched'; title:='Mercancía mayorista despachada';
 ELSIF NEW.payment_instructions IS DISTINCT FROM OLD.payment_instructions THEN audience:='agent'; ename:='store_order_wholesale_instructions'; title:='Instrucciones de pago mayorista';
 ELSE RETURN NEW;
 END IF;
 body:=NEW.wholesale_total::text||' '||NEW.currency||'. Consulta el pedido en FIVIP STORE.';
 INSERT INTO public.fivip_notifications(company_id,agent_id,audience,event_type,entity_id,title,body)
 VALUES(company,CASE WHEN audience='agent' THEN agent ELSE NULL END,audience,ename,NEW.order_id,title,body) ON CONFLICT DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION fivip_store_private.wholesale_notice() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER store_wholesale_notice AFTER INSERT OR UPDATE ON public.fivip_store_wholesale_fulfillments FOR EACH ROW EXECUTE FUNCTION fivip_store_private.wholesale_notice();
