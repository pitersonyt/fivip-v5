-- Encomiendas FIVIP: no release without full verified payment in the immutable cash ledger.
CREATE OR REPLACE FUNCTION fivip_envios_private.dispatch_paid(p_id uuid,p_company uuid,p_quote numeric)
RETURNS boolean LANGUAGE sql SET search_path='' AS $fn$
 SELECT coalesce(p_quote>0 AND p_quote<>'NaN'::numeric AND
  (SELECT coalesce(sum(CASE WHEN m.reversal_of IS NULL THEN m.amount_usd ELSE -m.amount_usd END),0)
   FROM public.fivip_shipment_cash_entries m WHERE m.company_id=p_company AND m.shipment_id=p_id AND m.kind='payment')>=p_quote,false)
$fn$;
REVOKE ALL ON FUNCTION fivip_envios_private.dispatch_paid(uuid,uuid,numeric) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION fivip_envios_private.require_paid_shipment_dispatch()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
BEGIN
 IF NEW.source_system='V6' AND NEW.company_id='4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'
 AND NEW.estado NOT IN ('Pre-registrada','Recibida','En preparación','Devuelta') THEN
  IF TG_OP='INSERT' OR NEW.estado IS DISTINCT FROM OLD.estado THEN
   IF NOT fivip_envios_private.dispatch_paid(NEW.id,NEW.company_id,NEW.importe_cobro_usd) THEN
    RAISE EXCEPTION 'FIVIP_PAGO_PENDIENTE: registra el pago completo antes de despachar.' USING errcode='23514';
   END IF;
  END IF;
 END IF;
 RETURN NEW;
END $fn$;
REVOKE ALL ON FUNCTION fivip_envios_private.require_paid_shipment_dispatch() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER zz_require_paid_shipment_dispatch BEFORE INSERT OR UPDATE OF estado ON public.encomiendas
 FOR EACH ROW EXECUTE FUNCTION fivip_envios_private.require_paid_shipment_dispatch();

CREATE OR REPLACE FUNCTION fivip_envios_private.require_paid_guide_dispatch()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE s public.encomiendas%ROWTYPE;
BEGIN
 IF NEW.estado='Asignada' THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' AND NEW.estado IS NOT DISTINCT FROM OLD.estado AND NEW.encomienda_id IS NOT DISTINCT FROM OLD.encomienda_id THEN RETURN NEW; END IF;
 -- Payment ledger inserts lock this same shipment row, serializing payment/reversal with dispatch.
 SELECT * INTO s FROM public.encomiendas WHERE id=NEW.encomienda_id FOR UPDATE;
 IF s.source_system='V6' AND s.company_id='4b3e0add-49d9-4657-9952-2ba6c3ee3c7a' AND NOT fivip_envios_private.dispatch_paid(s.id,s.company_id,s.importe_cobro_usd) THEN
  RAISE EXCEPTION 'FIVIP_PAGO_PENDIENTE: registra el pago completo antes de despachar.' USING errcode='23514';
 END IF;
 RETURN NEW;
END $fn$;
REVOKE ALL ON FUNCTION fivip_envios_private.require_paid_guide_dispatch() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER zz_require_paid_guide_dispatch BEFORE INSERT OR UPDATE OF estado,encomienda_id ON public.encomienda_guias
 FOR EACH ROW EXECUTE FUNCTION fivip_envios_private.require_paid_guide_dispatch();

-- Read-only check for the admin screen and release manifest; RLS remains in force.
CREATE OR REPLACE FUNCTION public.fivip_dispatch_payment_status(p_ids uuid[])
RETURNS TABLE(id uuid,quoted numeric,paid numeric,ready boolean)
LANGUAGE plpgsql STABLE SET search_path='' AS $fn$
BEGIN
 IF auth.uid() IS NULL OR public.fivip_is_super_admin() IS DISTINCT FROM true OR public.fivip_can_manage_company('4b3e0add-49d9-4657-9952-2ba6c3ee3c7a') IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'No autorizado' USING errcode='42501';
 END IF;
 IF coalesce(cardinality(p_ids),0)>250 THEN RAISE EXCEPTION 'Demasiados registros'; END IF;
 RETURN QUERY SELECT e.id,e.importe_cobro_usd,coalesce(c.paid,0),
   coalesce(e.importe_cobro_usd>0 AND e.importe_cobro_usd<>'NaN'::numeric AND coalesce(c.paid,0)>=e.importe_cobro_usd,false)
 FROM public.encomiendas e
 LEFT JOIN LATERAL (SELECT sum(CASE WHEN m.reversal_of IS NULL THEN m.amount_usd ELSE -m.amount_usd END) AS paid
 FROM public.fivip_shipment_cash_entries m WHERE m.shipment_id=e.id AND m.company_id=e.company_id AND m.kind='payment') c ON true
 WHERE e.company_id='4b3e0add-49d9-4657-9952-2ba6c3ee3c7a' AND e.id=ANY(p_ids);
END $fn$;
REVOKE ALL ON FUNCTION public.fivip_dispatch_payment_status(uuid[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fivip_dispatch_payment_status(uuid[]) TO authenticated;
