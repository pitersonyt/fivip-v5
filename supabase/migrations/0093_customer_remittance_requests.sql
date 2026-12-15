BEGIN;

CREATE TABLE IF NOT EXISTS public.fivip_customer_remittance_requests (
 id uuid PRIMARY KEY,
 company_id uuid NOT NULL REFERENCES public.fivip_companies(id),
 customer_id uuid NOT NULL REFERENCES auth.users(id),
 origin_id uuid NOT NULL REFERENCES public.fivip_remittance_channels(id),
 destination_id uuid NOT NULL REFERENCES public.fivip_remittance_channels(id),
 amount numeric NOT NULL CHECK(amount>0),
 amount_mode text NOT NULL CHECK(amount_mode IN ('send','receive')),
 plan_code text NOT NULL CHECK(plan_code IN ('STANDARD','PREMIUM')),
 origin_currency text NOT NULL,
 destination_currency text NOT NULL,
 gross_amount numeric NOT NULL CHECK(gross_amount>0),
 destination_amount numeric NOT NULL CHECK(destination_amount>0),
 commercial_rate numeric NOT NULL CHECK(commercial_rate>0),
 published_at timestamptz NOT NULL,
 beneficiary_name text NOT NULL,
 destination_method text NOT NULL,
 beneficiary_details text NOT NULL,
 customer_name text NOT NULL,
 contact text NOT NULL,
 status text NOT NULL DEFAULT 'PENDING_REVIEW'
   CHECK(status IN ('PENDING_REVIEW','IN_REVIEW','REJECTED')),
 review_note text,
 reviewed_by uuid REFERENCES auth.users(id),
 reviewed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.fivip_customer_remittance_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.fivip_customer_remittance_requests FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.fivip_customer_remittance_requests TO authenticated;
DROP POLICY IF EXISTS customer_request_read ON public.fivip_customer_remittance_requests;
CREATE POLICY customer_request_read ON public.fivip_customer_remittance_requests
 FOR SELECT TO authenticated
 USING (customer_id=auth.uid() OR public.fivip_can_manage_company(company_id) IS TRUE);
CREATE INDEX IF NOT EXISTS fivip_customer_requests_company_idx
 ON public.fivip_customer_remittance_requests(company_id,status,created_at DESC);
CREATE INDEX IF NOT EXISTS fivip_customer_requests_owner_idx
 ON public.fivip_customer_remittance_requests(customer_id,created_at DESC);

CREATE OR REPLACE FUNCTION public.fivip_submit_customer_remittance_request(
 p_id uuid,p_origin uuid,p_destination uuid,p_amount numeric,p_mode text,
 p_gross numeric,p_payout numeric,p_plan text,p_published_at timestamptz,
 p_beneficiary_name text,p_method text,p_details text,p_contact text
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $fn$
DECLARE
 q jsonb;
 v_company uuid;
 v_name text;
 v_existing public.fivip_customer_remittance_requests%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL
 OR public.fivip_is_super_admin() IS DISTINCT FROM false
 OR EXISTS(SELECT 1 FROM public.fivip_my_agent_access())
 OR EXISTS(SELECT 1 FROM public.fivip_my_company_access())
 OR NOT EXISTS(SELECT 1 FROM auth.users WHERE id=auth.uid() AND email_confirmed_at IS NOT NULL)
 THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;
 SELECT full_name INTO v_name FROM public.customer_profiles WHERE id=auth.uid();
 IF v_name IS NULL THEN RAISE EXCEPTION 'Perfil incompleto'; END IF;
 IF p_id IS NULL OR p_beneficiary_name IS NULL OR char_length(trim(p_beneficiary_name)) NOT BETWEEN 3 AND 150
 OR p_method IS NULL OR char_length(trim(p_method)) NOT BETWEEN 2 AND 100
 OR p_details IS NULL OR char_length(trim(p_details)) NOT BETWEEN 5 AND 1500
 OR p_contact IS NULL OR trim(p_contact) !~ '^\+[1-9][0-9]{6,14}$'
 THEN RAISE EXCEPTION 'Revisa los datos del beneficiario y contacto'; END IF;
 -- Serialize retries of the same request and cap outstanding requests per customer.
 PERFORM pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
 SELECT * INTO v_existing FROM public.fivip_customer_remittance_requests WHERE id=p_id;
 IF FOUND THEN
  IF v_existing.customer_id=auth.uid() AND v_existing.origin_id=p_origin
   AND v_existing.destination_id=p_destination AND v_existing.amount=p_amount
   AND v_existing.amount_mode=p_mode AND v_existing.gross_amount=p_gross
   AND v_existing.destination_amount=p_payout AND v_existing.plan_code=p_plan
   AND v_existing.published_at=p_published_at
   AND v_existing.beneficiary_name=trim(p_beneficiary_name)
   AND v_existing.destination_method=trim(p_method)
   AND v_existing.beneficiary_details=trim(p_details)
   AND v_existing.contact=trim(p_contact)
  THEN RETURN p_id; END IF;
  RAISE EXCEPTION 'Solicitud duplicada con datos diferentes';
 END IF;
 IF (SELECT count(*) FROM public.fivip_customer_remittance_requests
     WHERE customer_id=auth.uid() AND created_at>now()-interval '1 hour')>=10
 THEN RAISE EXCEPTION 'Limite temporal de solicitudes alcanzado'; END IF;
 q:=public.fivip_customer_remittance(p_origin,p_destination,p_amount,p_mode);
 IF (q->>'gross_amount')::numeric IS DISTINCT FROM p_gross
 OR (q->>'destination_amount')::numeric IS DISTINCT FROM p_payout
 OR q->>'plan_code' IS DISTINCT FROM p_plan
 OR (q->>'published_at')::timestamptz IS DISTINCT FROM p_published_at
 THEN RAISE EXCEPTION 'La cotizacion cambio. Vuelve a calcular'; END IF;
 SELECT id INTO STRICT v_company FROM public.fivip_companies WHERE slug='fivip' AND company_type='principal';
 INSERT INTO public.fivip_customer_remittance_requests(
 id,company_id,customer_id,origin_id,destination_id,amount,amount_mode,
 plan_code,origin_currency,destination_currency,gross_amount,destination_amount,
 commercial_rate,published_at,beneficiary_name,destination_method,beneficiary_details,customer_name,contact)
 VALUES(p_id,v_company,auth.uid(),p_origin,p_destination,p_amount,p_mode,
 q->>'plan_code',q->>'origin_currency',q->>'destination_currency',
 (q->>'gross_amount')::numeric,(q->>'destination_amount')::numeric,
 (q->>'commercial_rate')::numeric,(q->>'published_at')::timestamptz,
 trim(p_beneficiary_name),trim(p_method),trim(p_details),v_name,trim(p_contact));
 RETURN p_id;
END;
$fn$;

CREATE OR REPLACE FUNCTION public.fivip_review_customer_remittance_request(
 p_id uuid,p_status text,p_note text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $fn$
DECLARE v_row public.fivip_customer_remittance_requests%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR public.fivip_can_manage_company('4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'::uuid) IS DISTINCT FROM true
 THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;
 IF p_status IS NULL OR p_status NOT IN ('IN_REVIEW','REJECTED')
 OR char_length(COALESCE(p_note,''))>500
 OR (p_status='REJECTED' AND char_length(trim(COALESCE(p_note,'')))<3)
 THEN RAISE EXCEPTION 'Estado o motivo invalido'; END IF;
 SELECT * INTO v_row FROM public.fivip_customer_remittance_requests
 WHERE id=p_id AND company_id='4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'::uuid FOR UPDATE;
 IF NOT FOUND OR v_row.status NOT IN ('PENDING_REVIEW','IN_REVIEW')
 THEN RAISE EXCEPTION 'Solicitud no disponible'; END IF;
 UPDATE public.fivip_customer_remittance_requests SET status=p_status,review_note=NULLIF(trim(p_note),''),
 reviewed_by=auth.uid(),reviewed_at=now() WHERE id=p_id;
 RETURN p_id;
END;
$fn$;
REVOKE ALL ON FUNCTION public.fivip_submit_customer_remittance_request(uuid,uuid,uuid,numeric,text,numeric,numeric,text,timestamptz,text,text,text,text),
 public.fivip_review_customer_remittance_request(uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fivip_submit_customer_remittance_request(uuid,uuid,uuid,numeric,text,numeric,numeric,text,timestamptz,text,text,text,text),
 public.fivip_review_customer_remittance_request(uuid,text,text) TO authenticated;
DO $audit$
BEGIN
 IF has_table_privilege('anon','public.fivip_customer_remittance_requests','SELECT')
 OR has_table_privilege('authenticated','public.fivip_customer_remittance_requests','INSERT')
 OR has_table_privilege('authenticated','public.fivip_customer_remittance_requests','UPDATE')
 OR has_table_privilege('authenticated','public.fivip_customer_remittance_requests','DELETE')
 OR has_function_privilege('anon','public.fivip_submit_customer_remittance_request(uuid,uuid,uuid,numeric,text,numeric,numeric,text,timestamptz,text,text,text,text)','EXECUTE')
 OR has_function_privilege('anon','public.fivip_review_customer_remittance_request(uuid,text,text)','EXECUTE')
 THEN RAISE EXCEPTION 'Permisos invalidos'; END IF;
END;
$audit$;
COMMIT;
SELECT 'PASO 9.3A - SOLICITUDES DE CLIENTES HABILITADAS' AS estado;
