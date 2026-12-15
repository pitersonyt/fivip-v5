'use client'
import { useState, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'
type Agent={id:string,display_name:string}
type Account={id:string,channel_id:string,account_label:string,currency:string}
type Term={agent_id:string,currency_code:string,fee_pct:number}
const field='w-full rounded-lg border border-zinc-700 bg-[#101010] p-3 text-white'
async function compress(file:File):Promise<Blob>{
 if(!file.type.startsWith('image/')||file.size>20*1024*1024) throw Error('Selecciona una imagen de hasta 20 MB')
 const img=await createImageBitmap(file)
 try{
  for(const width of [1600,1400,1200,1000]){
   const scale=Math.min(1,width/Math.max(img.width,img.height))
   const canvas=document.createElement('canvas')
   canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale))
   const ctx=canvas.getContext('2d');if(!ctx)throw Error('No se pudo procesar el capture')
   ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height)
   for(const q of [.85,.7,.55]){
    const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/webp',q))
    if(blob?.type==='image/webp'&&blob.size<=150*1024)return blob
    if(width===1000&&q===.55&&blob?.type==='image/webp'&&blob.size<=512*1024)return blob
   }
  }
  throw Error('No se pudo comprimir el capture. Recorta la imagen y vuelve a intentar.')
 }finally{img.close()}
}
export default function ReceiptForm({company,agents,accounts,terms,admin,channels}:{company:string,agents:Agent[],accounts:Account[],terms:Term[],admin:boolean,channels:{id:string,currency:string}[]}){
 const [agent,setAgent]=useState(agents[0]?.id??'')
 const [currency,setCurrency]=useState(channels[0]?.currency??'USD')
 const defaultFee=(a:string,c:string)=>String(terms.find(t=>t.agent_id===a&&t.currency_code===c)?.fee_pct??(c==='USD'?5:''))
 const [fee,setFee]=useState(defaultFee(agent,currency))
 const [amount,setAmount]=useState(''),[sender,setSender]=useState(''),[rate,setRate]=useState('')
 const [reference,setReference]=useState(''),[account,setAccount]=useState('')
 const [file,setFile]=useState<File|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 const request=useRef(''), uploaded=useRef(''), submitted=useRef(false)
 const filtered=accounts.filter(a=>a.currency===currency)
 const selected=filtered.find(a=>a.id===account)??filtered[0]
 const channel=admin?selected?.channel_id:channels.find(c=>c.currency===currency)?.id
 const gross=Number(amount), charge=Math.round(gross*Number(fee)*100/100)/100
 const net=gross-charge
 async function submit(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();if(busy||submitted.current)return
  if(!agent||!channel||!Number.isFinite(gross)||gross<=0||sender.trim().length<2||(!admin&&!file)|| (admin&&(!selected||fee===''||!Number.isFinite(Number(fee))||Number(fee)<0||Number(fee)>=100||(currency==='EUR'&&(!Number.isFinite(Number(rate))||Number(rate)<=0))))){setError('Completa los datos requeridos');return}
  setBusy(true);setError('')
  try{
   const db=createClient()
   if(!request.current)request.current=crypto.randomUUID()
   let path:string|null=null
   if(file){
    path=company+'/'+agent+'/'+request.current+'.webp'
    if(uploaded.current!==path){
     const blob=await compress(file)
     const {error:uploadError}=await db.storage.from('fivip-agent-proofs').upload(path,blob,{contentType:'image/webp',upsert:false})
     if(uploadError)throw Error(uploadError.message)
     uploaded.current=path
    }
   }
   const {error:rpcError}=await db.rpc('fivip_submit_agent_receipt_v2',{
    p_request_id:request.current,p_agent_id:agent,p_channel_id:channel,p_amount:gross,
    p_reference:reference.trim()||null,p_sender_name:sender.trim(),p_proof_path:path,
    p_account_id:admin?selected?.id:null,p_fee_pct:admin?Number(fee):null,p_conversion_rate:admin?(currency==='USD'?1:Number(rate)):null
   })
   if(rpcError)throw Error(rpcError.message)
   submitted.current=true
   window.location.assign(admin?'/empresa/billeteras?resultado=Recepcion%20acreditada':'/agente/billetera?resultado=Solicitud%20registrada')
  }catch(err){setError(err instanceof Error?err.message:'No se pudo registrar');setBusy(false)}
 }
 return <form onSubmit={submit} className="space-y-3"><fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
 {admin&&<label>Agente<select className={field} value={agent} onChange={e=>{setAgent(e.target.value);setFee(defaultFee(e.target.value,currency));request.current='';uploaded.current=''}} required>{agents.map(a=><option key={a.id} value={a.id}>{a.display_name}</option>)}</select></label>}
 <label>Tipo de recepción<select className={field} value={currency} onChange={e=>{setCurrency(e.target.value);setFee(defaultFee(agent,e.target.value));setAccount('');setRate('')}}>{Array.from(new Set(channels.map(c=>c.currency))).map(c=><option key={c} value={c}>{c==='USD'?'Zelle USD':'Euros → USDT'}</option>)}</select></label>
 <label>Monto recibido ({currency})<input className={field} required type="number" min=".01" step=".01" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
 <label>Comisión por recepción (%)<input className={field} required={admin} type="number" min="0" max="99.9999" step=".0001" value={fee} readOnly={!admin} placeholder="Por definir" onChange={e=>setFee(e.target.value)}/></label>
 <label className="sm:col-span-2">Nombre del titular que envía<input className={field} required minLength={2} maxLength={150} value={sender} onChange={e=>setSender(e.target.value)}/></label>
 {admin&&currency==='EUR'&&<label>Tasa USDT por euro<input className={field} type="number" required min=".0000000001" max="100" step=".0000000001" value={rate} onChange={e=>setRate(e.target.value)}/></label>}
 {admin&&<label>Cuenta receptora<select className={field} required value={selected?.id??''} onChange={e=>setAccount(e.target.value)}>{filtered.map(a=><option key={a.id} value={a.id}>{a.account_label}</option>)}</select></label>}
 <label className="sm:col-span-2">Capture del pago ({admin?'opcional':'obligatorio'})<input className={field} type="file" accept="image/*" required={!admin} onChange={e=>{setFile(e.target.files?.[0]??null);request.current='';uploaded.current=''}}/></label>
 <details className="sm:col-span-2"><summary>Referencia bancaria opcional</summary><input className={field} maxLength={150} value={reference} onChange={e=>setReference(e.target.value)}/></details>
 </fieldset>{fee!==''&&gross>0&&<div className="grid grid-cols-2 gap-2 rounded-xl bg-zinc-800 p-3"><p>Comisión<br/><strong>{charge.toFixed(2)} {currency}</strong></p><p>Saldo estimado<br/><strong className="text-green-400">{currency==='USD'?net.toFixed(2)+' USD':admin&&Number(rate)>0?(net*Number(rate)).toFixed(2)+' USDT':'Pendiente de tasa'}</strong></p></div>}
 {error&&<p role="alert" className="text-red-400">{error}</p>}
 <button disabled={busy||!channel} className="w-full rounded-lg bg-[#D4AF37] p-3 font-bold text-black disabled:opacity-50">{busy?'Procesando…':admin?'Registrar y acreditar':'Enviar solicitud'}</button></form>
}
