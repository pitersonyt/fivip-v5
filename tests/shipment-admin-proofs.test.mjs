import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8')
const sql=read('supabase/migrations/20261223220345_encomiendas_admin_payment_proof_upload.sql')
test('admin and customer use a shared proof submission with role-based actor tracking',()=>{
 assert.match(sql,/public.fivip_is_super_admin\(\) IS TRUE/)
 assert.match(sql,/public.fivip_can_manage_company/)
 assert.match(sql,/v_admin OR fivip_envios_private.payment_owner/)
 assert.match(sql,/submitted_by,source/)
 assert.match(sql,/CASE WHEN v_admin THEN 'ADMIN' ELSE 'CUSTOMER' END/)
 assert.match(sql,/submitted_by=auth.uid\(\)/)
 const submission=sql.split('CREATE OR REPLACE FUNCTION fivip_envios_private.submit_payment')[1].split('CREATE OR REPLACE FUNCTION fivip_envios_private.review_payment')[0]
 assert.doesNotMatch(submission,/INSERT INTO public.fivip_shipment_cash_entries/)
})
test('proofs can be added by admin with no linked customer and approved without a customer notification',()=>{
 assert.match(sql,/ALTER COLUMN customer_id DROP NOT NULL/)
 assert.match(sql,/IF r.customer_id IS NOT NULL THEN/)
 assert.match(sql,/shipment_payment_admin_upload/)
})
test('warehouse and finance provide direct upload link, with origin visible in both views',()=>{
 assert.match(read('app/empresa/encomiendas/almacen/page.tsx'),/Adjuntar comprobante/)
 assert.match(read('app/empresa/encomiendas/page.tsx'),/Adjuntar comprobante de pago/)
 assert.match(read('app/empresa/encomiendas/pagos/page.tsx'),/ShipmentPaymentForm admin/)
 assert.match(read('app/cliente/encomiendas/pagos/page.tsx'),/Registrado por FIVIP/)
})
