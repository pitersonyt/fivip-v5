import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const page=fs.readFileSync(new URL('../app/(app)/encomiendas/listado/page.tsx',import.meta.url),'utf8')
test('confirmation is based on a visible persisted shipment, not just a query parameter',()=>{
 assert.match(page,/data\.find\(s => s\.id === creada\)/)
 assert.match(page,/\{createdShipment && \(/)
 assert.doesNotMatch(page,/\{typeof creada === 'string' &&/)
})
test('confirmation shows persisted amounts without implying payment, documents and next scanner',()=>{
 assert.match(page,/createdShipment\.importe_cobro_usd/)
 assert.match(page,/createdShipment\.importe_cobro_pen/)
 assert.match(page,/createdShipment\.premium_kg/)
 assert.match(page,/no una confirmación de pago/)
 assert.match(page,/encomiendas\/documentos\/\$\{createdShipment\.id\}/)
 assert.match(page,/href="\/empresa\/encomiendas\/almacen"/)
})
