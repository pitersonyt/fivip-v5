import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const read=p=>fs.readFileSync(new URL(p,import.meta.url),'utf8')
test('margin in warehouse preview and customer RPC is one percent, without modifying histories',()=>{
 const lib=read('../lib/encomiendas.ts')
 const sql=read('../supabase/migrations/20261223144115_encomiendas_margen_pen_uno_por_ciento.sql')
 assert.match(lib,/SHIPMENT_PEN_MARGIN = 0\.01/)
 assert.match(sql,/new\.margen_cambio_pct := 1\.00/)
 assert.match(sql,/round\(reference_per_usdt\*1\.01,8\)/)
 assert.match(sql,/new\.tarifa_usd_kg := 11\.00/)
 assert.doesNotMatch(sql,/update public\.encomiendas\s+set/i)
})
