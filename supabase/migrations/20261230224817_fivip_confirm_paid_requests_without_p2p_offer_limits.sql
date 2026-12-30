CREATE TABLE fivip_fx_live.confirmation_market_context (
  backend_pid integer NOT NULL,
  transaction_id bigint NOT NULL,
  request_id uuid NOT NULL REFERENCES public.fivip_customer_remittance_requests(id) ON DELETE CASCADE,
  PRIMARY KEY (backend_pid, transaction_id)
);
ALTER TABLE fivip_fx_live.confirmation_market_context ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON fivip_fx_live.confirmation_market_context FROM PUBLIC, anon, authenticated;
CREATE FUNCTION fivip_fx_live.amount_available(c text,s text,amt numeric) RETURNS boolean
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM fivip_fx_live.market m CROSS JOIN LATERAL jsonb_array_elements(m.ads) x
 WHERE m.currency=c AND m.side=s AND m.observed_at>=now()-interval '15 minutes'
 AND amt BETWEEN (x->>'min')::numeric AND (x->>'max')::numeric)
$$;
REVOKE ALL ON FUNCTION fivip_fx_live.amount_available(text,text,numeric) FROM PUBLIC, anon, authenticated;
CREATE FUNCTION fivip_fx_live.in_paid_request_confirmation(o uuid,d uuid,amt numeric,mode text,customer text,agent uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM fivip_fx_live.confirmation_market_context c
 JOIN public.fivip_customer_remittance_requests r ON r.id=c.request_id
 WHERE c.backend_pid=pg_backend_pid() AND c.transaction_id=txid_current_if_assigned()
 AND r.status IN ('PENDING_REVIEW','IN_REVIEW') AND r.remittance_id IS NULL
 AND r.origin_id=o AND r.destination_id=d AND r.amount=amt AND r.amount_mode=mode
 AND r.agent_id IS NOT DISTINCT FROM agent
 AND customer=CASE WHEN r.agent_id IS NOT NULL THEN 'agent' ELSE lower(r.plan_code) END
 AND auth.uid() IS NOT NULL AND public.fivip_can_manage_company(r.company_id) IS TRUE)
