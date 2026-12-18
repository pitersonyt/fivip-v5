'use client'
import {useEffect,useRef,useState} from 'react'
import {ArrowLeftRight} from 'lucide-react'
import {createClient} from '@/lib/supabase/client'
import {BeneficiaryFields,channelName as name,field,fresh,methods,pack,unpack,saveBeneficiary,type BeneficiaryData,type SavedBeneficiary} from '@/components/agent-beneficiaries'
export type Channel={id:string;country_code:string;currency_code:string;channel_code:string;display_name:string;can_send:boolean;can_receive:boolean}
type Quote={gross_amount:number;destination_amount:number;commercial_rate:number;agent_commission:number;agent_commission_pct:number;published_at:string;origin_currency:string;destination_currency:string}
const dec=(c:string)=>['CLP','COP'].includes(c)?0:2
const money=(n:number,c:string)=>Number(n).toLocaleString('es-PE',{minimumFractionDigits:dec(c),maximumFractionDigits:dec(c)})
function Beneficiary({o,d,amount,mode,q}:{o:Channel;d:Channel;amount:string;mode:string;q:Quote}){
 const [draft,setDraft]=useState<BeneficiaryData>(()=>fresh(d)),[saved,setSaved]=useState<SavedBeneficiary[]>([]),[selected,setSelected]=useState(''),[save,setSave]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[loadError,setLoadError]=useState(false)
 const lock=useRef(false),id=useRef('')
 useEffect(()=>{let live=true;async function load(){try{const {data,error}=await createClient().from('fivip_agent_beneficiaries').select('id,destination_id,alias,holder,method,fields').eq('destination_id',d.id).order('updated_at',{ascending:false});if(!live)return;if(error)throw error;setSaved((data??[]) as SavedBeneficiary[])}catch{if(live)setLoadError(true)}}void load();return()=>{live=false}},[d.id])
 function choose(v:string){const b=saved.find(x=>x.id===v);setSelected(v);setDraft(b?unpack(b,d):fresh(d));setSave(false);setError('')}
 async function submit(e:React.FormEvent<HTMLFormElement>){e.preventDefault();if(lock.current)return;lock.current=true;setBusy(true);setError('');id.current||=crypto.randomUUID()
 try{
 if(save)await saveBeneficiary(null,d,draft)
 const {data,error}=await createClient().rpc('fivip_prepare_agent_international',{p_id:id.current,p_origin:o.id,p_destination:d.id,p_amount:amount,p_mode:mode,p_gross:q.gross_amount,p_payout:q.destination_amount,p_published_at:q.published_at,p_name:draft.holder.trim(),p_method:draft.method,p_fields:pack(draft,d)})
 if(error||!data)throw Error(error?.message??'No se pudo preparar la remesa')
 window.location.assign('/agente/remesas?solicitud='+encodeURIComponent(String(data))+'#remesa-'+data)
 }catch(e){setError(e instanceof Error?e.message:'No se pudo preparar');setBusy(false);lock.current=false}}
 return <form onSubmit={submit} className="space-y-3 rounded-xl border border-[#D4AF37]/40 p-4"><h3 className="font-bold text-[#D4AF37]">Datos del beneficiario · {name(d)}</h3><fieldset disabled={busy} className="space-y-3">
 {loadError&&<p className="text-xs text-amber-300">No se pudo cargar la agenda. Puedes ingresar los datos manualmente.</p>}
 {!!saved.length&&<label className="block text-sm">Beneficiario guardado<select className={field} value={selected} onChange={e=>choose(e.target.value)}><option value="">Nuevo beneficiario / otra cuenta</option>{saved.filter(b=>methods(d).includes(b.method)).map(b=><option key={b.id} value={b.id}>{b.alias||b.holder} · {b.method} · •••{(b.fields.account||b.fields.phone||b.fields.email||'').slice(-4)}</option>)}</select></label>}
 <BeneficiaryFields d={d} value={draft} onChange={setDraft}/>
 <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={save} onChange={e=>setSave(e.target.checked)}/>Guardar estos datos en mi agenda</label>
 {save&&<label className="block text-sm">Alias (opcional)<input className={field} value={draft.alias} maxLength={80} onChange={e=>setDraft({...draft,alias:e.target.value})}/></label>}
 <p className="text-xs text-zinc-400">Verifica el titular y la cuenta antes de continuar. Puedes administrar tus contactos desde Mi perfil.</p>
 <button disabled={busy} className="w-full rounded-xl bg-[#D4AF37] p-3 font-bold text-black disabled:opacity-40">{busy?'Preparando…':'Continuar al pago →'}</button></fieldset>{error&&<p role="alert" className="text-sm text-red-300">{error}</p>}</form>
}
export default function AgentRemittanceForm({channels,quoteOnly=false}:{channels:Channel[];quoteOnly?:boolean}){
 const origins=channels.filter(c=>c.can_send&&channels.some(d=>d.can_receive&&d.id!==c.id))
 const first=origins.find(c=>c.country_code==='PE')??origins[0]
 const [origin,setOrigin]=useState(first?.id??''),[destination,setDestination]=useState((channels.find(c=>c.can_receive&&c.country_code==='VE'&&c.id!==first?.id)??channels.find(c=>c.can_receive&&c.id!==first?.id))?.id??'')
 const [mode,setMode]=useState<'send'|'receive'>('send'),[amount,setAmount]=useState(''),[open,setOpen]=useState(false)
 const o=origins.find(c=>c.id===origin),destinations=channels.filter(c=>c.can_receive&&c.id!==origin),d=destinations.find(c=>c.id===destination)
 const decimals=dec((mode==='send'?o:d)?.currency_code??'')
 const valid=!!o&&!!d&&/^\d+(?:\.\d+)?$/.test(amount)&&Number(amount)>0&&Number(amount)<=10000000000&&(amount.split('.')[1]?.length??0)<=decimals
 const key=JSON.stringify([origin,destination,amount,mode])
 const [result,setResult]=useState<{key:string;quote?:Quote;error?:string}|null>(null)
 useEffect(()=>{if(!valid)return;let live=true;const timer=setTimeout(async()=>{try{const [p_origin,p_destination,p_amount,p_mode]=JSON.parse(key);const {data,error}=await createClient().rpc('fivip_agent_international_quote',{p_origin,p_destination,p_amount,p_mode});if(live)setResult(error||!data?{key,error:'Ruta o monto no disponible. Consulta con FIVIP.'}:{key,quote:data as Quote})}catch{if(live)setResult({key,error:'No se pudo cotizar'})}},300);return()=>{live=false;clearTimeout(timer)}},[valid,key])
 const q=valid&&result?.key===key?result.quote:undefined
 const reset=()=>{setAmount('');setOpen(false)}
 function changeOrigin(v:string){setOrigin(v);if(v===destination)setDestination((channels.find(c=>c.can_receive&&c.id!==v&&c.country_code==='VE')??channels.find(c=>c.can_receive&&c.id!==v))?.id??'');reset()}
 if(!origins.length)return <p>No hay rutas disponibles.</p>
 return <section className="space-y-4"><h2 className="text-lg font-bold text-[#D4AF37]">Cotizador internacional</h2>
 <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-2"><label className="min-w-0 text-sm">Envías desde<select className={field} value={origin} onChange={e=>changeOrigin(e.target.value)}>{origins.map(c=><option key={c.id} value={c.id}>{name(c)}</option>)}</select></label><button type="button" aria-label="Invertir ruta" disabled={!o?.can_receive||!d?.can_send} onClick={()=>{if(o&&d){setOrigin(d.id);setDestination(o.id);reset()}}} className="mb-1 rounded-lg border border-zinc-700 p-3 text-[#D4AF37] disabled:opacity-30"><ArrowLeftRight size={18}/></button><label className="min-w-0 text-sm">Reciben en<select className={field} value={destination} onChange={e=>{setDestination(e.target.value);reset()}}>{destinations.map(c=><option key={c.id} value={c.id}>{name(c)}</option>)}</select></label></div>
 <div className="grid grid-cols-2 gap-2">{(['send','receive'] as const).map(m=><button key={m} type="button" aria-pressed={mode===m} onClick={()=>{setMode(m);reset()}} className={'rounded-xl border p-3 text-sm font-bold '+(mode===m?'bg-[#D4AF37] text-black border-[#D4AF37]':'border-zinc-700')}>{m==='send'?'¿Cuánto envías?':'¿Cuánto debe recibir?'}</button>)}</div>
 <label className="block text-sm">{mode==='send'?'Monto enviado':'Monto a recibir'} ({(mode==='send'?o:d)?.currency_code})<input className={field+' text-2xl font-bold'} inputMode={decimals?'decimal':'numeric'} value={amount} onChange={e=>{setAmount(e.target.value.replace(',','.'));setOpen(false)}} placeholder="0.00"/></label>
 {valid&&!q&&<p className="text-sm text-amber-300">{result?.key===key?result.error:'Calculando cotización…'}</p>}
 <div className="rounded-xl border border-[#D4AF37]/30 bg-[#292216] p-4"><p className="text-xs text-zinc-400">Tasa comercial: {q?'1 '+q.origin_currency+' = '+Number(q.commercial_rate).toLocaleString('es-PE',{maximumFractionDigits:12})+' '+q.destination_currency:'—'}</p><p className="mt-2 text-sm">Beneficiario recibe</p><p className="text-3xl font-bold text-[#D4AF37] break-words">{q?money(q.destination_amount,q.destination_currency):'—'} {d?.currency_code}</p></div>
 <div className="flex items-center justify-between rounded-xl border border-zinc-700 p-3"><span className="text-sm">Tu comisión {q?'('+q.agent_commission_pct+'%)':''}</span><strong className="text-green-300">{q?money(q.agent_commission,q.origin_currency):'—'} {o?.currency_code}</strong></div>
 <div className="rounded-xl bg-[#242424] p-4"><p className="text-sm">Total a pagar a FIVIP</p><p className="text-2xl font-bold text-[#D4AF37]">{q?money(q.gross_amount,q.origin_currency):'—'} {o?.currency_code}</p><p className="text-xs text-zinc-400">Comisión convertida a USDT al completar la remesa.</p></div>
 {!quoteOnly&&<><p className="text-sm text-zinc-300">Pago completo y comprobante obligatorios.</p>{!open&&<button type="button" disabled={!q} onClick={()=>setOpen(true)} className="w-full rounded-xl bg-[#D4AF37] p-3 font-bold text-black disabled:opacity-40">Continuar envío →</button>}{open&&q&&o&&d&&<Beneficiary key={key+q.published_at} o={o} d={d} q={q} amount={amount} mode={mode}/>}</>}
 </section>
}
