'use client'
import {useState,useRef,useEffect} from 'react'
import {useRouter} from 'next/navigation'
import {createClient} from '@/lib/supabase/client'
type Account={id:string;channel_id:string;method_name:string;account_label:string;receive_enabled:boolean;send_enabled:boolean}
type Request={id:string;origin_id:string;destination_id:string;gross_amount:number|string;origin_currency:string;destination_currency:string;destination_method:string;status:string;remittance_id:string|null;receipt_sent_at:string|null;receipt_seen_at:string|null}
const field='mt-1 w-full rounded-lg border border-zinc-700 bg-[#101010] p-3 text-white'
const bucket='fivip-customer-receipts'
export default function CustomerRequestProcess({request:r,accounts,accountsError}:{request:Request;accounts:Account[];accountsError:boolean}){
 const router=useRouter(),lock=useRef(false),pathRef=useRef<string|null>(null)
 const receiving=accounts.filter(a=>a.channel_id===r.origin_id&&a.receive_enabled),sending=accounts.filter(a=>a.channel_id===r.destination_id&&a.send_enabled)
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[file,setFile]=useState<File|null>(null),[ready,setReady]=useState(false)
 const [method,setMethod]=useState(r.destination_currency==='VES'?(r.destination_method.toLowerCase().includes('movil')||r.destination_method.toLowerCase().includes('móvil')?'Pago movil':'Transferencia bancaria'):r.destination_method.toLowerCase()==='zelle'?'Zelle':r.destination_method.toLowerCase()==='paypal'?'PayPal':r.destination_currency==='USDT'?'Transferencia USDT':'Transferencia bancaria')
 useEffect(()=>{if(r.status!=='PROCESSING')return;let active=true;async function check(){const {data}=await createClient().rpc('fivip_customer_request_paid_out',{p_id:r.id});if(active)setReady(data===true)}void check();const timer=setInterval(()=>void check(),10000);return()=>{active=false;clearInterval(timer)}},[r.id,r.status])
 async function process(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();if(lock.current)return;const f=new FormData(e.currentTarget)
  if(f.get('confirm')!=='on'||String(f.get('paid')??'').trim()===''){setError('Confirma el depósito bancario real.');return}
  lock.current=true;setBusy(true);setError('')
  try{const {data,error}=await createClient().rpc('fivip_process_customer_request',{p_id:r.id,p_receive_account:String(f.get('receive')),p_send_account:String(f.get('send')),p_method:method,p_reference:String(f.get('reference')),p_paid:String(f.get('paid')),p_confirm:true});if(error||!data){setError(error?.message??'No se pudo registrar la operación.');return}router.push('/empresa/remesas/historial/gestion/'+String(data));router.refresh()}catch{setError('No se pudo confirmar. Actualiza la bandeja antes de volver a procesar.')}finally{lock.current=false;setBusy(false)}
 }
 async function sendProof(){
  if(lock.current||!file||!ready)return
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5242880||file.size<1){setError('Adjunta una imagen JPG, PNG o WEBP de hasta 5 MB.');return}
  if(!window.confirm('¿Confirmas que esta captura pertenece a esta remesa y no contiene información de otras operaciones?'))return
  lock.current=true;setBusy(true);setError('')
  try{const db=createClient();if(!pathRef.current){const ext=file.type==='image/jpeg'?'jpg':file.type==='image/png'?'png':'webp';const path=r.id+'/'+crypto.randomUUID()+'.'+ext;const upload=await db.storage.from(bucket).upload(path,file,{contentType:file.type,upsert:false});if(upload.error){setError(upload.error.message);return}pathRef.current=path}
   const {error}=await db.rpc('fivip_send_customer_receipt',{p_id:r.id,p_path:pathRef.current});if(error){setError(error.message);return}router.refresh()
  }catch{setError('No se pudo confirmar el envío. Actualiza antes de repetir.')}finally{lock.current=false;setBusy(false)}
 }
 if(r.status==='REJECTED')return null
 if(r.status==='COMPLETED')return <div className="rounded-lg border border-green-700 p-3 text-sm text-green-300"><p className="font-bold">Comprobante enviado al cliente</p><p>{r.receipt_seen_at?'Visto por el cliente':'Pendiente de lectura'}</p>{r.remittance_id&&<a className="mt-2 block underline" href={'/empresa/remesas/historial/gestion/'+r.remittance_id}>Ver remesa registrada</a>}</div>
 if(r.status==='PROCESSING')return <div className="space-y-3 rounded-xl border border-[#D4AF37]/50 p-4"><p className="font-bold text-[#D4AF37]">Remesa registrada · Procesar envío</p><a className="block rounded-lg bg-[#D4AF37] p-3 text-center font-bold text-black" href={'/empresa/remesas/historial/gestion/'+r.remittance_id}>Abrir operación y completar transferencia</a>{ready?<><label className="block text-sm">Adjuntar captura del pago al beneficiario<input type="file" accept="image/jpeg,image/png,image/webp" className={field} disabled={busy||Boolean(pathRef.current)} onChange={e=>setFile(e.target.files?.[0]??null)}/></label><p className="text-xs text-zinc-400">JPG, PNG o WEBP. Máximo 5 MB. Solo la verá este cliente y la administración autorizada.</p><button type="button" disabled={!file||busy} onClick={()=>void sendProof()} className="w-full rounded-lg bg-[#D4AF37] p-3 font-bold text-black disabled:opacity-40">{busy?'Enviando…':'Enviar comprobante al cliente'}</button></>:<p className="text-sm text-zinc-300">Completa primero la remesa central. El envío del comprobante se habilitará al comprobar la salida bancaria.</p>}{error&&<p role="alert" className="text-sm text-red-300">{error}</p>}</div>
 if(!open)return <button type="button" onClick={()=>setOpen(true)} className="w-full rounded-lg bg-[#D4AF37] p-3 font-bold text-black">Verificar pago y procesar remesa</button>
 return <form onSubmit={process} className="space-y-3 rounded-xl border border-[#D4AF37]/50 p-4"><h3 className="font-bold text-[#D4AF37]">Registrar depósito verificado</h3><p className="text-sm text-zinc-300">Monto esperado: {r.gross_amount} {r.origin_currency}. Verifica que el dinero esté realmente abonado en tu cuenta antes de confirmar.</p>{(accountsError||!receiving.length||!sending.length)&&<p className="text-sm text-amber-300">Faltan cuentas activas de recepción o salida. Configúralas antes de registrar.</p>}
 <fieldset disabled={busy} className="space-y-3">
 <label className="block text-sm">Cuenta receptora<select name="receive" className={field} required><option value="">Seleccionar</option>{receiving.map(a=><option key={a.id} value={a.id}>{a.method_name} · {a.account_label}</option>)}</select></label>
 <label className="block text-sm">Cuenta de salida<select name="send" className={field} required><option value="">Seleccionar</option>{sending.map(a=><option key={a.id} value={a.id}>{a.method_name} · {a.account_label}</option>)}</select></label>
 <label className="block text-sm">Método de entrega<select className={field} value={method} onChange={e=>setMethod(e.target.value)} required>{['Transferencia bancaria','Pago movil','Zelle','PayPal','Transferencia USDT','Otro'].map(m=><option key={m}>{m}</option>)}</select></label>
 <label className="block text-sm">Monto realmente recibido ({r.origin_currency})<input name="paid" type="number" min="0.01" step="any" className={field} required/></label>
 <label className="block text-sm">Referencia bancaria del depósito<input name="reference" className={field} minLength={3} maxLength={150} required/></label>
 <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="confirm" required/>Confirmo que comprobé el depósito real en el banco.</label>
 <button type="submit" disabled={busy||accountsError||!receiving.length||!sending.length} className="w-full rounded-lg bg-[#D4AF37] p-3 font-bold text-black disabled:opacity-40">{busy?'Registrando…':'Registrar pago y abrir operación'}</button>
 </fieldset>{error&&<p role="alert" className="text-sm text-red-300">{error}</p>}</form>
}
