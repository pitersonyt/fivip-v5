import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const ts=require('typescript')
const read=path=>fs.readFileSync(new URL(path,import.meta.url),'utf8')
test('client/agent pre-registration captures contacts before contents and does not ask for measures',()=>{
 const src=read('../components/cliente/shipping-request.tsx')
 assert.ok(src.indexOf('Remitente en Perú')<src.indexOf('Contenido de la encomienda'))
 assert.ok(src.indexOf('Destinatario en Venezuela')<src.indexOf('Contenido de la encomienda'))
 assert.doesNotMatch(src,/Peso \(kg\)|Largo \(cm\)|!weighed/)
 assert.match(src,/Flete pendiente de recepción/)
 assert.match(src,/JSON.stringify\(\[\{id:0\}\]\)/)
})
test('server accepts one declared package without measurements and rejects multiple',async()=>{
 const file=read('../lib/fob-intake.ts')
 const mod={exports:{}}
 const code=ts.transpileModule(file,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 const group=(rows)=>({rows,meta:{detail:rows},total:rows.reduce((n,r)=>n+r.valor,0)})
 class ValidationError extends Error {}
 const mock={
  'server-only':{},
  '@/lib/form-utils':{ValidationError},
  '@/lib/preregistro-declaration':{},
  '@/lib/fob-declaration':{groupDeclaration:group,encodeSmart:(rows,meta,total)=>({contenido_declarado:JSON.stringify({rows,meta}),valor_fob:total})},
  '@/lib/fob-server':{loadFobConfig:async()=>({})}
 }
 new Function('require','exports','module',code)(n=>mock[n],mod.exports,mod)
 process.env.FIVIP_GUEST_INTAKE_KEY='test-only'
 const form=new FormData()
 form.set('packages',JSON.stringify([{id:0},{id:1,peso:123}]))
 for(const [i,desc,value] of [[0,'CAMISA',3],[1,'PANTALON',10]]){
  form.set('pkg_'+i+'_declaration_mode','smart')
  form.set('pkg_'+i+'_fob_confirmed','on')
  form.set('pkg_'+i+'_smart_rows',JSON.stringify([{cantidad:1,descripcion:desc,valor:value}]))
 }
 await assert.rejects(()=>mod.exports.prepareAuthenticatedPackages(form),/Solo se permite un paquete/)
 form.set('packages',JSON.stringify([{id:0,peso:123}]))
 const result=await mod.exports.prepareAuthenticatedPackages(form)
 assert.deepEqual(result.packages,[{fob:3,contenido:'1 × CAMISA'}])
 assert.equal(JSON.parse(result.details.smart_declaration).meta.detail[0].paquete,1)
})
test('warehouse conversion requires positive physical measurements; no customer estimates are copied',()=>{
 const form=read('../components/encomiendas/shipment-form.tsx')
 const action=read('../app/(app)/encomiendas/actions.ts')
 assert.match(form,/requireMeasures=\{Boolean\(preregistro\)\}/)
 assert.doesNotMatch(form,/initialMeasures=/)
 assert.match(action,/preregistroId && packages.some\(p=>!p.peso_fisico \|\| !p.ancho \|\| !p.largo \|\| !p.alto\)/)
})
test('customer sender defaults are account-scoped with a per-request override',()=>{
 const page=read('../app/cliente/encomiendas/page.tsx')
 const form=read('../components/cliente/shipping-request.tsx')
 assert.match(page,/\.eq\("id",auth\.data\.user\.id\)/)
 assert.match(page,/senderDefaults=\{senderDefaults\}/)
 assert.match(form,/Cambiar remitente/)
 assert.match(form,/Usar datos de mi cuenta/)
 assert.match(form,/readOnly=\{!agentMode&&!changingSender&&!!senderDefaults\[key\]&&!/)
 assert.match(form,/agentMode\?emptySender:senderDefaults/)
 assert.doesNotMatch(form,/Agregar paquete/)
 assert.match(form,/1 paquete por pre-registro/)
})
test('public and administrative pre-registration use exactly one package',()=>{
 assert.match(read('../components/encomiendas/preregistro-form.tsx'),/name="cantidad_paquetes" value="1"/)
 for(const path of ['../app/pre-registro/actions.ts','../app/(app)/encomiendas/actions.ts'])assert.match(read(path),/count!==1\)throw new ValidationError/)
})
