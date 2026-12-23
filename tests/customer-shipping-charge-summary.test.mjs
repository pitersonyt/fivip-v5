import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const read=p=>fs.readFileSync(new URL(p,import.meta.url),'utf8')
test('shipping customer receives only their own quote and net recorded payment amounts',()=>{
 const s=read('../supabase/migrations/20261223151814_customer_shipping_charge_summary.sql')
 assert.match(s,/au\.email_confirmed_at is not null and au\.deleted_at is null/)
 assert.match(s,/e\.premium_cliente=u or \(e\.premium_cliente is null and lower\(btrim\(e\.remitente_email\)\)=lower\(au\.email\)/)
 assert.match(s,/m\.company_id=e\.company_id and m\.shipment_id=e\.id and m\.kind='payment'/)
 assert.match(s,/m\.reversal_of is null then 1 else -1 end/)
 assert.match(s,/e\.estado='Devuelta' or e\.importe_cobro_usd is null then null/)
 assert.doesNotMatch(s,/provider|profit|agent_commission/)
})
test('customer sees individual freight and FOB, totals and paid status without new payment actions',()=>{
 const page=read('../app/cliente/encomiendas/page.tsx')
 const ui=read('../components/cliente/shipping-charge-summary.tsx')
 const receipt=read('../components/cliente/download-shipment-receipt.tsx')
 assert.match(page,/<ShippingChargeSummary charge=\{charges.get\(row.shipment_id\)\}/)
 assert.match(ui,/Pago completo/)
 assert.match(ui,/Pago parcial/)
 assert.match(ui,/Saldo por confirmar/)
 assert.match(ui,/Pagos registrados/)
 assert.match(ui,/Encomienda devuelta/)
 assert.match(receipt,/r\.cargo_fob_usd!=null/)
 assert.match(receipt,/Este documento no acredita el pago/)
})
