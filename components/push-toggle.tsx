'use client'
import {useEffect,useState} from 'react'
import {createClient} from '@/lib/supabase/client'

const key=process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
function decode(s:string){const base=s.replace(/-/g,'+').replace(/_/g,'/');return Uint8Array.from(atob(base.padEnd(Math.ceil(base.length/4)*4,'=')),c=>c.charCodeAt(0))}
import { FIVIP_WORKER_PATH as workerPath } from '@/lib/pwa-config'
async function refreshWorker(){
 const reg=await navigator.serviceWorker.register(workerPath,{scope:'/',updateViaCache:'none'})
 const expected=new URL(workerPath,window.location.origin).href
 await new Promise<void>((resolve,reject)=>{
  let timer:ReturnType<typeof setInterval>
  let timeout:ReturnType<typeof setTimeout>
  const cleanup=()=>{clearInterval(timer);clearTimeout(timeout)}
  const check=()=>{if(reg.active?.scriptURL===expected&&reg.active.state==='activated'){cleanup();resolve()}}
  timer=setInterval(check,200)
  timeout=setTimeout(()=>{cleanup();reject(Error('No se pudo confirmar la actualización del receptor. Vuelve a intentarlo.'))},15000)
  check()
 })
 return reg
}
export default function PushToggle(){
 const [message,setMessage]=useState(''),[busy,setBusy]=useState(false),[enabled,setEnabled]=useState(false)
 useEffect(()=>{if('serviceWorker' in navigator && 'PushManager' in window)void navigator.serviceWorker.getRegistration('/').then(async r=>{if(!r)return;void refreshWorker().catch(()=>{});const sub=await r.pushManager.getSubscription();if(!sub)return;const db=createClient();const {data:{user}}=await db.auth.getUser();if(!user)return;const {data}=await db.from('fivip_push_devices').select('endpoint').eq('user_id',user.id).eq('endpoint',sub.endpoint).maybeSingle();setEnabled(!!data)}).catch(()=>{})},[])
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
   const reg=await refreshWorker()
   let sub=await reg.pushManager.getSubscription()
   if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decode(key)})
   const value=sub.toJSON()
   if(!value.keys?.p256dh||!value.keys?.auth)throw Error('Suscripción incompleta.')
   const {error}=await db.rpc('fivip_register_push_device',{p_endpoint:sub.endpoint,p_p256dh:value.keys.p256dh,p_auth:value.keys.auth})
   if(error)throw Error(error.message)
   setEnabled(true);setMessage('Dispositivo registrado.')
  }catch(e){setMessage(e instanceof Error?e.message:'No se pudo activar.')}finally{setBusy(false)}
 }
 async function updateReceiver(){
  setBusy(true);setMessage('')
  try{await refreshWorker();setMessage('Receptor actualizado: avisos con logo oficial FIVIP PRO.')}
  catch(e){setMessage(e instanceof Error?e.message:'No se pudo actualizar.')}
  finally{setBusy(false)}
 }
 return <div className="space-y-1"><button type="button" role="switch" aria-label="Notificaciones del celular" aria-checked={enabled} disabled={busy} onClick={()=>void toggle()} className="flex w-full items-center justify-between gap-3 rounded-lg border border-zinc-700 p-3 text-left text-sm disabled:opacity-50"><span>{busy?'Procesando…':'Notificaciones del celular'}</span><span aria-hidden="true" className={'relative h-6 w-11 shrink-0 rounded-full transition-colors '+(enabled?'bg-[#D4AF37]':'bg-zinc-600')}><span className={'absolute top-0.5 h-5 w-5 rounded-full bg-white transition-transform '+(enabled?'translate-x-5':'translate-x-0.5')}/></span></button>{enabled&&<button type="button" disabled={busy} onClick={()=>void updateReceiver()} className="w-full p-2 text-xs text-zinc-300 underline disabled:opacity-50">Actualizar receptor de avisos</button>}{message&&<p role="status" className="text-xs text-zinc-300">{message}</p>}</div>
}
