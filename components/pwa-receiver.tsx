'use client'
import {useEffect} from 'react'
import {captureInstallPrompt,markAppInstalled} from '@/lib/pwa-install'
import {FIVIP_WORKER_PATH} from '@/lib/pwa-config'
import {safeFazzilLink} from '@/lib/fazzil-links'
import {safeShipmentPaymentLink} from '@/lib/shipment-payment-links'
const paths=new Set(['/cliente/tienda','/agente/tienda/pedidos','/empresa/tienda/pedidos','/cliente/tasas','/agente/tasas','/agente/comisiones','/empresa/comisiones','/empresa/control/operaciones','/cliente/solicitudes','/cliente/encomiendas','/encomiendas/pre-registros','/empresa/remesas/solicitudes','/entretenimiento/fazzil','/cliente/fazzil','/empresa/deudas','/empresa/billeteras','/agente/billetera','/agente/remesas','/remittances/historial','/clientes','/empresa','/'])
export function PwaReceiver(){
 useEffect(()=>{
  window.addEventListener('beforeinstallprompt',captureInstallPrompt)
  window.addEventListener('appinstalled',markAppInstalled)
  return ()=>{window.removeEventListener('beforeinstallprompt',captureInstallPrompt);window.removeEventListener('appinstalled',markAppInstalled)}
 },[])
 useEffect(()=>{
  if(!('serviceWorker' in navigator)||!window.isSecureContext)return
  let last=0
  const register=()=>{
   if(Date.now()-last<30000)return
   last=Date.now()
   void navigator.serviceWorker.register(FIVIP_WORKER_PATH,{scope:'/',updateViaCache:'none'}).catch(()=>{})
  }
  const resume=()=>{if(document.visibilityState==='visible')register()}
  const onMessage=(event:MessageEvent)=>{
   if(!(event.source instanceof ServiceWorker)||new URL(event.source.scriptURL).origin!==window.location.origin)return
   if(event.data?.type!=='FIVIP_OPEN_NOTICE')return
   const raw=event.data?.path
   const path=safeShipmentPaymentLink(raw)??safeFazzilLink(raw)??(typeof raw==='string'&&(paths.has(raw)||/^\/empresa\/tasas\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(raw))?raw:null)
   if(path&&path!==window.location.pathname+window.location.search)window.location.assign(path)
  }
  navigator.serviceWorker.addEventListener('message',onMessage)
  window.addEventListener('focus',resume)
  document.addEventListener('visibilitychange',resume)
  if(document.readyState==='complete')register()
  else window.addEventListener('load',register,{once:true})
  return()=>{
   window.removeEventListener('load',register)
   window.removeEventListener('focus',resume)
   document.removeEventListener('visibilitychange',resume)
   navigator.serviceWorker.removeEventListener('message',onMessage)
  }
 },[])
 return null
}
