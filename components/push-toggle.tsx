'use client'
import {useEffect,useState} from 'react'
import {createClient} from '@/lib/supabase/client'

const key=process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
function decode(s:string){const base=s.replace(/-/g,'+').replace(/_/g,'/');return Uint8Array.from(atob(base.padEnd(Math.ceil(base.length/4)*4,'=')),c=>c.charCodeAt(0))}
export default function PushToggle(){
 const [message,setMessage]=useState(''),[busy,setBusy]=useState(false),[enabled,setEnabled]=useState(false)
 useEffect(()=>{if('serviceWorker' in navigator && 'PushManager' in window)void navigator.serviceWorker.getRegistration('/').then(async r=>{if(!r)return;void r.update().catch(()=>{});const sub=await r.pushManager.getSubscription();if(!sub)return;const db=createClient();const {data:{user}}=await db.auth.getUser();if(!user)return;const {data}=await db.from('fivip_push_devices').select('endpoint').eq('user_id',user.id).eq('endpoint',sub.endpoint).maybeSingle();setEnabled(!!data)}).catch(()=>{})},[])
 async function toggle(){
  if(!key||!('serviceWorker' in navigator)||!('PushManager' in window)||!('Notification' in window)){setMessage('No disponible. En iPhone instala FIVIP en la pantalla de inicio.');return}
  setBusy(true);setMessage('')
  try{
   const db=createClient()
   const {data:{user}}=await db.auth.getUser();if(!user)throw Error('Inicia sesión nuevamente.')
   if(enabled){
    const reg=await navigator.serviceWorker.getRegistration('/')
    const sub=await reg?.pushManager.getSubscription()
    if(sub){const {error}=await db.from('fivip_push_devices').delete().eq('user_id',user.id).eq('endpoint',sub.endpoint);if(error)throw Error(error.message);await sub.unsubscribe()}
    setEnabled(false);setMessage('Notificaciones desactivadas');return
   }
   if(await Notification.requestPermission()!=='granted')throw Error('Permite notificaciones en la configuración del navegador.')
   await navigator.serviceWorker.register('/fivip-sw.js',{scope:'/'})
   const reg=await navigator.serviceWorker.ready
   let sub=await reg.pushManager.getSubscription()
   if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decode(key)})
   const value=sub.toJSON()
   if(!value.keys?.p256dh||!value.keys?.auth)throw Error('Suscripción incompleta.')
   const {error}=await db.rpc('fivip_register_push_device',{p_endpoint:sub.endpoint,p_p256dh:value.keys.p256dh,p_auth:value.keys.auth})
   if(error)throw Error(error.message)
   setEnabled(true);setMessage('Dispositivo registrado.')
  }catch(e){setMessage(e instanceof Error?e.message:'No se pudo activar.')}finally{setBusy(false)}
 }
 return <div className="mb-3 space-y-1"><button type="button" disabled={busy} onClick={()=>void toggle()} className="w-full rounded-lg border border-[#D4AF37]/60 p-2 text-sm text-[#D4AF37] disabled:opacity-50">{busy?'Procesando…':enabled?'Desactivar notificaciones del celular':'Activar notificaciones del celular'}</button>{message&&<p role="status" className="text-xs text-zinc-300">{message}</p>}</div>
}
