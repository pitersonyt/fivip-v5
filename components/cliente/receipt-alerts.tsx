'use client'
import {useEffect,useState} from 'react'
import {Bell} from 'lucide-react'
import {createClient} from '@/lib/supabase/client'
export default function CustomerReceiptAlerts({userId}:{userId:string}){
 const [count,setCount]=useState(0)
 useEffect(()=>{let active=true;async function load(){try{const db=createClient();const {data:{user}}=await db.auth.getUser();if(!user||user.id!==userId){if(active)setCount(0);return}const {count,error}=await db.from('fivip_customer_remittance_requests').select('id',{count:'exact',head:true}).eq('customer_id',userId).eq('status','COMPLETED').is('receipt_seen_at',null);if(active&&!error)setCount(count??0)}catch{}}
 void load();const timer=setInterval(()=>{if(document.visibilityState==='visible')void load()},15000);const focus=()=>void load();window.addEventListener('focus',focus);return()=>{active=false;clearInterval(timer);window.removeEventListener('focus',focus)}},[userId])
 return count>0?<a href="/cliente/solicitudes" role="status" className="mb-5 flex items-center gap-3 rounded-xl border border-[#D4AF37]/60 bg-[#292216] p-4"><Bell className="h-6 w-6 shrink-0 text-[#D4AF37]"/><span><strong className="block text-[#D4AF37]">{count===1?'Tienes un comprobante nuevo':count+' comprobantes nuevos'}</strong><span className="text-sm text-zinc-300">Abre tus solicitudes para ver la captura de tu remesa.</span></span></a>:null
}
