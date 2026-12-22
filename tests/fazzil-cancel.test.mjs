import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const ts=require('typescript')
const read=path=>fs.readFileSync(new URL(path,import.meta.url),'utf8')
const file=read('../lib/fazzil.ts')
const code=ts.transpileModule(file,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
const mod={exports:{}}
new Function('exports','module',code)(mod.exports,mod)
test('cancelled requests display a distinct terminal status, independent of membership',()=>{
 assert.equal(mod.exports.fazzilStatus({status:'CANCELLED',plan:'PREMIUM',expires_at:null},false),'Anulada por el cliente')
 assert.equal(mod.exports.fazzilStatus({status:'REJECTED',plan:'PERSONAL',expires_at:null}),'No aprobada')
})
test('customer cancellation only renders for pending requests and uses authenticated RPC',()=>{
 const page=read('../app/cliente/fazzil/page.tsx')
 assert.match(page,/r.status==='PENDING'&&<form action=\{cancelRequest\}/)
 assert.match(page,/isCustomer\(db\)/)
 assert.match(page,/db.rpc\('fivip_fazzil_cancel',\{p_id:id\}\)/)
 assert.match(page,/\['PENDING','ASSIGNED'\].includes\(r.status\)/)
})
