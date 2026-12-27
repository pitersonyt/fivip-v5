'use client'
import {useEffect,useState,useCallback} from 'react'
import {createClient} from '@/lib/supabase/client'
import {fazzilRequestLink} from '@/lib/fazzil-links'
import PushToggle from '@/components/push-toggle'
type Notice={company_id:string,id:string,title:string,body:string|null,event_type:string,entity_id:string,created_at:string}
export default function NotificationBell({agent=false}:{agent?:boolean}){
 const [items,setItems]=useState<Notice[]>([]),[seen,setSeen]=useState<string[]>([]),[open,setOpen]=useState(false),[error,setError]=useState(false)
 const load=useCallback(async()=>{
  const db=createClient()
  const {data:{user}}=await db.auth.getUser()
  if(!user)return
  const [n,r]=await Promise.all([db.from('fivip_notifications').select('id,title,body,event_type,entity_id,created_at,company_id').eq('audience',agent?'agent':'manager').order('created_at',{ascending:false}).limit(50),db.from('fivip_notification_reads').select('notification_id').eq('user_id',user.id)])
  if(n.error||r.error){setError(true);return}
  setItems(n.data??[]);setSeen((r.data??[]).map(x=>x.notification_id));setError(false)
 },[agent])
 useEffect(()=>{void load();const timer=setInterval(()=>{if(document.visibilityState==='visible')void load()},20000);const focus=()=>void load();window.addEventListener('focus',focus);return()=>{clearInterval(timer);window.removeEventListener('focus',focus)}},[load])
 async function mark(ids:string[]){
  const db=createClient();const {data:{user}}=await db.auth.getUser();if(!user)return
  const rows=ids.filter(id=>!seen.includes(id)).map(id=>({notification_id:id,user_id:user.id}))
  if(rows.length){const {error}=await db.from('fivip_notification_reads').insert(rows);if(error){await load();return}}
  setSeen(prev=>Array.from(new Set([...prev,...ids])))
 }
 const unread=items.filter(x=>!seen.includes(x.id))
 return <div className="relative print:hidden"><button type="button" aria-label="Notificaciones" aria-expanded={open} onClick={()=>{setOpen(!open);void load()}} className="flex items-center gap-2 rounded-lg border border-[#D4AF37]/50 px-3 py-2 text-[#D4AF37]"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg> <span className="text-sm">Avisos</span>{unread.length>0&&<span className="rounded-full bg-red-600 px-2 text-xs font-bold text-white">{unread.length}</span>}</button>
 {open&&<div className="fixed inset-x-3 top-[max(12px,env(safe-area-inset-top))] z-50 max-h-[80dvh] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[min(85vw,340px)] sm:max-h-[70vh] overflow-auto rounded-xl border border-zinc-700 bg-[#181818] p-3 text-white shadow-xl"><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><strong>Notificaciones</strong><button type="button" aria-label="Cerrar avisos" onClick={()=>setOpen(false)} className="min-h-11 rounded-lg border border-zinc-700 px-3 text-sm text-[#D4AF37]">Cerrar</button><button onClick={()=>void mark(unread.map(x=>x.id))} className="text-xs text-[#D4AF37]">Marcar todas leídas</button></div><PushToggle />{error&&<p className="text-red-400">No se pudieron cargar los avisos.</p>}{!items.length&&!error&&<p className="text-sm text-zinc-400">Sin avisos nuevos.</p>}{items.map(n=><a key={n.id} href={n.event_type.startsWith('store_order_')?(agent?'/agente/tienda/pedidos':'/empresa/tienda/pedidos'):!agent&&n.event_type==='daily_operations_summary'?'/empresa/control/operaciones':n.event_type==='fx_rates_published'?(agent?'/agente/tasas':'/empresa/tasas/'+encodeURIComponent(n.company_id)):!agent&&n.event_type==='shipment_payment_received'?'/empresa/encomiendas/pagos?id='+encodeURIComponent(n.entity_id):n.event_type.startsWith('prereg_')?(agent?'/agente/encomiendas':'/encomiendas/pre-registros'):n.event_type.startsWith('commission_')?(agent?'/agente/comisiones':'/empresa/comisiones'):!agent&&n.event_type==='customer_registered'?'/clientes':!agent&&n.event_type==='customer_request_created'?'/empresa/remesas/solicitudes':!agent&&n.event_type.startsWith('fazzil_')?fazzilRequestLink('manager',n.entity_id):!agent&&n.event_type.startsWith('debt_')?'/empresa/deudas?deuda='+encodeURIComponent(n.entity_id)+'#detalle':n.event_type.startsWith('receipt_')?(agent?'/agente/billetera':'/empresa/billeteras'):(agent?'/agente/remesas#remesa-'+encodeURIComponent(n.entity_id):'/remittances/historial')} onClick={e=>{e.preventDefault();const href=e.currentTarget.href;void mark([n.id]).finally(()=>window.location.assign(href))}} className={'block border-t border-zinc-800 p-3 '+(!seen.includes(n.id)?'bg-[#D4AF37]/10':'')}><p className="text-sm font-semibold">{!seen.includes(n.id)&&<span className="mr-2 text-[#D4AF37]">●</span>}{n.title}</p>{n.body&&<p className="mt-1 break-words text-sm text-zinc-300">{n.body}</p>}<p className="mt-1 text-xs text-zinc-400">{new Date(n.created_at).toLocaleString('es-PE',{timeZone:'America/Lima'})}</p></a>)}</div>}</div>
}
