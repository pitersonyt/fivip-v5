import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const src=fs.readFileSync(new URL('../app/empresa/encomiendas/almacen/page.tsx',import.meta.url),'utf8')
test('warehouse displays verified payment information even before a departure is assigned',()=>{
 assert.match(src,/data\?\.pending/)
 assert.match(src,/loadPendingPayments\(db,pendingIds\)/)
 assert.match(src,/fivip_shipment_cash_entries/)
 assert.match(src,/eq\('kind','payment'\)/)
 assert.match(src,/reversal_of\?-1:1/)
 assert.match(src,/entries.count!==entries.data\?\.length/)
 assert.match(src,/Cobro sin verificar/)
 assert.match(src,/Pago parcial/)
 assert.match(src,/Pendiente de pago/)
 assert.match(src,/<PaymentSummary f=\{f\}/)
})
test('payment is mandatory for dispatch but future scheduling is still allowed',()=>{
 const form=fs.readFileSync(new URL('../components/encomiendas/shipment-status-form.tsx',import.meta.url),'utf8')
 assert.match(src,/Puedes asignar una salida futura/)
 assert.match(src,/Manifiesto bloqueado/)
 assert.match(src,/f.ready===true/)
 assert.match(form,/Despacho bloqueado/)
 assert.match(form,/disabled=\{pending\|\|blocked\}/)
})
