'use client'
import { useEffect,useState } from 'react'
import PlanComparison,{type Comparison} from '@/components/cliente/plan-comparison'
import CustomerRequestForm from '@/components/cliente/request-form'
import { ArrowLeftRight } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
export type CustomerChannel={id:string;country_code:string;currency_code:string;channel_code:string;display_name:string;can_send:boolean|null;can_receive:boolean|null}
type Quote={gross_amount:number;destination_amount:number;origin_currency:string;destination_currency:string;commercial_rate:number;plan_code:string;published_at:string}
const countries:Record<string,string>={PE:'Perú',CL:'Chile',VE:'Venezuela',CO:'Colombia',US:'Estados Unidos',EU:'Europa',AR:'Argentina',MX:'México',CR:'Costa Rica',EC:'Ecuador',PA:'Panamá',ZZ:'Internacional'}
const name=(c:CustomerChannel)=>c.channel_code==='zelle'?'USD - Zelle':c.channel_code==='paypal'?'USD - PayPal':c.currency_code==='USDT'?'USDT':(countries[c.country_code]??c.country_code)+' - '+c.currency_code+(c.channel_code!=='general'?' · '+c.channel_code:'')
const decimals=(code:string)=>['CLP','COP'].includes(code)?0:2
const money=(n:number,code:string)=>Number(n).toLocaleString('es-PE',{minimumFractionDigits:decimals(code),maximumFractionDigits:decimals(code)})
const field='mt-2 w-full min-w-0 min-h-12 rounded-xl border border-zinc-700 bg-[#101010] px-3 py-3 text-sm text-white outline-none focus:border-[#D4AF37]'
export function CustomerRateCalculator({channels,plan}:{channels:CustomerChannel[];plan:string}){
 const origins=channels.filter(c=>c.can_send===true&&channels.some(d=>d.can_receive===true&&d.id!==c.id))
 const first=origins.find(c=>c.country_code==='PE')??origins[0]
 const [origin,setOrigin]=useState(first?.id??'')
 const [destination,setDestination]=useState(()=> (channels.find(c=>c.country_code==='VE'&&c.can_receive&&c.id!==first?.id)??channels.find(c=>c.can_receive&&c.id!==first?.id))?.id??'')
 const [mode,setMode]=useState<'send'|'receive'>('send')
 const [amount,setAmount]=useState('')
 const o=origins.find(c=>c.id===origin)
 const destinations=channels.filter(c=>c.can_receive===true&&c.id!==origin)
 const d=destinations.find(c=>c.id===destination)
 const inputDecimals=decimals((mode==='send'?o:d)?.currency_code??'')
 const valid=Boolean(o&&d)&&/^\d+(?:\.\d+)?$/.test(amount)&&Number(amount)>0&&Number(amount)<=10000000000&&(amount.split('.')[1]?.length??0)<=inputDecimals
 const key=JSON.stringify([origin,destination,amount,mode])
 const [result,setResult]=useState<{key:string;quote?:Quote;comparison?:Comparison;error?:string}|null>(null)
 useEffect(()=>{
   if(!valid)return
   let active=true
   const timer=setTimeout(async()=>{try{
    const [p_origin,p_destination,p_amount,p_mode]=JSON.parse(key) as [string,string,string,string]
    const db=createClient(),args={p_origin,p_destination,p_amount,p_mode}
    const [{data,error},compare]=await Promise.all([db.rpc('fivip_customer_remittance',args),db.rpc('fivip_customer_plan_comparison',args).then(r=>r,()=>null)])
    if(active){
     if(error||!data){setResult({key,error:'Esta ruta o monto no está disponible. Consulta con FIVIP.'});return}
     const quote=data as Quote,c=compare?.error?null:compare?.data as Comparison|null|undefined
     const own=c&&(quote.plan_code==='PREMIUM'?c.premium:c.standard)
     const validComparison=own&&c&&own.published_at===quote.published_at&&Number(own.gross_amount)===Number(quote.gross_amount)&&Number(own.destination_amount)===Number(quote.destination_amount)&&Number(own.commercial_rate)===Number(quote.commercial_rate)
     setResult({key,quote,comparison:validComparison?c:undefined})
    }
   }catch{if(active)setResult({key,error:'No se pudo cotizar. Inténtalo nuevamente.'})}},350)
   return()=>{active=false;clearTimeout(timer)}
 },[key,valid])
 const current=valid&&result?.key===key?result:null
 const q=current?.quote
 const changeOrigin=(id:string)=>{setOrigin(id);if(id===destination||!channels.some(c=>c.id===destination&&c.can_receive)){setDestination((channels.find(c=>c.can_receive&&c.id!==id&&c.country_code==='VE')??channels.find(c=>c.can_receive&&c.id!==id))?.id??'')}setAmount('')}
 const support='https://wa.me/51903471428?text='+encodeURIComponent('Hola FIVIP, quisiera confirmar una remesa.'+(q&&o&&d?' Origen: '+name(o)+'. Destino: '+name(d)+'. Envío estimado: '+money(q.gross_amount,q.origin_currency)+' '+q.origin_currency+'. Recibe: '+money(q.destination_amount,q.destination_currency)+' '+q.destination_currency+'.':''))
 if(!origins.length)return <p className="rounded-xl border border-zinc-700 p-5">No hay rutas disponibles en este momento.</p>
 return <div className="grid min-w-0 items-start gap-3 lg:grid-cols-2">
 <section className="min-w-0 space-y-4 rounded-2xl border border-zinc-800 bg-[#181818] p-4 sm:p-5">
 <h2 className="text-xl font-bold text-[#D4AF37]">1. Cotizar remesa</h2>
 <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-2">
 <label className="min-w-0 text-sm">Envías desde<select className={field} value={origin} onChange={e=>changeOrigin(e.target.value)}>{origins.map(c=><option key={c.id} value={c.id}>{name(c)}</option>)}</select></label>
 <button type="button" aria-label="Invertir ruta" disabled={!d?.can_send||!o?.can_receive} onClick={()=>{if(o&&d&&d.can_send&&o.can_receive){setOrigin(d.id);setDestination(o.id);setAmount('')}}} className="mb-1 flex h-11 items-center rounded-lg border border-zinc-700 px-2 text-[#D4AF37] disabled:opacity-30"><ArrowLeftRight size={18}/></button>
 <label className="min-w-0 text-sm">Reciben en<select className={field} value={destination} onChange={e=>{setDestination(e.target.value);setAmount('')}}>{destinations.map(c=><option key={c.id} value={c.id}>{name(c)}</option>)}</select></label>
 </div>
 <div className="grid grid-cols-2 gap-2">{(['send','receive'] as const).map(m=><button key={m} type="button" aria-pressed={mode===m} onClick={()=>{setMode(m);setAmount('')}} className={'min-h-12 rounded-xl border px-2 py-2 text-sm font-bold '+(mode===m?'border-[#D4AF37] bg-[#D4AF37] text-black':'border-zinc-700 text-zinc-300')}>{m==='send'?'¿Cuánto envías?':'¿Cuánto quieres que reciba?'}</button>)}</div>
 <label className="block text-sm">{mode==='send'?'Monto que envías ('+(o?.currency_code??'')+')':'Monto que recibe ('+(d?.currency_code??'')+')'}<input className={field+' text-2xl font-bold'} inputMode={inputDecimals===0?'numeric':'decimal'} value={amount} onChange={e=>setAmount(e.target.value.replace(',','.'))} placeholder="0.00" maxLength={18}/></label>
 {amount&&!valid&&<p className="text-xs text-amber-300">Introduce un monto positivo válido{inputDecimals===0?' sin decimales':' con hasta dos decimales'}.</p>}
 <div className="rounded-xl border border-[#D4AF37]/30 bg-[#242424] p-4"><p className="text-xs text-zinc-400">Tu tasa comercial · {plan}</p><p className="mt-2 break-words text-xl font-bold text-[#D4AF37]">{q?'1 '+q.origin_currency+' = '+Number(q.commercial_rate).toLocaleString('es-PE',{maximumFractionDigits:12})+' '+q.destination_currency:'Introduce el monto'}</p></div>
 </section>
 <section aria-live="polite" className="min-w-0 space-y-4 rounded-2xl border border-[#D4AF37]/40 bg-[#181818] p-4 sm:p-5">
 <h2 className="text-xl font-bold text-[#D4AF37]">2. Resultado de la cotización</h2>
 {valid&&!current&&<p role="status" className="text-sm text-zinc-300">Calculando cotización…</p>}
 {current?.error&&<p role="alert" className="rounded-lg border border-amber-600 p-3 text-sm text-amber-200">{current.error}</p>}
 <div className="rounded-xl bg-[#242424] p-4"><p className="text-sm text-zinc-300">Tú envías</p><p className="mt-2 break-words text-2xl font-bold">{q?money(q.gross_amount,q.origin_currency):'—'} {o?.currency_code}</p></div>
 <div className="flex justify-center text-[#D4AF37]" aria-hidden="true"><ArrowLeftRight size={20}/></div>
 <div className="rounded-xl border border-[#D4AF37]/30 bg-[#292216] p-4"><p className="text-sm text-zinc-300">Tu beneficiario recibe</p><p className="mt-2 break-words text-3xl font-bold text-[#D4AF37]">{q?money(q.destination_amount,q.destination_currency):'—'} {d?.currency_code}</p></div>
 <PlanComparison quote={q} comparison={current?.comparison} mode={mode}/>
 <p className="text-xs text-zinc-300">Estimación antes de posibles gastos bancarios y otros cargos. Confirma el importe final con FIVIP. No registra envíos ni pagos.</p>
 {q&&o&&d&&<CustomerRequestForm key={key+':'+q.published_at+':'+q.gross_amount+':'+q.destination_amount} origin={o.id} destination={d.id} destinationCountry={d.country_code} destinationChannel={d.channel_code} destinationCurrency={d.currency_code} amount={amount} mode={mode} quote={q}/>}
 <a href={support} target="_blank" rel="noopener noreferrer" className="flex min-h-12 items-center justify-center rounded-xl bg-[#D4AF37] px-4 text-center font-bold text-black">Consultar envío por WhatsApp</a>
 </section></div>
}
