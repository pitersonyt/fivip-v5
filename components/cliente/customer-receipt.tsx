'use client'
import {useEffect,useRef,useState} from 'react'
import {useRouter} from 'next/navigation'
import {createClient} from '@/lib/supabase/client'
export default function CustomerReceipt({id,path,seen}:{id:string;path:string;seen:boolean}){
 const [url,setUrl]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const active=useRef(true),ref=useRef(''),router=useRouter()
 useEffect(()=>{active.current=true;return()=>{active.current=false;if(ref.current)URL.revokeObjectURL(ref.current)}},[])
 async function view(){
  if(busy)return;setBusy(true);setError('')
  try{const db=createClient();const {data,error}=await db.storage.from('fivip-customer-receipts').download(path);if(error||!data||!['image/jpeg','image/png','image/webp'].includes(data.type)){if(active.current)setError('El comprobante no está disponible. Consulta con FIVIP.');return}
  if(!active.current)return
  if(ref.current)URL.revokeObjectURL(ref.current)
  ref.current=URL.createObjectURL(data);setUrl(ref.current)
  await db.rpc('fivip_mark_customer_receipt_seen',{p_id:id});if(active.current)router.refresh()
  }catch{if(active.current)setError('No se pudo cargar el comprobante. Intenta nuevamente.')}finally{if(active.current)setBusy(false)}
 }
 return <div className="space-y-2 rounded-xl border border-green-700 bg-[#17231b] p-3"><p className="font-bold text-green-300">{seen?'Comprobante de tu remesa':'Nuevo comprobante de envío'}</p>{url?<><img src={url} alt="Captura del comprobante de la transferencia" className="max-h-[70vh] w-full rounded-lg object-contain"/><a href={url} download={'FIVIP-'+id.slice(0,8)+'.'+path.split('.').pop()} className="block rounded-lg bg-[#D4AF37] p-3 text-center font-bold text-black">Descargar captura</a><button type="button" onClick={()=>{if(ref.current)URL.revokeObjectURL(ref.current);ref.current='';setUrl('')}} className="text-sm text-zinc-300">Cerrar imagen</button></>:<button type="button" disabled={busy} onClick={()=>void view()} className="w-full rounded-lg bg-[#D4AF37] p-3 font-bold text-black disabled:opacity-50">{busy?'Cargando…':'Ver comprobante'}</button>}{error&&<p role="alert" className="text-sm text-red-300">{error}</p>}</div>
}
