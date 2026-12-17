'use client'
import {useEffect,useRef,useState} from 'react'
import {createClient} from '@/lib/supabase/client'
type Rate={country_code:string;currency_code:string;payment_channel:string;standard_rate:number|string}
type Quote={gross_amount:number;destination_amount:number;commercial_rate:number;agent_commission:number;agent_commission_pct:number}
const names:Record<string,string>={PE:'Perú',CL:'Chile',US:'Estados Unidos',EU:'Europa',MX:'México',CR:'Costa Rica',EC:'Ecuador',AR:'Argentina',PA:'Panamá',CO:'Colombia',VE:'Venezuela'}
const banks=[["0102","Banco de Venezuela"],["0104","Venezolano de Crédito"],["0105","Mercantil"],["0108","Provincial"],["0114","Bancaribe"],["0115","Exterior"],["0128","Banco Caroní"],["0134","Banesco"],["0137","Sofitasa"],["0138","Banco Plaza"],["0146","Bangente"],["0151","BFC - Banco Fondo Común"],["0156","100% Banco"],["0157","DelSur"],["0163","Banco del Tesoro"],["0166","Banco Agrícola de Venezuela"],["0168","Bancrecer"],["0169","R4 (Mi Banco)"],["0171","Banco Activo"],["0172","Bancamiga"],["0173","Banco Internacional de Desarrollo"],["0174","Banplus"],["0175","Banco Digital de los Trabajadores (Bicentenario)"],["0177","BANFANB"],["0178","N58"],["0191","BNC"]]
const key=(r:Rate)=>r.country_code+':'+r.currency_code+':'+r.payment_channel
const money=(n:number)=>Number(n).toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:2})
const field='mt-1 w-full min-w-0 rounded-xl border border-zinc-700 bg-[#101010] px-3 py-3 text-white'
export default function AgentRemittanceForm({rates}:{rates:Rate[];commissionPct:number}){
 const [route,setRoute]=useState(rates.find(r=>key(r)==='PE:PEN:general')?'PE:PEN:general':rates[0]?key(rates[0]):'')
 const [amount,setAmount]=useState(''),[result,setResult]=useState<{key:string;quote?:Quote;error?:string}|null>(null)
 const [open,setOpen]=useState(false),[method,setMethod]=useState('Pago movil'),[name,setName]=useState(''),[bank,setBank]=useState(''),[docType,setDocType]=useState('V'),[document,setDocument]=useState(''),[account,setAccount]=useState('')
 const [busy,setBusy]=useState(false),[error,setError]=useState('');const lock=useRef(false),id=useRef('')
 const rate=rates.find(r=>key(r)===route),currency=rate?.currency_code??'',valid=/^\d+(\.\d{1,2})?$/.test(amount)&&Number(amount)>0&&Number(amount)<=10000000000&&!!rate
 const quoteKey=JSON.stringify([route,amount])
 const q=valid&&result?.key===quoteKey?result.quote:undefined
 useEffect(()=>{if(!valid)return;let active=true;const timer=setTimeout(async()=>{try{const {data,error}=await createClient().rpc('fivip_agent_customer_quote',{p_route:route,p_amount:amount});if(active)setResult(error||!data?{key:quoteKey,error:error?.message??'No hay cotización disponible'}:{key:quoteKey,quote:data as Quote})}catch{if(active)setResult({key:quoteKey,error:'No se pudo cotizar'})}},300);return()=>{active=false;clearTimeout(timer)}},[quoteKey,valid])
 async function submit(e:React.FormEvent<HTMLFormElement>){e.preventDefault();if(!q||lock.current)return;lock.current=true;setBusy(true);setError('');id.current||=crypto.randomUUID()
 try{const b=banks.find(x=>x[0]===bank);if(!b)throw Error('Selecciona el banco');const {data,error}=await createClient().rpc('fivip_prepare_agent_payment',{p_id:id.current,p_route:route,p_amount:amount,p_gross:q.gross_amount,p_payout:q.destination_amount,p_name:name.trim(),p_method:method,p_bank:b.join(' - '),p_document:docType+'-'+document,p_account:account});if(error||!data)throw Error(error?.message??'No se pudo preparar');window.location.assign('/agente/remesas?solicitud='+encodeURIComponent(String(data))+'#remesa-'+data)}catch(e){setError(e instanceof Error?e.message:'No se pudo preparar la remesa');setBusy(false);lock.current=false}}
 function reset(){setOpen(false);setResult(null);setError('');id.current=''}
 return <section className="space-y-4">
 <h2 className="text-lg font-bold text-[#D4AF37]">Cotizar remesa</h2>
 <fieldset disabled={busy} className="space-y-3">
 <div className="grid grid-cols-2 gap-3"><label className="block text-sm">Envías desde<select className={field} value={route} onChange={e=>{setRoute(e.target.value);setAmount('');reset()}}>{rates.map(r=><option key={key(r)} value={key(r)}>{r.payment_channel==='paypal'?'PayPal':r.currency_code==='USDT'?'USDT':(names[r.country_code]??r.country_code)+' · '+r.currency_code}</option>)}</select></label><div className="text-sm">Reciben en<div className={field}>Venezuela · VES</div></div></div>
 <label className="block text-sm">Monto enviado ({currency})<input className={field+' text-2xl font-bold'} inputMode="decimal" value={amount} onChange={e=>{setAmount(e.target.value.replace(',','.'));reset()}} placeholder="0.00"/></label>
 </fieldset>
 {valid&&!q&&<p className="text-sm text-amber-300">{result?.key===quoteKey?result.error:'Calculando cotización…'}</p>}
 <div className="rounded-xl border border-[#D4AF37]/30 bg-[#292216] p-4"><p className="text-xs text-zinc-400">Tasa STANDARD: {q?.commercial_rate??'—'}</p><p className="mt-2 text-sm">Beneficiario recibe</p><p className="break-words text-3xl font-bold text-[#D4AF37]">Bs. {q?money(q.destination_amount):'—'}</p></div>
 <div className="flex items-center justify-between rounded-xl border border-zinc-700 p-3"><span className="text-sm">Tu comisión {q?'('+q.agent_commission_pct+'%)':''}</span><strong className="text-green-300">{q?money(q.agent_commission):'—'} {currency}</strong></div>
 <div className="rounded-xl border border-[#D4AF37]/40 bg-[#242424] p-4"><p className="text-sm text-zinc-300">Total a pagar a FIVIP (pago completo)</p><p className="text-2xl font-bold text-[#D4AF37]">{q?money(q.gross_amount):'—'} {currency}</p><p className="mt-2 text-xs text-green-300">La comisión se acredita al completar la remesa.</p></div>
 <p className="text-sm text-zinc-300">Pago completo y comprobante obligatorios. No se aceptan pagos parciales ni remesas a crédito.</p>
 {!open&&<button type="button" disabled={!q||busy} onClick={()=>setOpen(true)} className="w-full rounded-xl bg-[#D4AF37] p-3 font-bold text-black disabled:opacity-40">Continuar envío →</button>}
 {open&&q&&<form onSubmit={submit} className="space-y-3 rounded-xl border border-[#D4AF37]/40 p-4"><h3 className="font-bold text-[#D4AF37]">Datos del beneficiario</h3><fieldset disabled={busy} className="space-y-3">
 <label className="block text-sm">Nombre completo del titular<input required minLength={3} maxLength={150} className={field} value={name} onChange={e=>setName(e.target.value)}/></label>
 <label className="block text-sm">Método de recepción<select className={field} value={method} onChange={e=>{setMethod(e.target.value);setAccount('')}}><option value="Pago movil">Pago Móvil</option><option>Transferencia bancaria</option></select></label>
 <label className="block text-sm">Banco<select required className={field} value={bank} onChange={e=>setBank(e.target.value)}><option value="">Selecciona un banco</option>{banks.map(b=><option key={b[0]} value={b[0]}>{b.join(' - ')}</option>)}</select></label>
 <div className="grid grid-cols-[90px_1fr] gap-2"><label className="text-sm">Tipo<select className={field} value={docType} onChange={e=>setDocType(e.target.value)}>{['V','E','J','P','G'].map(x=><option key={x}>{x}</option>)}</select></label><label className="text-sm">Documento<input required pattern="[0-9]{3,15}" inputMode="numeric" className={field} value={document} onChange={e=>setDocument(e.target.value)}/></label></div>
 <label className="block text-sm">{method==='Pago movil'?'Celular afiliado (04XXXXXXXXX)':'Número de cuenta (20 dígitos)'}<input required className={field} inputMode="numeric" pattern={method==='Pago movil'?'04[0-9]{9}':'[0-9]{20}'} value={account} onChange={e=>setAccount(e.target.value)}/></label>
 <button disabled={busy} className="w-full rounded-xl bg-[#D4AF37] p-3 font-bold text-black disabled:opacity-40">{busy?'Preparando…':'Continuar al pago →'}</button></fieldset>{error&&<p role="alert" className="text-sm text-red-300">{error}</p>}</form>}
 </section>
}
