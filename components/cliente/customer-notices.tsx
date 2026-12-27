'use client'
import {useEffect,useState,useCallback} from 'react'
import {createClient} from '@/lib/supabase/client'
import {Bell,X} from 'lucide-react'
import {fazzilRequestLink} from '@/lib/fazzil-links'
import PushToggle from '@/components/push-toggle'
type Notice={id:string;title:string;created_at:string;event_type:string;entity_id:string;body:string|null}
export default function CustomerNotices({userId}:{userId:string}){
 const [items,setItems]=useState<Notice[]>([]),[seen,setSeen]=useState<string[]>([]),[open,setOpen]=useState(false)
 const load=useCallback(async()=>{try{const db=createClient();const {data:{user}}=await db.auth.getUser();if(user?.id!==userId)return;const [n,r]=await Promise.all([db.from('fivip_notifications').select('id,title,created_at,event_type,entity_id,body').eq('audience','customer').not('event_type','in','(zoom_demo_pickup,zoom_demo_delivered)').order('created_at',{ascending:false}).limit(50),db.from('fivip_notification_reads').select('notification_id').eq('user_id',userId)]);if(!n.error&&!r.error){setItems(n.data??[]);setSeen((r.data??[]).map(x=>x.notification_id))}}catch{}},[userId])
 useEffect(()=>{void load();const timer=setInterval(()=>{if(document.visibilityState==='visible')void load()},15000);window.addEventListener('focus',load);window.addEventListener('fivip:notifications-refresh',load);return()=>{clearInterval(timer);window.removeEventListener('focus',load);window.removeEventListener('fivip:notifications-refresh',load)}},[load])
 const unread=items.filter(n=>!seen.includes(n.id))
 async function mark(){const ids=unread.map(x=>x.id);if(!ids.length)return;const {error}=await createClient().from('fivip_notification_reads').upsert(ids.map(id=>({notification_id:id,user_id:userId})),{onConflict:'notification_id,user_id',ignoreDuplicates:true});if(!error)setSeen(prev=>[...new Set([...prev,...ids])]);else await load()}
 return <div className="relative">
 <button type="button" aria-label={'Notificaciones'+(unread.length?' ('+unread.length+' sin leer)':'')} aria-expanded={open} onClick={()=>{setOpen(!open);void load()}} className="relative flex h-11 w-11 items-center justify-center rounded-full text-[#D4AF37]"><Bell size={26}/>{unread.length>0&&<span className="absolute right-0 top-0 min-w-5 rounded-full bg-red-600 px-1 text-center text-xs font-bold text-white">{unread.length}</span>}</button>
 {open&&<><button type="button" aria-label="Cerrar notificaciones" className="fixed inset-0 z-40 bg-black/40" onClick={()=>setOpen(false)}/><section aria-label="Centro de notificaciones" className="fixed inset-x-3 top-20 z-50 max-h-[75dvh] overflow-y-auto rounded-2xl border border-[#D4AF37]/50 bg-[#181818] p-4 shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-96">
 <div className="mb-4 flex items-center justify-between"><h2 className="font-bold text-[#D4AF37]">Notificaciones</h2><button type="button" aria-label="Cerrar" onClick={()=>setOpen(false)} className="p-2"><X size={20}/></button></div>
 <PushToggle/>
 <div className="mt-4 space-y-2 border-t border-zinc-700 pt-3"><button type="button" onClick={()=>void mark()} className="text-xs text-[#D4AF37]">Marcar todas como leídas</button>{items.length===0?<p className="text-sm text-zinc-400">Sin avisos.</p>:items.map(n=><a key={n.id} href={n.event_type.startsWith('store_order_')?'/cliente/tienda':n.event_type==='fx_rates_published'?'/cliente/tasas':n.event_type==='zoom_shipment_registered'?'/cliente/encomiendas/pagos?id='+encodeURIComponent(n.entity_id):n.event_type==='shipment_payment_reviewed'?'/cliente/encomiendas':n.event_type.startsWith('fazzil_')?fazzilRequestLink('customer',n.entity_id):(n.event_type.startsWith('zoom_')||n.event_type.startsWith('prereg_'))?'/cliente/encomiendas':'/cliente/solicitudes'} className={'block rounded-lg border border-zinc-700 p-3 text-sm '+(seen.includes(n.id)?'':'bg-[#292216]')}><p className="font-medium">{n.title}</p>{n.body&&<p className="mt-1 text-xs text-zinc-300">{n.body}</p>}<p className="text-xs text-zinc-400">{new Date(n.created_at).toLocaleString('es-PE',{timeZone:'America/Lima'})}</p></a>)}</div></section></>}
 </div>
}
