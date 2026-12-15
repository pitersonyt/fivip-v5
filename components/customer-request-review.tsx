'use client'
import {useState} from 'react'
import {useRouter} from 'next/navigation'
import {createClient} from '@/lib/supabase/client'
export default function RequestReview({id,status}:{id:string;status:string}){
 const [note,setNote]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const router=useRouter()
 async function change(next:string){
  if(busy)return
  if(next==='REJECTED'&&note.trim().length<3){setError('Indica el motivo de rechazo.');return}
  if(next==='REJECTED'&&!window.confirm('¿Rechazar esta solicitud?'))return
  setBusy(true);setError('')
  try{const {error}=await createClient().rpc('fivip_review_customer_remittance_request',{p_id:id,p_status:next,p_note:note.trim()||null})
   if(error){setError('No se pudo actualizar la solicitud.');return}router.refresh()
  }catch{setError('No se pudo confirmar. Actualiza la bandeja.')}finally{setBusy(false)}
 }
 if(!['PENDING_REVIEW','IN_REVIEW'].includes(status))return null
 return <details className="space-y-2 border-t border-zinc-700 pt-3"><summary className="cursor-pointer text-sm text-zinc-400">Otras acciones · observación o rechazo</summary><label className="block text-sm">Observación visible para el cliente<textarea className="mt-2 w-full rounded-lg border border-zinc-700 bg-[#101010] p-3 text-white" value={note} onChange={e=>setNote(e.target.value)} maxLength={500} rows={2} disabled={busy}/></label><div className="flex flex-wrap gap-2"><button type="button" disabled={busy} onClick={()=>void change('IN_REVIEW')} className="rounded-lg bg-[#D4AF37] px-3 py-2 font-bold text-black disabled:opacity-50">{status==='IN_REVIEW'?'Actualizar observación':'Tomar solicitud'}</button><button type="button" disabled={busy} onClick={()=>void change('REJECTED')} className="rounded-lg border border-red-600 px-3 py-2 text-red-300">Rechazar</button></div>{error&&<p role="alert" className="text-sm text-red-300">{error}</p>}</details>
}
