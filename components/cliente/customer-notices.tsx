'use client'
import {useEffect,useState,useCallback} from 'react'
import {createClient} from '@/lib/supabase/client'
import {Bell} from 'lucide-react'
import CustomerPush from './customer-push'
type Notice={id:string;title:string;created_at:string}
export default function CustomerNotices({userId}:{userId:string}){
 const [items,setItems]=useState<Notice[]>([]),[seen,setSeen]=useState<string[]>([]),[open,setOpen]=useState(false)
 const load=useCallback(async()=>{try{const db=createClient();const {data:{user}}=await db.auth.getUser();if(user?.id!==userId)return;const [n,r]=await Promise.all([db.from('fivip_notifications').select('id,title,created_at').eq('audience','customer').order('created_at',{ascending:false}).limit(50),db.from('fivip_notification_reads').select('notification_id').eq('user_id',userId)]);if(!n.error&&!r.error){setItems(n.data??[]);setSeen((r.data??[]).map(x=>x.notification_id))}}catch{}},[userId])
 useEffect(()=>{void load();const timer=setInterval(()=>{if(document.visibilityState==='visible')void load()},15000);window.addEventListener('focus',load);return()=>{clearInterval(timer);window.removeEventListener('focus',load)}},[load])
 const unread=items.filter(n=>!seen.includes(n.id))
 async function mark(){const ids=unread.map(x=>x.id);if(!ids.length)return;const {error}=await createClient().from('fivip_notification_reads').upsert(ids.map(id=>({notification_id:id,user_id:userId})),{onConflict:'notification_id,user_id',ignoreDuplicates:true});if(!error)setSeen(prev=>[...new Set([...prev,...ids])]);else await load()}
 return <section className="mb-5 space-y-3 rounded-xl border border-[#D4AF37]/40 bg-[#181818] p-3"><button type="button" onClick={()=>{setOpen(!open);void load()}} className="flex w-full items-center gap-2 text-left font-bold text-[#D4AF37]" aria-expanded={open}><Bell size={20}/> Notificaciones {unread.length>0&&<span className="rounded-full bg-red-600 px-2 text-xs text-white">{unread.length}</span>}</button><CustomerPush userId={userId}/>{open&&<div className="space-y-2"><button type="button" onClick={()=>void mark()} className="text-xs text-[#D4AF37]">Marcar todas como leídas</button>{items.length===0?<p className="text-sm text-zinc-400">Sin avisos.</p>:items.map(n=><a key={n.id} href="/cliente/solicitudes" className={'block rounded-lg border border-zinc-700 p-3 text-sm '+(seen.includes(n.id)?'':'bg-[#292216]')}><p>{n.title}</p><p className="text-xs text-zinc-400">{new Date(n.created_at).toLocaleString('es-PE',{timeZone:'America/Lima'})}</p></a>)}</div>}</section>
}
