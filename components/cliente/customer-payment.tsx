'use client'
import {useState,useRef} from 'react'
import {useRouter} from 'next/navigation'
import {createClient} from '@/lib/supabase/client'
type Instructions={method?:string;label?:string;holder?:string;details?:string;instructions?:string}|null
export default function CustomerPayment({id,amount,currency,instructions}:{id:string;amount:string;currency:string;instructions:Instructions}){
 const [file,setFile]=useState<File|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[copied,setCopied]=useState(false)
 const lock=useRef(false),pathRef=useRef<string|null>(null),router=useRouter()
 async function submit(){
  if(lock.current||!file||!instructions)return
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size<1||file.size>5242880){setError('Selecciona JPG, PNG o WEBP de hasta 5 MB.');return}
  lock.current=true;setBusy(true);setError('')
  try{const db=createClient();if(!pathRef.current){const path=id+'/'+crypto.randomUUID()+'.'+(file.type==='image/jpeg'?'jpg':file.type==='image/png'?'png':'webp');const up=await db.storage.from('fivip-customer-payments').upload(path,file,{contentType:file.type,upsert:false});if(up.error)throw Error('No se pudo cargar la imagen.');pathRef.current=path}
  const {error}=await db.rpc('fivip_submit_customer_payment',{p_id:id,p_path:pathRef.current});if(error)throw Error(error.message);router.refresh()}catch(e){setError(e instanceof Error?e.message:'No se pudo confirmar el envío.')}finally{lock.current=false;setBusy(false)}
 }
 if(!instructions)return <p className="text-amber-300">Los datos de pago no están disponibles. Contacta con FIVIP.</p>
 return <section className="space-y-3 rounded-xl border border-[#D4AF37]/50 bg-[#292216] p-4">
 <h3 className="font-bold text-[#D4AF37]">1. Realiza tu pago</h3><p className="text-2xl font-bold">{amount} {currency}</p><p>{instructions.method} · {instructions.label}</p>{instructions.holder&&<p>Titular: {instructions.holder}</p>}<p className="whitespace-pre-wrap break-words rounded-lg bg-[#181818] p-3">{instructions.details}</p>{instructions.instructions&&<p className="whitespace-pre-wrap text-sm">{instructions.instructions}</p>}
 <button type="button" onClick={async()=>{try{await navigator.clipboard.writeText([instructions.holder,instructions.details,instructions.instructions].filter(Boolean).join('\n'));setCopied(true)}catch{setCopied(false)}}} className="rounded-lg border border-[#D4AF37]/60 px-3 py-2 text-sm text-[#D4AF37]">{copied?'Datos copiados':'Copiar datos de pago'}</button>
 <h3 className="font-bold text-[#D4AF37]">2. Adjunta tu capture</h3><input type="file" accept="image/jpeg,image/png,image/webp" className="w-full rounded-lg border border-zinc-700 bg-[#181818] p-3 text-sm" disabled={busy||Boolean(pathRef.current)} onChange={e=>setFile(e.target.files?.[0]??null)}/><button type="button" disabled={!file||busy} onClick={()=>void submit()} className="w-full rounded-lg bg-[#D4AF37] p-3 font-bold text-black disabled:opacity-40">{busy?'Enviando…':'Enviar remesa y capture'}</button><p className="text-xs text-zinc-300">No repitas el depósito. FIVIP verificará el pago real antes de procesar el envío. Si la cotización requiere revisión, contactaremos contigo.</p>{error&&<p role="alert" className="text-sm text-red-300">{error}</p>}</section>
}
