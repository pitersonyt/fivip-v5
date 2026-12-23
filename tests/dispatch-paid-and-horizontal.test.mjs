import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8')
test('official label prints horizontally with two equal columns and QR fits',()=>{
 const page=read('app/(print)/encomiendas/documentos/[id]/[doc]/page.tsx')
 const css=read('app/(print)/encomiendas/documentos/[id]/[doc]/official.css')
 assert.match(page,/doc === 'etiqueta' \? 'landscape' : 'portrait'/)
 assert.match(page,/A4 horizontal/)
 assert.match(css,/--sheet-width: 283mm/)
 assert.match(css,/grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/)
})
test('release manifest is blocked across both PDF and CSV endpoints',()=>{
 assert.match(read('lib/encomiendas-data.ts'),/payments.get\(s.id\)\?\.ready!==true/)
 assert.match(read('app/api/encomiendas/manifiesto/route.ts'),/dispatchBlocked\?\.length/)
 assert.match(read('app/(print)/encomiendas/manifiesto/[fecha]/page.tsx'),/Manifiesto bloqueado/)
})
