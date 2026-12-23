'use client'
import {useRef,useState} from 'react'
import {useRouter} from 'next/navigation'
import CaptureEditor from '@/components/capture-editor'
import {createClient} from '@/lib/supabase/client'
export type ShippingPaymentMethod={id:string;currency:'USD'|'PEN';method:string;label:string;holder:string|null;details:string;instructions:string|null;rate:number|null}
const field='w-full rounded-lg border border-zinc-700 bg-[#101010] p-3 text-white'
export function ShipmentPaymentForm({id,methods,balance,admin=false}:{id:string;methods:ShippingPaymentMethod[];balance:number;admin?:boolean}){
 const [methodId,setMethod]=useState(''),[amount,setAmount]=useState(''),[reference,setReference]=useState(''),[file,setFile]=useState<File|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[copied,setCopied]=useState(false)
 const lock=useRef(false),proof=useRef<string|null>(null),router=useRouter(),method=methods.find(m=>m.id===methodId)
 const due=method?.currency==='PEN'&&method.rate?Math.ceil(balance*Number(method.rate)*100-1e-8)/100:balance
 async function send(){
  if(lock.current||!method||!file||Number(amount)<=0||reference.trim().length<3)return
  lock.current=true;setBusy(true);setError('')
  try{
   const db=createClient(),{data:{user}}=await db.auth.getUser()
   if(!user)throw Error('Inicia sesión nuevamente.')
   const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[file.type]
   if(!ext||file.size<1||file.size>5242880)throw Error('Adjunta una imagen JPG, PNG o WEBP de hasta 5 MB.')
   if(!proof.current){
    const path=user.id+'/'+id+'/'+crypto.randomUUID()+'.'+ext
    const result=await db.storage.from('fivip-shipment-payments').upload(path,file,{contentType:file.type,upsert:false})
    if(result.error)throw Error('No se pudo subir la captura. No repitas la transferencia.')
    proof.current=path
   }
   const res=await db.rpc('fivip_submit_shipment_payment',{p_shipment:id,p_account:method.id,p_amount:Number(amount),p_reference:reference.trim(),p_proof:proof.current})
   if(res.error)throw Error(res.error.code==='23505'?'Esta referencia o comprobante ya fue registrado. Revisa tus abonos.':res.error.message)
   router.replace(admin?'/empresa/encomiendas/pagos?envio='+id+'&resultado=enviado':'/cliente/encomiendas/pagos?id='+id+'&resultado=enviado');router.refresh();setMethod('');setAmount('');setReference('');setFile(null);proof.current=null
  }catch(e){setError(e instanceof Error?e.message:'No se pudo registrar el abono. No repitas el pago.')}
  finally{setBusy(false);lock.current=false}
 }
 if(!methods.length)return <p className="text-amber-300">{admin?'No hay cuentas receptoras activas. Revisa las cuentas de cobro.':'No hay cuentas activas disponibles. Contacta a FIVIP antes de pagar.'}</p>
 return <section className="space-y-3 rounded-xl border border-[#D4AF37]/40 bg-[#181818] p-4"><h2 className="font-bold text-[#D4AF37]">{admin?'Adjuntar comprobante del cliente':'Registrar un abono'}</h2><p className="text-sm text-zinc-300">{admin?'Sube la captura que recibiste del cliente. Quedará pendiente hasta que verifiques y apruebes el ingreso. No vuelvas a registrar un pago ya contabilizado.':'Puedes pagar todo o en partes. Si enviaste una captura, espera su verificación antes de volver a pagar esa parte.'}</p>
 <label className="block text-sm">Forma de pago<select value={methodId} disabled={busy} onChange={e=>{setMethod(e.target.value);setAmount('');setReference('');setFile(null);proof.current=null;setCopied(false)}} className={field+' mt-1'}><option value="">Selecciona una cuenta</option>{methods.filter(m=>m.currency==='USD'||Number(m.rate)>0).map(m=><option key={m.id} value={m.id}>{m.method} · {m.label} · {m.currency}</option>)}</select></label>
 {method&&<><div className="space-y-2 rounded-lg bg-[#242424] p-3 text-sm"><p className="font-bold">{method.label}</p>{method.holder&&<p>Titular: {method.holder}</p>}<p className="whitespace-pre-wrap break-words">{method.details}</p>{method.instructions&&<p className="whitespace-pre-wrap">{method.instructions}</p>}<button type="button" className="text-[#D4AF37] underline" onClick={async()=>{try{await navigator.clipboard.writeText([method.holder,method.details,method.instructions].filter(Boolean).join('\n'));setCopied(true)}catch{setCopied(false)}}}>{copied?'Copiado':'Copiar datos de pago'}</button></div>
 <label className="block text-sm">Monto transferido ({method.currency})<input type="number" min=".01" max="10000000" step=".01" value={amount} disabled={busy} onChange={e=>setAmount(e.target.value)} className={field+' mt-1'} placeholder="0.00"/></label>
 <button type="button" onClick={()=>setAmount(due.toFixed(2))} disabled={busy} className="text-sm text-[#D4AF37]">{admin?'Usar saldo sin comprobante:':'Completar saldo sin comprobante:'} {due.toFixed(2)} {method.currency}</button>
 <label className="block text-sm">Número de operación / referencia<input value={reference} onChange={e=>setReference(e.target.value)} disabled={busy} maxLength={150} className={field+' mt-1'} placeholder="Ej. número de operación Yape"/></label>
 <p className="text-sm font-semibold">Adjunta el capture de este abono</p><CaptureEditor key={methodId} disabled={busy} onChange={f=>{setFile(f);proof.current=null}}/>
 <button type="button" onClick={()=>void send()} disabled={busy||!file||!Number.isFinite(Number(amount))||Number(amount)<=0||reference.trim().length<3} className="min-h-12 w-full rounded-xl bg-[#D4AF37] font-bold text-black disabled:opacity-40">{busy?'Enviando…':admin?'Guardar comprobante':'Enviar comprobante'}</button></>}
 {error&&<p role="alert" className="text-sm text-red-300">{error}</p>}</section>
}
