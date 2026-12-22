import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const ts=require('typescript')
const {NextRequest}=require('next/server')
const linkCode=ts.transpileModule(fs.readFileSync(new URL('../lib/fazzil-links.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
const links={exports:{}}
new Function('exports','module',linkCode)(links.exports,links)
const source=fs.readFileSync(new URL('../proxy.ts',import.meta.url),'utf8')
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
process.env.NEXT_PUBLIC_SUPABASE_URL='https://mock.invalid'
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY='mock-token'
function proxyFor(role){
 const user=role==='anonymous'?null:{id:'test-user',email_confirmed_at:role==='unconfirmed'?null:'2026-12-22T00:00:00Z'}
 const db={
  auth:{getUser:async()=>({data:{user},error:null})},
  rpc:async(fn)=>({data:fn==='fivip_is_super_admin'?role==='admin':fn==='fivip_my_agent_access'?(role==='agent'?[{agent_status:'active'}]:[]):fn==='fivip_my_company_access'?(role==='company'?[{company_id:'partner'}]:[]):null,error:null}),
  from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:role==='no-profile'?null:{id:'test-user'},error:null})})})})
 }
 const mod={exports:{}}
 new Function('require','exports','module',code)(name=>name==='@supabase/ssr'?{createServerClient:()=>db}:name==='@/lib/fazzil-links'?links.exports:require(name),mod.exports,mod)
 return mod.exports.proxy
}
const origin='https://fivip-pro-gestion.vercel.app'
const request=(route,method='GET')=>new NextRequest(origin+route,{method})
test('confirmed customers can open FAZZIL TV, submit requests and view their private access page',async()=>{
 const proxy=proxyFor('customer')
 for(const [route,method] of [['/cliente/fazzil','GET'],['/cliente/fazzil','POST'],['/cliente/fazzil/acceso?id=example','GET']]){
  const result=await proxy(request(route,method))
  assert.equal(result.headers.get('x-middleware-next'),'1')
  assert.equal(result.headers.get('cache-control'),'private, no-store')
 }
})
test('no wildcard access to unlisted or administrative routes',async()=>{
 const proxy=proxyFor('customer')
 for(const route of ['/cliente/fazzil/admin','/cliente/fazzil/acceso-extra','/entretenimiento/fazzil/inventario']){
  const result=await proxy(request(route))
  assert.equal(result.headers.get('location'),origin+'/cliente')
 }
})
test('unauthenticated, unconfirmed, missing-profile and noncustomer roles remain blocked',async()=>{
 for(const [role,path] of [['anonymous','/login'],['unconfirmed','/login'],['no-profile','/login'],['agent','/agente'],['company','/empresa']]){
  const result=await proxyFor(role)(request('/cliente/fazzil/acceso?id=example'))
  assert.equal(result.headers.get('location'),origin+path)
 }
})

test('notification links survive login, and only the appropriate role can resume them',async()=>{
 const adminRoute='/entretenimiento/fazzil?solicitud=11111111-2222-4333-8444-555555555555'
 const customerRoute=adminRoute.replace('entretenimiento','cliente')
 const loggedOut=await proxyFor('anonymous')(request(adminRoute))
 assert.equal(new URL(loggedOut.headers.get('location')).searchParams.get('next'),adminRoute)
 const adminLogin=await proxyFor('admin')(request('/login?next='+encodeURIComponent(adminRoute)))
 assert.equal(adminLogin.headers.get('location'),origin+adminRoute)
 const customerLogin=await proxyFor('customer')(request('/login?next='+encodeURIComponent(customerRoute)))
 assert.equal(customerLogin.headers.get('location'),origin+customerRoute)
 const wrongRole=await proxyFor('customer')(request('/login?next='+encodeURIComponent(adminRoute)))
 assert.equal(wrongRole.headers.get('location'),origin+'/cliente')
 const external=await proxyFor('admin')(request('/login?next='+encodeURIComponent('https://evil.example')))
 assert.equal(external.headers.get('location'),origin+'/dashboard')
})
