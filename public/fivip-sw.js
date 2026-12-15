self.addEventListener('push',event=>{
 let data={};try{data=event.data?.json()||{}}catch{}
 event.waitUntil(self.registration.showNotification('FIVIP PRO',{
 body:'Tienes un nuevo aviso. Abre FIVIP para consultarlo.',
 icon:'/apple-icon.png',tag:typeof data.id==='string'?data.id:undefined,
 data:{url:'/'}
 }))
})
self.addEventListener('notificationclick',event=>{
 event.notification.close()
 event.waitUntil((async()=>{
 const url=new URL('/',self.location.origin).href
 const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true})
 for(const client of windows){if(new URL(client.url).origin===self.location.origin){await client.focus();return}}
 await self.clients.openWindow(url)
 })())
})
