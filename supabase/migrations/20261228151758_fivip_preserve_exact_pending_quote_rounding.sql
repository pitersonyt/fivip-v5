CREATE OR REPLACE FUNCTION public.fivip_process_customer_request(p_id uuid, p_receive_account uuid, p_send_account uuid, p_method text, p_reference text, p_paid numeric, p_confirm boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 r public.fivip_customer_remittance_requests%ROWTYPE;
 q jsonb; v_id uuid; v_rate numeric; v_customer text; v_method text; v_details text; v_market_payout numeric; v_allow_shortfall boolean:=false; v_min_profit numeric; v_max_shortfall numeric;
BEGIN
 IF auth.uid() IS NULL OR p_confirm IS DISTINCT FROM true THEN RAISE EXCEPTION 'Confirma el deposito real'; END IF;
 SELECT * INTO r FROM public.fivip_customer_remittance_requests WHERE id=p_id FOR UPDATE;
 IF NOT FOUND OR public.fivip_can_manage_company(r.company_id) IS DISTINCT FROM true THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;
 IF r.company_id <> '4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'::uuid THEN RAISE EXCEPTION 'Empresa no disponible'; END IF;
 IF r.remittance_id IS NOT NULL THEN RETURN r.remittance_id; END IF;
 IF r.status NOT IN ('PENDING_REVIEW','IN_REVIEW') THEN RAISE EXCEPTION 'Solicitud no disponible'; END IF;
 IF p_paid IS DISTINCT FROM r.gross_amount OR p_paid<=0 OR (NULLIF(trim(p_reference),'') IS NOT NULL AND char_length(trim(p_reference)) NOT BETWEEN 3 AND 150) OR p_method IS NULL OR char_length(trim(p_method)) NOT BETWEEN 2 AND 100 THEN RAISE EXCEPTION 'Verifica el monto, referencia y metodo'; END IF;
 IF r.agent_id IS NOT NULL AND (r.payment_proof_path IS NULL OR r.payment_account_id IS DISTINCT FROM p_receive_account OR NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='fivip-customer-payments' AND name=r.payment_proof_path)) THEN RAISE EXCEPTION 'Comprobante obligatorio y cuenta receptora correcta'; END IF;
 v_customer:=CASE WHEN r.agent_id IS NOT NULL THEN 'agent' ELSE lower(r.plan_code) END; v_method:=CASE WHEN r.agent_id IS NOT NULL THEN r.destination_method ELSE trim(p_method) END;
 v_details:=r.beneficiary_name||E'\n'||r.beneficiary_details;
 q:=public.fivip_quote_remittance_v5(r.origin_id,r.destination_id,r.amount,r.amount_mode,v_customer,'full',false,0,NULL,false,r.agent_id);
 v_market_payout:=(q->>'destination_amount')::numeric;
 IF (q->>'gross_amount')::numeric IS DISTINCT FROM r.gross_amount OR (q->>'destination_amount')::numeric IS DISTINCT FROM r.destination_amount THEN
  v_rate:=r.commercial_rate;
  -- Reconstruct the exact promised amount when the persisted rate is the rounded payout/gross ratio.
  -- The next 12-decimal tick avoids truncating a fractional COP (or cent) below that amount.
  -- All existing exact-amount, margin, proof, account and agent commission checks remain in force.
  IF r.gross_amount > 0 AND r.destination_amount > 0 AND v_rate = round(r.destination_amount/r.gross_amount,12) THEN
   v_rate:=ceil(r.destination_amount*1000000000000/r.gross_amount)/1000000000000;
  END IF;
  q:=public.fivip_quote_remittance_v5(r.origin_id,r.destination_id,r.amount,r.amount_mode,v_customer,'full',false,0,v_rate,false,r.agent_id);
 END IF;
 -- Standing owner policy: preserve a previously quoted payout within one percentage point of target.
 -- This does not change new quotations, waive proof/account controls, or allow a negative profit.
 IF v_rate IS NOT NULL AND q->>'can_operate'='false' AND q->>'target_met'='false' AND q->>'profitable'='true' AND (q->>'gross_amount')::numeric=r.gross_amount AND (q->>'destination_amount')::numeric=r.destination_amount AND (q->>'expected_deposit')::numeric=p_paid THEN
  v_max_shortfall:=r.gross_amount*0.01;
  v_min_profit:=r.gross_amount*GREATEST((q->>'target_profit_pct')::numeric-1,0)/100;
  IF (q->>'net_profit_pct')::numeric >= (q->>'target_profit_pct')::numeric-1 THEN
   q:=public.fivip_quote_remittance_v5(r.origin_id,r.destination_id,r.amount,r.amount_mode,v_customer,'full',false,0,v_rate,true,r.agent_id);
   v_allow_shortfall:=q->>'can_operate'='true' AND q->>'profitable'='true' AND (q->>'net_profit_pct')::numeric >= (q->>'target_profit_pct')::numeric-1;
  END IF;
 END IF;
 IF (q->>'gross_amount')::numeric=r.gross_amount AND (q->>'destination_amount')::numeric=r.destination_amount AND (q->>'expected_deposit')::numeric=p_paid AND q->>'profitable'='true' AND q->>'target_met'='false' AND q->>'can_operate' IS DISTINCT FROM 'true' AND NOT v_allow_shortfall THEN
  RAISE EXCEPTION 'La tasa cambió por encima de la tolerancia de 1 punto porcentual. Monto prometido: % %. Margen actual: % porciento, objetivo: % porciento. Cotización actual: % %. No se registró el pago.', r.destination_amount,r.destination_currency,q->>'net_profit_pct',q->>'target_profit_pct',v_market_payout,r.destination_currency;
 END IF;
 IF (q->>'gross_amount')::numeric IS DISTINCT FROM r.gross_amount OR (q->>'destination_amount')::numeric IS DISTINCT FROM r.destination_amount OR (q->>'expected_deposit')::numeric IS DISTINCT FROM p_paid OR q->>'can_operate' IS DISTINCT FROM 'true' OR q->>'profitable' IS DISTINCT FROM 'true' OR q->>'quote_token' IS NULL THEN
  RAISE EXCEPTION 'La cotizacion administrativa no coincide o no es rentable. No se registro ningun pago';
 END IF;
 IF r.agent_id IS NOT NULL AND (q->>'agent_commission')::numeric IS DISTINCT FROM r.agent_commission_snapshot THEN RAISE EXCEPTION 'La comisión cambió; revisar antes de procesar'; END IF;
 v_id:=public.fivip_register_paid_remittance(r.id,q->>'quote_token',r.origin_id,r.destination_id,r.amount,r.amount_mode,v_customer,'full',r.agent_id,CASE WHEN r.agent_id IS NULL THEN r.customer_id ELSE NULL END,p_receive_account,p_send_account,v_method,v_details,false,0,v_rate,v_allow_shortfall,NULLIF(trim(p_reference),''),p_paid);
 IF NOT EXISTS(SELECT 1 FROM public.fivip_remittances m WHERE m.id=v_id AND m.company_id=r.company_id AND m.request_id=r.id AND ((r.agent_id IS NULL AND m.customer_user_id=r.customer_id AND m.agent_id IS NULL) OR (r.agent_id IS NOT NULL AND m.agent_id=r.agent_id AND m.customer_user_id IS NULL)) AND m.origin_channel_id=r.origin_id AND m.destination_channel_id=r.destination_id AND m.gross_amount=r.gross_amount AND m.destination_amount=r.destination_amount AND m.status='payment_verified') THEN RAISE EXCEPTION 'Registro central inconsistente'; END IF;
 IF v_allow_shortfall THEN
  INSERT INTO fivip_fx_live.request_margin_authorizations(request_id,company_id,origin_currency,destination_currency,gross_amount,payout,min_profit,max_shortfall,approval_note,used_at,used_by,remittance_id)
  VALUES(r.id,r.company_id,r.origin_currency,r.destination_currency,r.gross_amount,r.destination_amount,v_min_profit,v_max_shortfall,'Política del titular: tolerancia de 1 punto porcentual aplicada al importe previamente cotizado. Depósito confirmado por administrador.',now(),auth.uid(),v_id)
  ON CONFLICT(request_id) DO UPDATE SET min_profit=excluded.min_profit,max_shortfall=excluded.max_shortfall,approval_note=fivip_fx_live.request_margin_authorizations.approval_note||' Aplicada la política de tolerancia de 1 punto porcentual.',used_at=excluded.used_at,used_by=excluded.used_by,remittance_id=excluded.remittance_id
  WHERE fivip_fx_live.request_margin_authorizations.used_at IS NULL;
 END IF;
 UPDATE public.fivip_customer_remittance_requests SET remittance_id=v_id,status='PROCESSING',reviewed_at=now(),reviewed_by=auth.uid(),review_note=NULL WHERE id=r.id;
 RETURN v_id;
END;
$function$
