import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const ts=require('typescript')
const read=path=>fs.readFileSync(new URL(path,import.meta.url),'utf8')
const mod={exports:{}}
new Function('exports','module',ts.transpileModule(read('../lib/shipping-recipients.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(mod.exports,mod)
test('suggested sender address is Lima for Peru unless profile has its own address',()=>{
 const fn=mod.exports.defaultSenderAddress
 for(const input of ['Perú','PERU','PE',' Perú '])assert.equal(fn(input),'LIMA-PERU')
 assert.equal(fn('Colombia'),'COLOMBIA')
 assert.equal(fn(null),'')
 const page=read('../app/cliente/encomiendas/page.tsx')
 assert.match(page,/direccion:address\|\|defaultSenderAddress\(p\?\.country\)/)
 assert.match(page,/suggestedAddress=\{!address\}/)
})
test('recipient storage is explicit, account-scoped and separate from remittance beneficiaries',()=>{
 const page=read('../app/cliente/encomiendas/page.tsx')
 const action=read('../app/cliente/encomiendas/actions.ts')
 const ui=read('../components/cliente/shipping-request.tsx')
 const sql=read('../supabase/migrations/20261223024852_customer_shipping_recipients.sql')
 assert.match(page,/\.eq\("owner_id",auth\.data\.user\.id\)/)
 assert.match(action,/if\(form.get\('save_recipient'\)==='on'\)/)
 assert.ok(action.indexOf("db.rpc('fivip_customer_submit_shipping'")<action.indexOf("if(form.get('save_recipient')"))
 assert.match(action,/owner_id:user.id/)
 assert.match(action,/onConflict:'owner_id,document_number'/)
 assert.match(action,/\.eq\('owner_id',user.id\)/)
 assert.match(ui,/r.delivery_mode==='DOOR'&&context.premium/)
 assert.match(ui,/Guardar como destinatario frecuente/)
 assert.match(ui,/Quitar de frecuentes/)
 assert.match(sql,/enable row level security/)
 assert.match(sql,/unique\(owner_id, document_number\)/)
 assert.match(sql,/with check \(\(select auth.uid\(\)\)=owner_id\)/)
})
