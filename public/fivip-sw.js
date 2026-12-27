const allowedPaths = ['/cliente/tienda','/agente/tienda/pedidos','/empresa/tienda/pedidos','/cliente/tasas','/agente/tasas','/agente/comisiones','/empresa/comisiones','/empresa/control/operaciones','/cliente/solicitudes','/cliente/encomiendas','/encomiendas/pre-registros','/empresa/remesas/solicitudes','/entretenimiento/fazzil','/cliente/fazzil','/empresa/deudas','/empresa/billeteras','/agente/billetera','/agente/remesas','/remittances/historial','/clientes','/empresa','/']
function safeNoticePath(path){return typeof path==='string'&&(allowedPaths.includes(path)||/^\/empresa\/tasas\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(path)||/^\/(entretenimiento|cliente)\/fazzil\?solicitud=[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(path)||/^\/(cliente|empresa)\/encomiendas\/pagos\?id=[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(path))?path:'/'}
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()))
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()))
self.addEventListener('push',event=>{
 let data={};try{data=event.data?.json()||{}}catch{}
 const title=typeof data.title==='string'&&data.title?data.title:'FIVIP PRO'
 const body=typeof data.body==='string'&&data.body?data.body:'Tienes un nuevo aviso. Abre FIVIP para consultarlo.'
 event.waitUntil(self.registration.showNotification(title,{
 body,icon:'/fivip-icon-192.png',tag:typeof data.id==='string'&&data.id?data.id:undefined,
 renotify:Boolean(typeof data.id==='string'&&data.id&&title.includes('PRUEBA')),
 data:{url:safeNoticePath(data.url)}
 }))
})
// Android needs the openWindow call while the notification's user gesture is active.
async function focusNoticeWindow(url){
 const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true})
 const sameOrigin=windows.filter(client=>{try{return new URL(client.url).origin===self.location.origin}catch{return false}})
 const ordered=[...sameOrigin.filter(c=>c.url===url),...sameOrigin.filter(c=>c.url!==url)]
 for(const client of ordered){
  try{
   // Bring the app to the foreground before waiting for any network navigation.
   const focused=await client.focus()
   const target=focused||client
   if(target.url===url)return true
   try{
    const navigated=await target.navigate(url)
    if(navigated)return true
   }catch{}
   // A WebView or existing app window can refuse WindowClient.navigate.
   if(typeof target.postMessage==='function'){
    target.postMessage({type:'FIVIP_OPEN_NOTICE',path:new URL(url).pathname+new URL(url).search})
    return true
   }
  }catch{}
 }
 return false
}
async function openNoticeWindow(url){
 const mobile=/Android|iPhone|iPad|iPod/i.test(self.navigator?.userAgent||'')
 if(mobile&&typeof self.clients.openWindow==='function'){
  try{
   // No matchAll/navigate/network await before asking Android to open the installed app.
   const opened=await self.clients.openWindow(url)
   if(opened)return
   // Some browsers open a window but return null: only focus a matching client.
   await focusNoticeWindow(url)
   return
  }catch{}
 }
 try{if(await focusNoticeWindow(url))return}catch{}
 if(typeof self.clients.openWindow==='function'){
  try{await self.clients.openWindow(url)}catch{}
 }
}
self.addEventListener('notificationclick',event=>{
 const path=safeNoticePath(event.notification.data?.url)
 const url=new URL(path,self.location.origin).href
 event.notification.close()
 event.waitUntil(openNoticeWindow(url))
})

// Network-only navigation: never store authenticated HTML, balances or operations.
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET'||event.request.mode!=='navigate'||new URL(event.request.url).origin!==self.location.origin)return;
 event.respondWith(fetch(event.request).catch(()=>new Response('<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>FIVIP PRO - Sin conexión</title><body style="background:#101010;color:#fff;font:16px system-ui;padding:24px"><h1 style="color:#D4AF37">FIVIP PRO</h1><h2>Sin conexión</h2><p>Comprueba tu conexión a internet y vuelve a abrir la aplicación. No se muestran saldos guardados ni se registran operaciones sin conexión.</p><a style="color:#D4AF37" href="/">Volver a FIVIP</a></body></html>',{status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}})));
});
