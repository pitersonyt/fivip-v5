import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const read=p=>fs.readFileSync(new URL(p,import.meta.url),'utf8')
test('all general preregistration forms use quick list directly and keep electronics separate',()=>{
 const c=read('../components/encomiendas/smart-declaration.tsx')
 assert.doesNotMatch(c,/Artículo por artículo|setMode|previewGroupedDeclaration|\+ Agregar artículo/)
 assert.match(c,/Lista rápida/)
 assert.match(c,/previewQuickDeclaration\(list,total\)/)
 assert.match(c,/Ver detalle calculado/)
 for(const p of ['../components/cliente/shipping-request.tsx','../components/encomiendas/preregistro-form.tsx']){
  assert.match(read(p),/kind==='electronic'\?<ElectronicDeclaration\/>:<SmartDeclaration/)
 }
})
test('changes invalidate stale declarations and only successfully grouped rows can be confirmed',()=>{
 const c=read('../components/encomiendas/smart-declaration.tsx')
 assert.match(c,/function invalidateQuick\(\)\{setRows\(\[\]\);setGroups\(\[\]\)/)
 assert.match(c,/setConfirmed\(false\)/)
 assert.match(c,/if\(r.groups.length&&!r.error\)\{setRows\(r.rows\);setGroups\(r.groups\)\}/)
 assert.match(c,/required disabled=\{!hasGroups\|\|pending\}/)
 assert.match(read('../lib/fob-intake.ts'),/fob_confirmed/)
})
test('quick declaration uses explicit high-contrast dark fields and accessible explanatory labels',()=>{
 const c=read('../components/encomiendas/smart-declaration.tsx')
 assert.match(c,/bg-\[#111\].*text-white.*placeholder:text-zinc-400/)
 assert.match(c,/textarea className=\{field/)
 assert.match(c,/Valor total de la mercancía \(USD\)/)
 assert.match(c,/sin incluir el flete/)
 assert.doesNotMatch(c,/bg-card|text-muted-foreground/)
})