$$;
REVOKE ALL ON FUNCTION fivip_fx_live.in_paid_request_confirmation(uuid,uuid,numeric,text,text,uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.fivip_quote_remittance_agent(p_origin_id uuid, p_destination_id uuid, p_amount numeric, p_amount_mode text, p_customer_type text, p_payment_mode text, p_apply_bank_fee boolean, p_extra_fee_destination numeric, p_manual_rate numeric, p_allow_below_target boolean, p_agent_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$

DECLARE

    v_company uuid;

    v_o public.fivip_remittance_channels%ROWTYPE;
    v_d public.fivip_remittance_channels%ROWTYPE;
    v_pub public.fivip_fx_publications%ROWTYPE;

    v_orate jsonb;
    v_drate jsonb;

    v_oref numeric;
    v_dref numeric;

    v_base numeric;
    v_published_rate numeric;

    v_gross numeric;
    v_payout numeric;
    v_budget numeric;

    v_target numeric;
    v_agent_pct numeric := 0;
    v_commission numeric := 0;

    v_fee_pct numeric := 0;
    v_fee_dest numeric := 0;
    v_fee_origin numeric := 0;

    v_cost numeric;
    v_profit numeric;
    v_confirming_paid_request boolean := false;
    v_market_offer_warning boolean := false;
    v_deposit numeric;

    v_od integer := 2;
    v_dd integer := 2;

    v_os numeric;
    v_ds numeric;

    v_use_published boolean;
    v_references_confirmed boolean;
    v_target_met boolean;

BEGIN

    -- SEGURIDAD

    IF auth.uid() IS NULL
    OR 
            public.fivip_can_manage_company(
                '4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'::uuid
            )
            
        IS DISTINCT FROM true THEN

        RAISE EXCEPTION
        'Sin permisos empresariales';

    END IF;


    

                -- VALIDACIONES DE TASA PERSONALIZADA

                IF p_allow_below_target IS NULL THEN

                    RAISE EXCEPTION
                    'Confirmacion administrativa invalida';

                END IF;


                IF p_manual_rate IS NOT NULL

                AND (

                    NOT (
                        p_manual_rate BETWEEN
                        0.00000001 AND 100000000000
                    )

                    OR p_manual_rate <>
                        round(p_manual_rate, 12)

                ) THEN

                    RAISE EXCEPTION
                    'Tasa personalizada invalida';

                END IF;


                -- VALIDACIONES

                

    

        IF p_customer_type <> 'agent'

        AND p_agent_id IS NOT NULL THEN

            RAISE EXCEPTION
            'El cliente no corresponde a un agente';

        END IF;


        IF p_amount IS NULL

        
    OR NOT (
        p_amount > 0
        AND p_amount <= 10000000000
    ) THEN
        RAISE EXCEPTION 'Monto invalido';
    END IF;


    IF p_amount_mode IS NULL
    OR p_amount_mode NOT IN ('send', 'receive') THEN
        RAISE EXCEPTION 'Modo de cotizacion invalido';
    END IF;


    IF p_customer_type IS NULL
    OR p_customer_type NOT IN (
        'standard', 'premium', 'agent'
    ) THEN
        RAISE EXCEPTION 'Cliente invalido';
    END IF;


    IF p_payment_mode IS NULL
    OR p_payment_mode NOT IN ('full', 'net')
    OR (
        p_customer_type <> 'agent'
        AND p_payment_mode = 'net'
    ) THEN
        RAISE EXCEPTION 'Modalidad de pago invalida';
    END IF;


    IF p_extra_fee_destination IS NULL
    OR NOT (
        p_extra_fee_destination
        BETWEEN 0 AND 10000000000
    )
    OR p_apply_bank_fee IS NULL THEN
        RAISE EXCEPTION 'Gasto bancario invalido';
    END IF;


    -- EMPRESA Y CANALES

    SELECT id INTO v_company

    FROM public.fivip_companies

    WHERE slug = 'fivip'
    AND company_type = 'principal';


    SELECT * INTO v_o
    FROM public.fivip_remittance_channels
    WHERE id = p_origin_id
    AND company_id = v_company;


    SELECT * INTO v_d
    FROM public.fivip_remittance_channels
    WHERE id = p_destination_id
    AND company_id = v_company;


    IF v_o.id IS NULL
    OR v_d.id IS NULL
    OR v_o.id = v_d.id THEN
        RAISE EXCEPTION 'Ruta invalida';
    END IF;


    -- ULTIMA PUBLICACION

    SELECT * INTO v_pub

    FROM public.fivip_fx_publications

    WHERE company_id = v_company

    ORDER BY published_at DESC, id DESC

    LIMIT 1;


    IF v_pub.id IS NULL THEN
        RAISE EXCEPTION 'No hay tasas publicadas';
    END IF;


    SELECT e.item INTO v_orate

    FROM jsonb_array_elements(
        v_pub.rates
    ) AS e(item)

    WHERE e.item->>'country_code' = v_o.country_code
    AND e.item->>'currency_code' = v_o.currency_code
    AND e.item->>'payment_channel' = v_o.channel_code;


    SELECT e.item INTO v_drate

    FROM jsonb_array_elements(
        v_pub.rates
    ) AS e(item)

    WHERE e.item->>'country_code' = v_d.country_code
    AND e.item->>'currency_code' = v_d.currency_code
    AND e.item->>'payment_channel' = v_d.channel_code;


    -- REFERENCIAS DE COMPRA Y VENTA

    v_oref := COALESCE(

        v_o.receive_reference_per_usdt,

        CASE v_o.reference_source

            WHEN 'published_ves'
            THEN v_pub.ves_per_usdt

            WHEN 'published_route'
            THEN (v_orate->>'reference_per_usdt')::numeric

            ELSE NULL

        END

    );


    v_dref := COALESCE(

        v_d.send_reference_per_usdt,

        CASE v_d.reference_source

            WHEN 'published_ves'
            THEN v_pub.ves_per_usdt

            WHEN 'published_route'
            THEN (v_drate->>'reference_per_usdt')::numeric

            ELSE NULL

        END

    );


    -- FIVIP: referencias de ofertas P2P reales, sin prioridad manual internacional
    IF v_d.currency_code <> 'VES' OR v_o.currency_code = 'COP' THEN
        IF fivip_fx_live.is_managed(v_o.currency_code,v_o.channel_code) THEN
            v_oref:=fivip_fx_live.reference(v_o.currency_code,'BUY');
        END IF;
        IF fivip_fx_live.is_managed(v_d.currency_code,v_d.channel_code) THEN
            v_dref:=fivip_fx_live.reference(v_d.currency_code,'SELL');
        END IF;
    END IF;
    -- Costo del proveedor colombiano: recargo del 3% en toda recepción de COP, independiente del destino.
    IF v_o.currency_code = 'COP' THEN
        v_oref := v_oref * 1.03;
    END IF;
    IF v_oref IS NULL
    OR v_dref IS NULL
    OR NOT (
        v_oref BETWEEN 0.00000001 AND 100000000000
    )
    OR NOT (
        v_dref BETWEEN 0.00000001 AND 100000000000
    ) THEN
        RAISE EXCEPTION 'Falta referencia de la ruta';
    END IF;


    v_base := v_dref / v_oref;


    -- DECIMALES POR MONEDA

    IF v_o.currency_code IN ('CLP', 'COP') THEN
        v_od := 0;
    END IF;

    IF v_d.currency_code IN ('CLP', 'COP') THEN
        v_dd := 0;
    END IF;


    v_os := power(10::numeric, v_od);
    v_ds := power(10::numeric, v_dd);


    IF p_amount_mode = 'send'
    AND round(p_amount, v_od) <> p_amount THEN
        RAISE EXCEPTION 'Decimales de origen invalidos';
    END IF;


    IF p_amount_mode = 'receive'
    AND round(p_amount, v_dd) <> p_amount THEN
        RAISE EXCEPTION 'Decimales de destino invalidos';
    END IF;


    -- RENTABILIDAD OBJETIVO

    v_target := CASE p_customer_type
 WHEN 'premium' THEN CASE WHEN v_o.currency_code='VES' AND v_d.currency_code<>'VES' THEN 0.06 ELSE 0.05 END
 WHEN 'agent' THEN CASE WHEN v_o.currency_code='VES' AND v_d.currency_code<>'VES' THEN 0.09 ELSE 0.07 END
 ELSE CASE WHEN v_o.currency_code='VES' AND v_d.currency_code<>'VES' THEN 0.12 ELSE 0.10 END END;


    IF p_customer_type = 'agent' THEN

        

        IF p_agent_id IS NULL THEN

            RAISE EXCEPTION
            'Selecciona un agente';

        END IF;


        IF NOT EXISTS (

            SELECT 1

            FROM public.fivip_agents

            WHERE id = p_agent_id

            AND company_id = v_company

            AND status = 'active'

        ) THEN

            RAISE EXCEPTION
            'Agente no disponible';

        END IF;


        SELECT COALESCE(

            (

                SELECT r.commission_pct

                FROM
                    public.fivip_agent_commission_rules r

                WHERE r.company_id = v_company

                AND r.agent_id = p_agent_id

                AND r.channel_id = p_origin_id

            ),

            v_pub.agent_commission_pct

        )

        INTO v_agent_pct;


        IF v_agent_pct IS NULL

        OR NOT (

            v_agent_pct >= 0

            AND v_agent_pct <
                (1 - v_target) * 100

        ) THEN

            RAISE EXCEPTION
            'Comision incompatible con la rentabilidad';

        END IF;


        v_agent_pct := v_agent_pct / 100;

        

    END IF;


    -- GASTOS BANCARIOS

    IF p_apply_bank_fee THEN

        IF v_d.currency_code <> 'VES' THEN
            RAISE EXCEPTION
            'El gasto porcentual corresponde a VES';
        END IF;

        IF v_pub.bank_fee_pct IS NULL
        OR NOT (
            v_pub.bank_fee_pct BETWEEN 0 AND 100
        ) THEN
            RAISE EXCEPTION 'Gasto bancario invalido';
        END IF;

        v_fee_pct := v_pub.bank_fee_pct / 100;

    END IF;


    -- CONSERVAR TASAS PUBLICADAS HACIA VENEZUELA

    v_use_published :=

        v_d.currency_code = 'VES'

        AND v_orate IS NOT NULL;


    IF v_use_published THEN

        v_published_rate := CASE

            WHEN p_customer_type = 'premium'

            THEN (v_orate->>'premium_rate')::numeric

            ELSE (v_orate->>'standard_rate')::numeric

        END;

        -- COP a VES: conservar la relación comercial publicada (margen y redondeo de origen),
        -- recalculada sobre la referencia Binance de compra con costo del proveedor incluido.
        IF v_o.currency_code = 'COP' AND v_d.currency_code = 'VES' AND v_orate IS NOT NULL THEN
            v_published_rate := v_published_rate * v_base / NULLIF((v_orate->>'base_rate')::numeric,0);
        END IF;
        IF v_published_rate IS NULL
        OR NOT (
            v_published_rate BETWEEN
            0.00000001 AND 100000000000
        ) THEN
            RAISE EXCEPTION 'Tasa publicada invalida';
        END IF;

    END IF;


    -- MODO 1: CLIENTE INDICA CUANTO ENVIA

    IF p_amount_mode = 'send' THEN

        v_gross := p_amount;

        v_commission := round(
            v_gross * v_agent_pct, v_od
        );


        IF v_use_published OR p_manual_rate IS NOT NULL THEN

            v_payout := trunc(
                v_gross * COALESCE(p_manual_rate, v_published_rate),
                v_dd
            );

        ELSE

            v_budget :=

                v_gross

                - v_commission

                - v_gross * v_target;


            v_payout := trunc(

                (
                    v_budget * v_base
                    - p_extra_fee_destination
                )

                / (1 + v_fee_pct),

                v_dd

            );

        END IF;


    -- MODO 2: BENEFICIARIO INDICA CUANTO RECIBE

    ELSE

        v_payout := p_amount;


        v_fee_dest := ceil(

            (
                v_payout * v_fee_pct

                + p_extra_fee_destination
            ) * v_ds

        ) / v_ds;


        IF v_use_published OR p_manual_rate IS NOT NULL THEN

            v_gross := ceil(

                v_payout / COALESCE(p_manual_rate, v_published_rate) * v_os

            ) / v_os;

        ELSE

            v_gross := ceil(

                (
                    (v_payout + v_fee_dest)
                    / v_base
                )

                / (1 - v_target - v_agent_pct)

                * v_os

            ) / v_os;

        END IF;

    END IF;


    IF v_payout <= 0
    OR v_gross <= 0
    OR v_gross > 10000000000 THEN
        RAISE EXCEPTION 'Monto insuficiente o fuera de limite';
    END IF;


    -- CALCULO FINAL

    v_commission := round(
        v_gross * v_agent_pct, v_od
    );

    v_fee_dest := ceil(

        (
            v_payout * v_fee_pct
            + p_extra_fee_destination
        ) * v_ds

    ) / v_ds;


    v_cost := v_payout / v_base;

    v_fee_origin := v_fee_dest / v_base;

    v_profit :=

        v_gross

        - v_cost

        - v_fee_origin

        - v_commission;


    -- PROTEGER MARGEN ANTE REDONDEOS

    IF p_manual_rate IS NULL AND NOT v_use_published
    AND v_profit < v_gross * v_target THEN

        IF p_amount_mode = 'send' THEN

            v_payout := v_payout - 1 / v_ds;

        ELSE

            v_gross := v_gross + 1 / v_os;

        END IF;


        IF v_payout <= 0
        OR v_gross > 10000000000 THEN
            RAISE EXCEPTION 'Monto fuera de limite';
        END IF;


        v_commission := round(
            v_gross * v_agent_pct, v_od
        );

        v_fee_dest := ceil(

            (
                v_payout * v_fee_pct
                + p_extra_fee_destination
            ) * v_ds

        ) / v_ds;

        v_cost := v_payout / v_base;

        v_fee_origin := v_fee_dest / v_base;

        v_profit :=

            v_gross

            - v_cost

            - v_fee_origin

            - v_commission;

    END IF;


    -- DEPOSITO DEL AGENTE

    v_deposit := v_gross -

        CASE

            WHEN p_payment_mode = 'net'

            THEN v_commission

            ELSE 0

        END;


    v_target_met :=
        v_profit >= v_gross * v_target;


    -- REFERENCIAS CONFIRMADAS

    

        v_references_confirmed :=

            COALESCE(

                v_oref BETWEEN
                    0.00000001 AND 100000000000,

                false

            )

            AND COALESCE(

                v_dref BETWEEN
                    0.00000001 AND 100000000000,

                false

            );

        


    -- El abono bancario ya recibido no depende de los límites de un anuncio P2P.
    v_confirming_paid_request := fivip_fx_live.in_paid_request_confirmation(p_origin_id,p_destination_id,p_amount,p_amount_mode,p_customer_type,p_agent_id);
    -- Las nuevas cotizaciones conservan los límites de oferta.
    IF v_d.currency_code <> 'VES' OR v_o.currency_code = 'COP' THEN
        IF fivip_fx_live.is_managed(v_o.currency_code,v_o.channel_code) THEN
            IF v_confirming_paid_request THEN
                v_market_offer_warning := v_market_offer_warning OR NOT fivip_fx_live.amount_available(v_o.currency_code,'BUY',(v_cost+v_fee_origin) / CASE WHEN v_o.currency_code = 'COP' THEN 1.03 ELSE 1 END);
            ELSE
                PERFORM fivip_fx_live.check_amount(v_o.currency_code,'BUY',(v_cost+v_fee_origin) / CASE WHEN v_o.currency_code = 'COP' THEN 1.03 ELSE 1 END);
            END IF;
        END IF;
        IF fivip_fx_live.is_managed(v_d.currency_code,v_d.channel_code) THEN
            IF v_confirming_paid_request THEN
                v_market_offer_warning := v_market_offer_warning OR NOT fivip_fx_live.amount_available(v_d.currency_code,'SELL',v_payout+v_fee_dest);
            ELSE
                PERFORM fivip_fx_live.check_amount(v_d.currency_code,'SELL',v_payout+v_fee_dest);
            END IF;
        END IF;
        
    END IF;
    RETURN jsonb_build_object(

        'publication_id', v_pub.id,

        'published_at', v_pub.published_at,

        'origin', v_o.display_name,

        'destination', v_d.display_name,

        'origin_currency', v_o.currency_code,

        'destination_currency', v_d.currency_code,

        'customer_type', p_customer_type,

        'amount_mode', p_amount_mode,

        'gross_amount', v_gross,

        'destination_amount', v_payout,

        'origin_reference_usdt', v_oref,

        'destination_reference_usdt', v_dref,

        'base_rate', round(v_base, 12),

        'commercial_rate',
            round(v_payout / v_gross, 12),

        'published_rate', v_published_rate,

        

                'uses_published_rate',
                    v_use_published
                    AND p_manual_rate IS NULL,

                'manual_rate', p_manual_rate,

                'manual_rate_applied',
                    p_manual_rate IS NOT NULL,

                'requires_manual_approval',

                    p_manual_rate IS NOT NULL

                    AND NOT v_target_met

                    AND v_profit > 0

                    AND NOT p_allow_below_target,

                'manual_below_target_approved',

                    p_manual_rate IS NOT NULL

                    AND NOT v_target_met

                    AND v_profit > 0

                    AND p_allow_below_target,

                

        

        'agent_id', p_agent_id,

        'agent_commission_pct', v_agent_pct * 100,

        

        'agent_commission', v_commission,

        'payment_mode', p_payment_mode,

        'expected_deposit', v_deposit,

        'commission_to_wallet',

            CASE

                WHEN p_payment_mode = 'full'
                THEN v_commission

                ELSE 0

            END,

        'estimated_cost', round(v_cost, v_od),

        'bank_fee_destination', v_fee_dest,

        'bank_fee_origin',
            round(v_fee_origin, v_od),

        'net_profit', round(v_profit, v_od),

        'net_profit_usdt',
            round(v_profit / v_oref, 4),

        'net_profit_pct',
            round(v_profit / v_gross * 100, 4),

        'target_profit_pct', v_target * 100,

        'target_met', v_target_met,

        'profitable', v_profit > 0,

        'references_confirmed',
            v_references_confirmed,

        'can_operate',

            v_o.receive_enabled

            AND v_d.send_enabled

            AND v_references_confirmed

            AND v_profit > 0

            AND (
                CASE

                    WHEN p_manual_rate IS NOT NULL

                    THEN (
                        v_target_met
                        OR p_allow_below_target
                    )

                    ELSE (
                        v_use_published
                        OR v_target_met
                    )

                END
            )

    ) || CASE WHEN v_o.currency_code = 'COP' THEN jsonb_build_object('provider_markup_pct',3,'market_origin_reference_usdt',v_oref/1.03) ELSE '{}'::jsonb END || CASE WHEN v_market_offer_warning THEN jsonb_build_object('market_offer_warning',true) ELSE '{}'::jsonb END;

END;

$function$;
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
 INSERT INTO fivip_fx_live.confirmation_market_context(backend_pid,transaction_id,request_id)
 VALUES(pg_backend_pid(),txid_current(),r.id);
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
 DELETE FROM fivip_fx_live.confirmation_market_context WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current() AND request_id=r.id;
 UPDATE public.fivip_customer_remittance_requests SET remittance_id=v_id,status='PROCESSING',reviewed_at=now(),reviewed_by=auth.uid(),review_note=CASE WHEN q->>'market_offer_warning'='true' THEN 'Ingreso confirmado. Binance P2P: sin oferta vigente para el monto de conversión; verificar disponibilidad antes de convertir.' ELSE NULL END WHERE id=r.id;
 RETURN v_id;
END;
$function$;
