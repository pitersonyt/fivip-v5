'use client'
import {useState,useRef,useEffect} from 'react'
import {useRouter} from 'next/navigation'
import {createClient} from '@/lib/supabase/client'
type Account={id:string;channel_id:string;method_name:string;account_label:string;receive_enabled:boolean;send_enabled:boolean;favorite_receive:boolean;favorite_send:boolean}
type Request={id:string;origin_id:string;destination_id:string;gross_amount:number|string;destination_amount:number|string;origin_currency:string;destination_currency:string;destination_method:string;status:string;remittance_id:string|null;receipt_sent_at:string|null;receipt_seen_at:string|null;payment_account_id:string|null;payment_proof_path:string|null}
const field='mt-1 w-full rounded-lg border border-zinc-700 bg-[#101010] p-3 text-white'
const primary='w-full rounded-lg bg-[#D4AF37] p-3 font-bold text-black disabled:opacity-40'
const bucket='fivip-customer-receipts'
function defaultAccount(list:Account[],direction:'receive'|'send'){const favorites=list.filter(a=>direction==='receive'?a.favorite_receive:a.favorite_send);return favorites.length===1?favorites[0].id:list.length===1?list[0].id:''}
export default function CustomerRequestProcess({request:r,accounts,accountsError}:{request:Request;accounts:Account[];accountsError:boolean}){
 const router=useRouter(),lock=useRef(false),pathRef=useRef<string|null>(null)
 const receiving=accounts.filter(a=>a.channel_id===r.origin_id&&a.receive_enabled&&(!r.payment_account_id||a.id===r.payment_account_id)),sending=accounts.filter(a=>a.channel_id===r.destination_id&&a.send_enabled)
 const [receive,setReceive]=useState(()=>defaultAccount(receiving,'receive')),[send,setSend]=useState(()=>defaultAccount(sending,'send'))
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[file,setFile]=useState<File|null>(null),[ready,setReady]=useState(false),[message,setMessage]=useState('')
 const [reference,setReference]=useState(''),[payoutRef,setPayoutRef]=useState(''),[fee,setFee]=useState('0')
 const [method,setMethod]=useState(()=>{const m=r.destination_method.toLowerCase();return r.destination_currency==='VES'&&(m.includes('movil')||m.includes('móvil'))?'Pago movil':m.includes('zelle')?'Zelle':m.includes('paypal')?'PayPal':r.destination_currency==='USDT'?'Transferencia USDT':m==='otro'?'Otro':'Transferencia bancaria'})
 const receiveAccount=receiving.find(a=>a.id===receive),sendAccount=sending.find(a=>a.id===send)
 useEffect(()=>{if(r.status!=='PROCESSING')return;let active=true;async function check(){try{const {data,error}=await createClient().rpc('fivip_customer_request_paid_out',{p_id:r.id});if(active&&!error)setReady(data===true)}catch{}}void check();const timer=setInterval(()=>void check(),10000);return()=>{active=false;clearInterval(timer)}},[r.id,r.status])
 async function process(){
  if(lock.current||!receiveAccount||!sendAccount||accountsError)return
  if(r.payment_account_id&&!r.payment_proof_path){setError('Falta el comprobante del cliente.');return}
  if(!window.confirm('¿Confirmas que recibiste realmente '+r.gross_amount+' '+r.origin_currency+' en '+receiveAccount.account_label+'?'))return
  lock.current=true;setBusy(true);setError('')
  try{const {data,error}=await createClient().rpc('fivip_process_customer_request',{p_id:r.id,p_receive_account:receive,p_send_account:send,p_method:method,p_reference:reference.trim()||null,p_paid:String(r.gross_amount),p_confirm:true});if(error||!data){setError(error?.message??'No se pudo registrar el ingreso.');return}setMessage('Ingreso registrado. Realiza la transferencia al beneficiario.');router.refresh()}catch{setError('No se pudo confirmar. Actualiza la bandeja antes de repetir.')}finally{lock.current=false;setBusy(false)}
 }
 async function complete(){
  if(lock.current||ready)return
  if(!/^\d{1,15}(\.\d{1,8})?$/.test(fee)||Number(fee)>100000000000000){setError('Revisa la comisión bancaria.');return}
  if(!window.confirm('¿Confirmas que ya realizaste el pago real de '+r.destination_amount+' '+r.destination_currency+' al beneficiario? Se registrará la salida y cualquier saldo negativo.'))return
  lock.current=true;setBusy(true);setError('')
  try{const {data,error}=await createClient().rpc('fivip_finish_customer_request',{p_id:r.id,p_fee:fee,p_reference:payoutRef.trim()||null,p_confirm:true});if(error||data?.success!==true){setError(error?.message??'No se pudo completar la remesa.');return}setReady(true);setMessage(data.requires_reconciliation?'Salida contabilizada. Saldo negativo: '+data.balance_after+' '+r.destination_currency+'. Pendiente de conciliación.':'Salida contabilizada. Adjunta el comprobante.');router.refresh()}catch{setError('No se pudo confirmar. Actualiza la bandeja.')}finally{lock.current=false;setBusy(false)}
 }
 async function sendProof(){
  if(lock.current||!file||!ready)return
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5242880||file.size<1){setError('Adjunta una imagen JPG, PNG o WEBP de hasta 5 MB.');return}
  if(!window.confirm('¿Esta captura corresponde a esta remesa y no contiene información de otras operaciones?'))return
  lock.current=true;setBusy(true);setError('')
  try{const db=createClient();if(!pathRef.current){const ext=file.type==='image/jpeg'?'jpg':file.type==='image/png'?'png':'webp';const path=r.id+'/'+crypto.randomUUID()+'.'+ext;const upload=await db.storage.from(bucket).upload(path,file,{contentType:file.type,upsert:false});if(upload.error){setError(upload.error.message);return}pathRef.current=path}
   const {error}=await db.rpc('fivip_send_customer_receipt',{p_id:r.id,p_path:pathRef.current});if(error){setError(error.message);return}router.refresh()
  }catch{setError('No se pudo confirmar el envío. Actualiza antes de repetir.')}finally{lock.current=false;setBusy(false)}
 }
 if(r.status==='REJECTED')return null
 if(r.status==='COMPLETED')return <div className="rounded-lg border border-green-700 p-3 text-sm text-green-300"><p className="font-bold">Comprobante enviado al cliente</p><p>{r.receipt_seen_at?'Visto por el cliente':'Pendiente de lectura'}</p>{r.remittance_id&&<a className="mt-2 block underline" href={'/empresa/remesas/historial/gestion/'+r.remittance_id}>Ver remesa registrada</a>}</div>
 if(r.status==='PROCESSING')return <div className="space-y-3 rounded-xl border border-[#D4AF37]/50 p-4"><p className="font-bold text-[#D4AF37]">{ready?'Transferencia completada':'Ingreso confirmado · Realizar envío'}</p><p className="text-sm text-zinc-300">Salida: {r.destination_amount} {r.destination_currency}</p>{!ready?<><details><summary className="cursor-pointer text-sm text-zinc-400">Gasto bancario y referencia de salida (opcional)</summary><label className="mt-2 block text-sm">Comisión real de salida ({r.destination_currency})<input inputMode="decimal" value={fee} onChange={e=>setFee(e.target.value.replace(',','.'))} disabled={busy} className={field}/></label><label className="mt-2 block text-sm">Referencia de transferencia<input value={payoutRef} onChange={e=>setPayoutRef(e.target.value)} maxLength={150} disabled={busy} className={field}/></label></details><p className="text-xs text-zinc-400">Gasto registrado: {fee} {r.destination_currency}. Si no hay saldo suficiente, la cuenta quedará negativa para conciliación.</p><button type="button" disabled={busy} onClick={()=>void complete()} className={primary}>{busy?'Registrando…':'Confirmar transferencia realizada'}</button></>:<><label className="block text-sm">Adjuntar capture<input type="file" accept="image/jpeg,image/png,image/webp" className={field} disabled={busy||Boolean(pathRef.current)} onChange={e=>setFile(e.target.files?.[0]??null)}/></label><button type="button" disabled={!file||busy} onClick={()=>void sendProof()} className={primary}>{busy?'Enviando…':'Enviar comprobante al cliente'}</button></>}{message&&<p role="status" className="text-sm text-green-300">{message}</p>}{error&&<p role="alert" className="text-sm text-red-300">{error}</p>}<a className="block text-xs text-zinc-400 underline" href={'/empresa/remesas/historial/gestion/'+r.remittance_id}>Ver detalle contable</a></div>
 return <div className="space-y-3 rounded-xl border border-[#D4AF37]/50 p-4"><h3 className="font-bold text-[#D4AF37]">Confirmar ingreso</h3><div className="grid grid-cols-2 gap-2 rounded-lg bg-[#242424] p-3 text-sm"><div><p className="text-zinc-400">Ingreso</p><p className="font-bold text-green-300">+{r.gross_amount} {r.origin_currency}</p><p className="text-xs">{receiveAccount?.account_label??'Seleccionar cuenta'}</p></div><div><p className="text-zinc-400">Salida al completar</p><p className="font-bold text-[#D4AF37]">−{r.destination_amount} {r.destination_currency}</p><p className="text-xs">{sendAccount?.account_label??'Seleccionar cuenta'}</p></div></div>
 {(accountsError||!receiving.length||!sending.length)&&<p role="alert" className="text-sm text-amber-300">Configura las cuentas activas de recepción y salida antes de confirmar.</p>}
 <details open={!receiveAccount||!sendAccount?true:undefined}><summary className="cursor-pointer text-sm text-zinc-400">Cambiar cuentas, método o referencia (opcional)</summary>
 <label className="mt-2 block text-sm">Cuenta receptora<select className={field} value={receive} onChange={e=>setReceive(e.target.value)} disabled={busy}><option value="">Seleccionar</option>{receiving.map(a=><option key={a.id} value={a.id}>{a.method_name} · {a.account_label}</option>)}</select></label>
 <label className="mt-2 block text-sm">Cuenta de salida<select className={field} value={send} onChange={e=>setSend(e.target.value)} disabled={busy}><option value="">Seleccionar</option>{sending.map(a=><option key={a.id} value={a.id}>{a.method_name} · {a.account_label}</option>)}</select></label>
 <label className="mt-2 block text-sm">Método de entrega<select className={field} value={method} onChange={e=>setMethod(e.target.value)} disabled={busy}>{['Transferencia bancaria','Pago movil','Zelle','PayPal','Transferencia USDT','Otro'].map(m=><option key={m}>{m}</option>)}</select></label>
 <label className="mt-2 block text-sm">Referencia bancaria (opcional)<input className={field} value={reference} maxLength={150} onChange={e=>setReference(e.target.value)} disabled={busy}/></label></details>
 <button type="button" disabled={busy||accountsError||!receiveAccount||!sendAccount} onClick={()=>void process()} className={primary}>{busy?'Registrando…':'Confirmar dinero recibido'}</button><p className="text-xs text-zinc-400">Confirma solo cuando el dinero esté realmente abonado.</p>{error&&<p role="alert" className="text-sm text-red-300">{error}</p>}</div>
}
