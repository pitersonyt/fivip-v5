-- Keep central cost, reseller settlement and customer retail price in their actual currencies.
ALTER TABLE public.fivip_store_products ADD COLUMN wholesale_currency text;
ALTER TABLE public.fivip_store_products DISABLE TRIGGER store_linked_offer_guard;
UPDATE public.fivip_store_products SET wholesale_currency=currency WHERE wholesale_enabled OR wholesale_price IS NOT NULL OR source_product_id IS NOT NULL;
ALTER TABLE public.fivip_store_products ENABLE TRIGGER store_linked_offer_guard;
ALTER TABLE public.fivip_store_products ADD CONSTRAINT store_wholesale_currency_valid CHECK(wholesale_currency IS NULL OR wholesale_currency IN ('PEN','USD','USDT','COP','VES','ARS','CLP','EUR','MXN','CRC','BRL','BOB','UYU','PYG'));
ALTER TABLE public.fivip_store_products DROP CONSTRAINT store_wholesale_prices;
ALTER TABLE public.fivip_store_products ADD CONSTRAINT store_wholesale_prices CHECK(NOT wholesale_enabled OR (wholesale_currency IS NOT NULL AND wholesale_price IS NOT NULL AND wholesale_price>0 AND (wholesale_currency<>currency OR wholesale_price>=cost) AND suggested_price IS NOT NULL AND suggested_price>=wholesale_price AND fulfillment='OWN' AND source_product_id IS NULL));
ALTER TABLE public.fivip_store_products ADD CONSTRAINT store_offer_currency_present CHECK(source_product_id IS NULL OR wholesale_currency IS NOT NULL);
ALTER TABLE public.fivip_store_order_costs ADD COLUMN mixed_currency boolean NOT NULL DEFAULT false, ADD COLUMN cost_breakdown jsonb;
UPDATE public.fivip_store_order_costs c SET cost_breakdown=jsonb_build_object(o.currency,c.estimated_cost) FROM public.fivip_store_orders o WHERE o.id=c.order_id;
CREATE FUNCTION public.fivip_store_wholesale_config_v2(p_product uuid,p_enabled boolean,p_price numeric,p_suggested numeric,p_currency text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p public.fivip_store_products%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR public.fivip_is_super_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;
 SELECT pr.* INTO p FROM public.fivip_store_products pr JOIN public.fivip_storefronts s ON s.id=pr.store_id WHERE pr.id=p_product AND s.agent_id IS NULL AND pr.source_product_id IS NULL FOR UPDATE OF pr;
 IF NOT FOUND THEN RAISE EXCEPTION 'Producto central no disponible'; END IF;
 IF p_enabled IS NULL OR (p_enabled AND (p.fulfillment<>'OWN' OR p_price IS NULL OR p_price<=0 OR (p_currency=p.currency AND p_price<p.cost) OR p_currency IS NULL OR p_currency NOT IN ('PEN','USD','USDT','COP','VES','ARS','CLP','EUR','MXN','CRC','BRL','BOB','UYU','PYG') OR p_suggested IS NULL OR p_suggested<p_price OR p_suggested>=1000000000000 OR round(p_price,2)<>p_price OR round(p_suggested,2)<>p_suggested)) THEN RAISE EXCEPTION 'Precios mayoristas inválidos'; END IF;
 UPDATE public.fivip_store_products SET wholesale_enabled=p_enabled,wholesale_currency=CASE WHEN p_enabled THEN p_currency ELSE wholesale_currency END,wholesale_price=CASE WHEN p_enabled THEN p_price ELSE wholesale_price END,suggested_price=CASE WHEN p_enabled THEN p_suggested ELSE suggested_price END WHERE id=p.id;
 RETURN true;
END $$;

-- Backward-compatible old clients may only configure a same-currency product.
CREATE OR REPLACE FUNCTION public.fivip_store_wholesale_config(p_product uuid,p_enabled boolean,p_price numeric,p_suggested numeric) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c text; wc text;
BEGIN
 IF auth.uid() IS NULL OR public.fivip_is_super_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;
 SELECT currency,wholesale_currency INTO c,wc FROM public.fivip_store_products WHERE id=p_product;
 IF p_enabled AND wc IS NOT NULL AND wc<>c THEN RAISE EXCEPTION 'Actualiza FIVIP para gestionar monedas separadas'; END IF;
 RETURN public.fivip_store_wholesale_config_v2(p_product,p_enabled,p_price,p_suggested,c);
END $$;
CREATE OR REPLACE FUNCTION public.fivip_store_wholesale_catalog(p_store uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE s public.fivip_storefronts%ROWTYPE; result jsonb;
BEGIN
 SELECT * INTO s FROM public.fivip_storefronts WHERE id=p_store;
 IF NOT FOUND OR s.agent_id IS NULL OR NOT fivip_store_private.can_manage(s.agent_id) THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) INTO result FROM(
 SELECT p.id,p.sku,p.name,p.category,p.variant,p.description,p.currency,p.wholesale_currency,p.wholesale_price,p.suggested_price,p.image_path,p.wholesale_enabled,
 (p.stock>p.reserved AND p.wholesale_enabled) available,
 o.id offer_id,o.price offer_price,o.active offer_active,o.cost accepted_price,o.wholesale_currency accepted_currency,o.currency offer_currency
 FROM public.fivip_store_products p JOIN public.fivip_storefronts central ON central.id=p.store_id AND central.agent_id IS NULL
 LEFT JOIN public.fivip_store_products o ON o.source_product_id=p.id AND o.store_id=s.id
 WHERE p.source_product_id IS NULL AND (p.wholesale_enabled OR o.id IS NOT NULL)
 ORDER BY p.name,p.id LIMIT 200) q;
 RETURN result;
END $$;
CREATE FUNCTION public.fivip_store_wholesale_offer_v2(p_store uuid,p_source uuid,p_price numeric,p_active boolean,p_retail_currency text,p_expected_cost numeric,p_expected_currency text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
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
 IF NOT FOUND OR p_active IS DISTINCT FROM true OR p_price IS NULL OR p_price<=0 OR p_retail_currency IS NULL OR p_retail_currency NOT IN ('PEN','USD','USDT','COP','VES','ARS','CLP','EUR','MXN','CRC','BRL','BOB','UYU','PYG') OR p_expected_cost IS DISTINCT FROM p.wholesale_price OR p_expected_currency IS DISTINCT FROM p.wholesale_currency OR (p_retail_currency=p.wholesale_currency AND p_price<p.wholesale_price) OR p_price>=1000000000000 OR round(p_price,2)<>p_price THEN RAISE EXCEPTION 'Revisa el precio mayorista vigente'; END IF;
 IF oid IS NULL THEN
  INSERT INTO public.fivip_store_products(store_id,sku,name,category,variant,description,currency,cost,price,stock,fulfillment,active,source_product_id,wholesale_currency)
  VALUES(s.id,'MAY-'||p.id::text,p.name,p.category,p.variant,p.description,p_retail_currency,p.wholesale_price,p_price,0,'ON_ORDER',true,p.id,p.wholesale_currency)
  ON CONFLICT (store_id,source_product_id) WHERE source_product_id IS NOT NULL DO NOTHING RETURNING id INTO oid;
  IF oid IS NULL THEN RAISE EXCEPTION 'Oferta ya creada; actualiza el catálogo'; END IF;
 ELSE
  UPDATE public.fivip_store_products SET name=p.name,category=p.category,variant=p.variant,description=p.description,currency=p_retail_currency,wholesale_currency=p.wholesale_currency,cost=p.wholesale_price,price=p_price,active=true WHERE id=oid;
 END IF;
 RETURN oid;
END $$;

-- Old callers cannot accidentally relabel quoted dollars as another currency.
CREATE OR REPLACE FUNCTION public.fivip_store_wholesale_offer(p_store uuid,p_source uuid,p_price numeric,p_active boolean) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p public.fivip_store_products%ROWTYPE; s public.fivip_storefronts%ROWTYPE;
BEGIN
 SELECT * INTO s FROM public.fivip_storefronts WHERE id=p_store;
 IF NOT FOUND OR s.agent_id IS NULL OR NOT fivip_store_private.can_manage(s.agent_id) THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;
 SELECT * INTO p FROM public.fivip_store_products WHERE id=p_source;
 IF p_active AND p.wholesale_currency IS DISTINCT FROM p.currency THEN RAISE EXCEPTION 'Actualiza FIVIP para gestionar monedas separadas'; END IF;
 RETURN public.fivip_store_wholesale_offer_v2(p_store,p_source,p_price,p_active,p.currency,p.wholesale_price,p.wholesale_currency);
END $$;
REVOKE ALL ON FUNCTION public.fivip_store_wholesale_config_v2(uuid,boolean,numeric,numeric,text),public.fivip_store_wholesale_offer_v2(uuid,uuid,numeric,boolean,text,numeric,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fivip_store_wholesale_config_v2(uuid,boolean,numeric,numeric,text),public.fivip_store_wholesale_offer_v2(uuid,uuid,numeric,boolean,text,numeric,text) TO authenticated;
CREATE OR REPLACE FUNCTION fivip_store_private.guard_linked_offer() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p public.fivip_store_products%ROWTYPE;
BEGIN
 IF NEW.source_product_id IS NULL THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' AND NOT NEW.active AND (to_jsonb(NEW)-'active')=(to_jsonb(OLD)-'active') THEN RETURN NEW; END IF;
 SELECT pr.* INTO p FROM public.fivip_store_products pr JOIN public.fivip_storefronts central ON central.id=pr.store_id AND central.agent_id IS NULL
 WHERE pr.id=NEW.source_product_id AND pr.wholesale_enabled AND pr.source_product_id IS NULL AND pr.fulfillment='OWN';
 IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM public.fivip_storefronts s WHERE s.id=NEW.store_id AND s.agent_id IS NOT NULL)
 OR NEW.sku<>'MAY-'||p.id::text OR NEW.name<>p.name OR NEW.category<>p.category OR NEW.variant<>p.variant OR NEW.description<>p.description
 OR NEW.wholesale_currency IS DISTINCT FROM p.wholesale_currency OR NEW.cost<>p.wholesale_price OR (NEW.currency=p.wholesale_currency AND NEW.price<p.wholesale_price) THEN RAISE EXCEPTION 'La oferta se gestiona desde el catálogo mayorista'; END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION fivip_store_private.check_shared_order_item() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p public.fivip_store_products%ROWTYPE; src public.fivip_store_products%ROWTYPE;
BEGIN
 SELECT * INTO STRICT p FROM public.fivip_store_products WHERE id=NEW.product_id;
 IF p.source_product_id IS NULL THEN RETURN NEW; END IF;
 SELECT pr.* INTO src FROM public.fivip_store_products pr JOIN public.fivip_storefronts s ON s.id=pr.store_id AND s.agent_id IS NULL WHERE pr.id=p.source_product_id AND pr.wholesale_enabled AND pr.fulfillment='OWN' FOR SHARE OF pr;
 IF NOT FOUND OR p.cost<>src.wholesale_price OR p.wholesale_currency IS DISTINCT FROM src.wholesale_currency OR (p.currency=src.wholesale_currency AND p.price<src.wholesale_price) OR src.stock-src.reserved<NEW.quantity THEN RAISE EXCEPTION 'Cambió la disponibilidad o el precio mayorista'; END IF;
 IF EXISTS(SELECT 1 FROM public.fivip_store_order_items oi JOIN public.fivip_store_products pr ON pr.id=oi.product_id WHERE oi.order_id=NEW.order_id AND pr.source_product_id IS NOT NULL AND pr.wholesale_currency IS DISTINCT FROM p.wholesale_currency) THEN RAISE EXCEPTION 'Usa una moneda mayorista por pedido'; END IF;
 NEW.name:=src.name; NEW.variant:=src.variant;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION fivip_store_private.shared_order_status() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE i record; src public.fivip_store_products%ROWTYPE; amount numeric:=0; settlement_currency text; f public.fivip_store_wholesale_fulfillments%ROWTYPE;
BEGIN
 IF OLD.status='REQUESTED' AND NEW.status='AWAITING_PAYMENT' THEN
  FOR i IN SELECT oi.*,p.source_product_id,p.cost,p.currency,p.price,p.wholesale_currency FROM public.fivip_store_order_items oi JOIN public.fivip_store_products p ON p.id=oi.product_id WHERE oi.order_id=NEW.id AND p.source_product_id IS NOT NULL ORDER BY p.source_product_id LOOP
   SELECT pr.* INTO src FROM public.fivip_store_products pr JOIN public.fivip_storefronts s ON s.id=pr.store_id AND s.agent_id IS NULL WHERE pr.id=i.source_product_id AND pr.wholesale_enabled AND pr.fulfillment='OWN' FOR UPDATE OF pr;
   IF NOT FOUND OR i.wholesale_currency IS DISTINCT FROM src.wholesale_currency OR i.cost<>src.wholesale_price OR (i.currency=src.wholesale_currency AND i.price<src.wholesale_price) OR src.stock-src.reserved<i.quantity OR src.name<>i.name OR src.variant<>i.variant THEN RAISE EXCEPTION 'Mayorista: cambió precio, producto o stock; solicita un nuevo pedido'; END IF;
   IF settlement_currency IS NOT NULL AND settlement_currency<>src.wholesale_currency THEN RAISE EXCEPTION 'Usa una moneda mayorista por pedido'; END IF;
   settlement_currency:=src.wholesale_currency;
   UPDATE public.fivip_store_products SET reserved=reserved+i.quantity WHERE id=src.id;
   amount:=amount+src.wholesale_price*i.quantity;
   IF amount=src.wholesale_price*i.quantity THEN
    INSERT INTO public.fivip_store_wholesale_fulfillments(order_id,store_id,currency,wholesale_total) VALUES(NEW.id,NEW.store_id,settlement_currency,amount);
   ELSE UPDATE public.fivip_store_wholesale_fulfillments SET wholesale_total=amount WHERE order_id=NEW.id; END IF;
   INSERT INTO public.fivip_store_wholesale_lines(order_id,source_id,offer_id,name,variant,sku,quantity,wholesale_unit) VALUES(NEW.id,src.id,i.product_id,src.name,src.variant,src.sku,i.quantity,src.wholesale_price);
  END LOOP;
  -- The earlier transition initially sums nominal costs. Replace it inside the same transaction
  -- with only same-currency costs and a complete per-currency breakdown.
  UPDATE public.fivip_store_order_costs c SET
   estimated_cost=coalesce((SELECT sum(q.total) FROM (SELECT CASE WHEN p.source_product_id IS NULL THEN p.currency ELSE p.wholesale_currency END AS ccy,p.cost*oi.quantity total FROM public.fivip_store_order_items oi JOIN public.fivip_store_products p ON p.id=oi.product_id WHERE oi.order_id=NEW.id) q WHERE q.ccy=NEW.currency),0),
   mixed_currency=EXISTS(SELECT 1 FROM public.fivip_store_order_items oi JOIN public.fivip_store_products p ON p.id=oi.product_id WHERE oi.order_id=NEW.id AND (CASE WHEN p.source_product_id IS NULL THEN p.currency ELSE p.wholesale_currency END)<>NEW.currency),
   cost_breakdown=(SELECT jsonb_object_agg(q.ccy,q.total) FROM (SELECT CASE WHEN p.source_product_id IS NULL THEN p.currency ELSE p.wholesale_currency END AS ccy,sum(p.cost*oi.quantity) total FROM public.fivip_store_order_items oi JOIN public.fivip_store_products p ON p.id=oi.product_id WHERE oi.order_id=NEW.id GROUP BY 1) q)
  WHERE c.order_id=NEW.id;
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
 WHERE p.store_id=s.id AND p.active AND (p.source_product_id IS NULL OR (src.wholesale_enabled AND p.cost=src.wholesale_price AND p.wholesale_currency=src.wholesale_currency AND (p.currency<>src.wholesale_currency OR p.price>=src.wholesale_price)))
 ORDER BY (p.fulfillment='OWN' AND p.stock>p.reserved) DESC,category,name,p.sku LIMIT 200) p
 ),'[]'::jsonb)) FROM stores s) END
$$;
REVOKE ALL ON FUNCTION public.fivip_store_public_catalog(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fivip_store_public_catalog(text) TO anon,authenticated;

