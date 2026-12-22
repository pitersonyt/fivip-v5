const allowedPaths = ['/agente/comisiones','/empresa/comisiones','/cliente/solicitudes','/cliente/encomiendas','/empresa/remesas/solicitudes','/entretenimiento/fazzil','/cliente/fazzil','/empresa/deudas','/empresa/billeteras','/agente/billetera','/agente/remesas','/remittances/historial','/clientes','/empresa','/']
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()))
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()))
self.addEventListener('push',event=>{
 let data={};try{data=event.data?.json()||{}}catch{}
 const title=typeof data.title==='string'&&data.title?data.title:'FIVIP PRO'
 const body=typeof data.body==='string'&&data.body?data.body:'Tienes un nuevo aviso. Abre FIVIP para consultarlo.'
 event.waitUntil(self.registration.showNotification(title,{
 body,icon:'/fivip-icon-192.png',tag:typeof data.id==='string'&&data.id?data.id:undefined,
 renotify:Boolean(typeof data.id==='string'&&data.id&&title.includes('PRUEBA')),
 data:{url:allowedPaths.includes(data.url)?data.url:'/'}
 }))
})
self.addEventListener('notificationclick',event=>{
 event.notification.close()
 event.waitUntil((async()=>{
 const path=event.notification.data?.url
 const url=new URL(allowedPaths.includes(path)?path:'/',self.location.origin).href
 const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true})
 for(const client of windows){if(new URL(client.url).origin===self.location.origin){try{await client.navigate(url);await client.focus();return}catch{}}}
 await self.clients.openWindow(url)
 })())
})

// Network-only navigation: never store authenticated HTML, balances or operations.
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET'||event.request.mode!=='navigate'||new URL(event.request.url).origin!==self.location.origin)return;
 event.respondWith(fetch(event.request).catch(()=>new Response('<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>FIVIP PRO - Sin conexión</title><body style="background:#101010;color:#fff;font:16px system-ui;padding:24px"><h1 style="color:#D4AF37">FIVIP PRO</h1><h2>Sin conexión</h2><p>Comprueba tu conexión a internet y vuelve a abrir la aplicación. No se muestran saldos guardados ni se registran operaciones sin conexión.</p><a style="color:#D4AF37" href="/">Volver a FIVIP</a></body></html>',{status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}})));
});
