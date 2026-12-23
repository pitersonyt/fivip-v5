import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8')
const sql=read('supabase/migrations/20261223215406_encomiendas_customer_installment_payment_proofs.sql')
test('customer proof upload is private and cannot directly write the cash ledger',()=>{
 assert.match(sql,/fivip-shipment-payments',false/)
 assert.match(sql,/ENABLE ROW LEVEL SECURITY/)
 assert.match(sql,/GRANT SELECT ON public.fivip_shipment_payment_requests TO authenticated/)
 assert.match(sql,/payment_owner\(p_shipment\)/)
 assert.match(sql,/o.owner_id=auth.uid\(\)::text/)
 const submit=sql.split('CREATE FUNCTION fivip_envios_private.submit_payment')[1].split('CREATE FUNCTION fivip_envios_private.review_payment')[0]
 assert.doesNotMatch(submit,/INSERT INTO public.fivip_shipment_cash_entries/)
})
test('only verified abonos enter the existing ledger once',()=>{
 assert.match(sql,/r.status<>'PENDING' THEN RETURN r.status/)
 assert.match(sql,/VALUES\(r.id,r.company_id,r.shipment_id,'payment'/)
 assert.match(sql,/cash_entry_id uuid UNIQUE/)
 assert.match(sql,/shipment_payment_reference_unique/)
 assert.match(sql,/shipment_payment_reviewed/)
 assert.match(sql,/Total a pagar: US\$/)
})
test('pending captures are shown separately rather than deducted from confirmed balance',()=>{
 const page=read('app/cliente/encomiendas/pagos/page.tsx')
 assert.match(page,/Abonos pendientes de revisión/)
 assert.match(page,/notCovered>0/)
 assert.match(page,/ShippingChargeSummary charge=\{charge\}/)
})
