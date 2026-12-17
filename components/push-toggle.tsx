'use client'
import {useEffect,useState,useRef} from 'react'
import {createClient} from '@/lib/supabase/client'
import { FIVIP_WORKER_PATH as workerPath } from '@/lib/pwa-config'

const key=process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
function decode(s:string){const base=s.replace(/-/g,'+').replace(/_/g,'/');return Uint8Array.from(atob(base.padEnd(Math.ceil(base.length/4)*4,'=')),c=>c.charCodeAt(0))}
const supported=()=>typeof window!=='undefined'&&'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window&&window.isSecureContext
async function refreshWorker(){
 const reg=await navigator.serviceWorker.register(workerPath,{scope:'/',updateViaCache:'none'})
 const expected=new URL(workerPath,window.location.origin).href
 await new Promise<void>((resolve,reject)=>{
  const timer=setInterval(check,200)
  const timeout=setTimeout(()=>{cleanup();reject(Error('No se pudo activar el receptor. Recarga FIVIP e inténtalo nuevamente.'))},15000)
  function cleanup(){clearInterval(timer);clearTimeout(timeout)}
  function check(){if(reg.active?.scriptURL===expected&&reg.active.state==='activated'){cleanup();resolve()}}
  check()
 })
 return reg
}
export default function PushToggle(){
 const [message,setMessage]=useState(''),[busy,setBusy]=useState(false),[enabled,setEnabled]=useState(false),[ready,setReady]=useState(false),[permission,setPermission]=useState(''),[device,setDevice]=useState('dispositivo')
 const alive=useRef(true)
 useEffect(()=>{
  alive.current=true
  const load=async()=>{try{
   setDevice(/Windows|Macintosh|Linux/i.test(navigator.userAgent)&&!/Android|iPhone|iPad/i.test(navigator.userAgent)?'computadora':'dispositivo')
   if(!supported()){setEnabled(false);setPermission('unsupported');return}
   setPermission(Notification.permission)
   if(Notification.permission!=='granted'){setEnabled(false);return}
   const reg=await navigator.serviceWorker.getRegistration('/')
   const sub=await reg?.pushManager.getSubscription()
   if(!sub){setEnabled(false);return}
   const db=createClient();const {data:{user}}=await db.auth.getUser();if(!user)return
   const {data,error}=await db.from('fivip_push_devices').select('endpoint').eq('user_id',user.id).eq('endpoint',sub.endpoint).maybeSingle()
   if(error)throw error
   if(alive.current)setEnabled(!!data)
  }catch{if(alive.current)setMessage('No se pudo verificar el registro de este dispositivo.')}finally{if(alive.current)setReady(true)}}
  void load()
  const focus=()=>{void load()}
  window.addEventListener('focus',focus)
  return()=>{alive.current=false;window.removeEventListener('focus',focus)}
 },[])
 async function toggle(){
  if(!key||!supported()){setMessage('No disponible. En iPhone instala FIVIP en la pantalla de inicio.');return}
  setBusy(true);setMessage('')
  try{
   if(!enabled){
    const p=await Notification.requestPermission()
    setPermission(p)
    if(p!=='granted')throw Error('Permite las notificaciones en los ajustes del navegador y de tu dispositivo.')
   }
   const db=createClient()
   const {data:{user}}=await db.auth.getUser();if(!user)throw Error('Inicia sesión nuevamente.')
   if(enabled){
    const reg=await navigator.serviceWorker.getRegistration('/')
    const sub=await reg?.pushManager.getSubscription()
    if(sub){const {error}=await db.from('fivip_push_devices').delete().eq('user_id',user.id).eq('endpoint',sub.endpoint);if(error)throw Error(error.message);await sub.unsubscribe()}
    const notices=await reg?.getNotifications();notices?.forEach(n=>n.close())
    setEnabled(false);setMessage('Notificaciones desactivadas en este dispositivo.');return
   }
   const reg=await refreshWorker()
   let sub=await reg.pushManager.getSubscription()
   if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decode(key)})
   const value=sub.toJSON()
   if(!value.keys?.p256dh||!value.keys?.auth)throw Error('Suscripción incompleta.')
   const {error}=await db.rpc('fivip_register_push_device',{p_endpoint:sub.endpoint,p_p256dh:value.keys.p256dh,p_auth:value.keys.auth})
   if(error)throw Error(error.message)
   setEnabled(true);setMessage('Notificaciones activadas. Pulsa Enviar prueba para comprobarlas.')
  }catch(e){setMessage(e instanceof Error?e.message:'No se pudo activar.')}finally{setBusy(false)}
 }
 async function test(){
  if(!enabled||busy)return
  setBusy(true);setMessage('Enviando aviso de prueba…')
  try{
   if(!supported()||Notification.permission!=='granted')throw Error('Permite los avisos en el navegador.')
   const reg=await refreshWorker();const sub=await reg.pushManager.getSubscription()
   if(!sub)throw Error('Activa nuevamente las notificaciones.')
   const db=createClient()
   const {data:id,error}=await db.rpc('fivip_test_my_push',{p_endpoint:sub.endpoint})
   if(error||!id)throw Error(error?.message??'No se pudo enviar la prueba.')
   for(let i=0;i<15;i++){
    await new Promise(resolve=>setTimeout(resolve,2000))
    if(!alive.current)return
    const {data:status,error:statusError}=await db.rpc('fivip_my_push_test_status',{p_id:id})
    if(statusError)throw Error(statusError.message)
    if(status==='accepted'){setMessage('El servicio push aceptó el aviso. Confirma que aparece en tu pantalla.');return}
    if(status==='expired'){setMessage('Registro vencido. Desactiva y vuelve a activar los avisos.');return}
    if(status==='failed'||status==='timeout'){setMessage('No se confirmó el envío. Inténtalo de nuevo.');return}
   }
   setMessage('El aviso sigue pendiente. Revisa tu pantalla.')
  }catch(e){setMessage(e instanceof Error?e.message:'No se pudo realizar la prueba.')}finally{if(alive.current)setBusy(false)}
 }
 return <div className="space-y-2">
  <button type="button" role="switch" aria-label={'Notificaciones en esta '+(device==='computadora'?'computadora':'sesión')} aria-checked={enabled} disabled={busy||!ready||permission==='unsupported'} onClick={()=>void toggle()} className="flex w-full items-center justify-between gap-3 rounded-lg border border-zinc-700 p-3 text-left text-sm disabled:opacity-50">
   <span>Notificaciones en este {device==='computadora'?'equipo':'dispositivo'}<span className="block text-xs text-zinc-400">{!ready?'Verificando…':enabled?'Activadas':permission==='denied'?'Bloqueadas por el navegador':'Desactivadas'}</span></span>
   <span aria-hidden="true" className={'relative h-6 w-11 shrink-0 rounded-full transition-colors '+(enabled?'bg-[#D4AF37]':'bg-zinc-600')}><span className={'absolute top-0.5 h-5 w-5 rounded-full bg-white transition-transform '+(enabled?'translate-x-5':'translate-x-0.5')}/></span>
  </button>
  {enabled&&<button type="button" disabled={busy} onClick={()=>void test()} className="w-full rounded-lg border border-[#D4AF37]/60 p-2.5 text-sm font-semibold text-[#D4AF37] disabled:opacity-50">{busy?'Procesando…':'Enviar notificación de prueba'}</button>}
  {permission==='unsupported'&&<p className="text-xs text-zinc-400">Este navegador no admite avisos push. En iPhone instala FIVIP en la pantalla de inicio.</p>}
  {device==='computadora'&&<p className="text-xs text-zinc-400">Permite las notificaciones de Chrome o Edge en los ajustes de Windows o macOS. Desactiva No molestar para ver los avisos.</p>}
  {message&&<p role="status" className="text-xs text-zinc-300">{message}</p>}
 </div>
}
