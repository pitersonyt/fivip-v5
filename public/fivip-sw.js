const allowedPaths = ['/empresa/deudas','/empresa/billeteras','/agente/billetera','/agente/remesas','/remittances/historial','/empresa','/']
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()))
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()))
self.addEventListener('push',event=>{
 let data={};try{data=event.data?.json()||{}}catch{}
 const title=typeof data.title==='string'&&data.title?data.title:'FIVIP PRO'
 const body=typeof data.body==='string'&&data.body?data.body:'Tienes un nuevo aviso. Abre FIVIP para consultarlo.'
 event.waitUntil(self.registration.showNotification(title,{
 body,icon:'/fivip-icon-192.png',tag:typeof data.id==='string'&&data.id?data.id:undefined,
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
