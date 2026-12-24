import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'

const code=readFileSync(new URL('../public/fivip-sw.js',import.meta.url),'utf8')
const origin='https://fivip-pro-gestion.vercel.app'
const path='/entretenimiento/fazzil?solicitud=11111111-2222-4333-8444-555555555555'

function makeWorker({android=true,openWindow,matchAll}){
 const handlers={}
 const self={location:{origin},navigator:{userAgent:android?'Mozilla/5.0 (Linux; Android 14) Chrome/131':'Mozilla/5.0 (Windows NT 10.0) Chrome/131'},clients:{openWindow,matchAll},addEventListener:(type,fn)=>{handlers[type]=fn}}
 vm.runInNewContext(code,{self,URL})
 return (url=path)=>{
  let result
  handlers.notificationclick({notification:{data:{url},close(){}},waitUntil(p){result=p}})
  return result
 }
}

test('Android opens installed app immediately before enumerating windows',async()=>{
 let calls=[]
 const click=makeWorker({openWindow:async url=>{calls.push(['open',url]);return {url}},matchAll:async()=>{calls.push(['match']);return []}})
 const work=click()
 assert.deepEqual(calls,[['open',origin+path]])
 await work
 assert.equal(calls.length,1)
})

test('Android falls back to focusing existing app first when openWindow fails',async()=>{
 let calls=[]
 const client={url:origin+'/dashboard',focus:async()=>{calls.push('focus');return client},navigate:async url=>{calls.push(['navigate',url]);return {url}}}
 const click=makeWorker({openWindow:async()=>{calls.push('open');throw Error('blocked')},matchAll:async()=>{calls.push('match');return [client]}})
 await click()
 assert.deepEqual(calls,['open','match','focus',['navigate',origin+path]])
})

test('Fallback postMessage preserves the exact route when navigate fails',async()=>{
 let message
 const client={url:origin+'/dashboard',focus:async()=>client,navigate:async()=>null,postMessage:data=>{message=data}}
 const click=makeWorker({android:false,openWindow:async()=>{throw Error('should not open')},matchAll:async()=>[client]})
 await click()
 assert.equal(message.type,'FIVIP_OPEN_NOTICE')
 assert.equal(message.path,path)
})

test('Desktop focuses an already open exact purchase without launching another window',async()=>{
 let focused=0
 const client={url:origin+path,focus:async()=>{focused++;return client}}
 await makeWorker({android:false,openWindow:async()=>{throw Error('should not open')},matchAll:async()=>[client]})()
 assert.equal(focused,1)
})

test('Unsafe external destination is rejected before opening',async()=>{
 let opened
 await makeWorker({openWindow:async url=>{opened=url;return {url}},matchAll:async()=>[]})('https://evil.example')
 assert.equal(opened,origin+'/')
})

test('Shipping pre-registration push opens the warehouse pre-registration list',async()=>{
 let opened
 await makeWorker({openWindow:async url=>{opened=url;return {url}},matchAll:async()=>[]})('/encomiendas/pre-registros')
 assert.equal(opened,origin+'/encomiendas/pre-registros')
 for(const file of ['../app/api/fivip-push/route.ts','../components/pwa-receiver.tsx']){
  assert.ok(readFileSync(new URL(file,import.meta.url),'utf8').includes("'/encomiendas/pre-registros'"))
 }
})

test('shipment payment notifications open the exact permitted payment screen',async()=>{
 for(const path of ['/cliente/encomiendas/pagos?id=11111111-2222-4333-8444-555555555555','/empresa/encomiendas/pagos?id=11111111-2222-4333-8444-555555555555']){
  let opened
  await makeWorker({openWindow:async url=>{opened=url;return {url}},matchAll:async()=>[]})(path)
  assert.equal(opened,origin+path)
 }
})

test('Rate publication click opens the correct rates screen for each role',async()=>{
 for(const p of ['/cliente/tasas','/agente/tasas','/empresa/tasas/11111111-2222-4333-8444-555555555555']){
  let opened
  await makeWorker({openWindow:async url=>{opened=url;return {url}},matchAll:async()=>[]})(p)
  assert.equal(opened,origin+p)
 }
 let opened
 await makeWorker({openWindow:async url=>{opened=url;return {url}},matchAll:async()=>[]})('/empresa/tasas/not-a-uuid')
 assert.equal(opened,origin+'/')
 for(const file of ['../app/api/fivip-push/route.ts','../components/pwa-receiver.tsx']){
  const content=readFileSync(new URL(file,import.meta.url),'utf8')
  assert.ok(content.includes("'/cliente/tasas'"))
  assert.ok(content.includes("'/agente/tasas'"))
 }
})
