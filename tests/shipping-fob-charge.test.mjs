import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const read=p=>fs.readFileSync(new URL(p,import.meta.url),'utf8')
test('database calculates per package at insertion without historical updates',()=>{
 const s=read('../supabase/migrations/20261223143801_encomiendas_cargo_fob_por_paquete.sql')
 assert.match(s,/round\(greatest\(5,p_total\*0\.01\),2\)/)
 assert.match(s,/cargo:=cargo\+round\(greatest\(5,v\*0\.01\),2\)/)
 assert.match(s,/suma<>p_total/)
 assert.match(s,/before insert on public.encomiendas/)
 assert.match(s,/new\.importe_cobro_usd:=new\.flete_usd\+new\.cargo_fob_usd/)
 assert.match(s,/new\.importe_cobro_pen:=round\(new\.importe_cobro_usd\*new\.tipo_cambio_pen_cobro,2\)/)
 assert.doesNotMatch(s,/update public\.encomiendas\s+set/i)
})
test('warehouse requires reconciled declared value and presents distinct freight and FOB',()=>{
 const a=read('../app/(app)/encomiendas/actions.ts'), f=read('../components/encomiendas/content-lines.tsx'), l=read('../app/(app)/encomiendas/listado/page.tsx')
 assert.match(a,/verifiedFob == null \|\| verifiedFob <= 0/)
 assert.match(a,/formData.getAll\('fob_paquete'\)/)
 assert.match(f,/name="fob_paquete"/)
 assert.match(l,/createdShipment\.flete_usd/)
 assert.match(l,/createdShipment\.cargo_fob_usd/)
 assert.match(l,/Registrar pago/)
 const receipt=read('../components/encomiendas/service-receipt-draft.tsx')
 assert.match(receipt,/s\.flete_pen \?\? s\.importe_cobro_pen/)
 assert.match(receipt,/Cargo FOB · 1%/)
})
