import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const read=p=>fs.readFileSync(new URL(p,import.meta.url),'utf8')
test('customer shipment screen no longer loads or renders demo',()=>{
 const page=read('../app/cliente/encomiendas/page.tsx')
 assert.doesNotMatch(page,/ZoomDemo|fivip_zoom_demo_enabled/)
 assert.match(page,/fivip_my_shipment_details/)
 assert.match(page,/ShippingRequest/)
})
test('customer notifications exclude the demo events only',()=>{
 const page=read('../components/cliente/customer-notices.tsx')
 assert.match(page,/\.not\('event_type','in','\(zoom_demo_pickup,zoom_demo_delivered\)'\)/)
})
