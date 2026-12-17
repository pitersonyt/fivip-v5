'use client'
import {useState} from 'react'
type Rate={country_code:string;currency_code:string;payment_channel:string;standard_rate:number|string}
type Props={rates:Rate[];commissionPct:number;action:(form:FormData)=>Promise<void>}
const names:Record<string,string>={PE:'Perú',CL:'Chile',US:'Estados Unidos',EU:'Europa',MX:'México',CR:'Costa Rica',EC:'Ecuador',AR:'Argentina',PA:'Panamá',CO:'Colombia',VE:'Venezuela'}
const key=(r:Rate)=>r.country_code+':'+r.currency_code+':'+r.payment_channel
const money=(n:number)=>n.toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:2})
const field='mt-1 w-full min-w-0 rounded-xl border border-zinc-700 bg-[#101010] px-3 py-3 text-white'
export default function AgentRemittanceForm({rates,commissionPct}:Props){
 const [route,setRoute]=useState(rates.find(r=>key(r)==='PE:PEN:general')? 'PE:PEN:general':rates[0]?key(rates[0]):'')
 const [amount,setAmount]=useState(''),[mode,setMode]=useState<'full'|'net'>('full')
 const rate=rates.find(r=>key(r)===route),applied=Number(rate?.standard_rate??0),n=Number(amount)
 const valid=/^\d+(\.\d{1,2})?$/.test(amount)&&n>0&&n<=10000000000&&applied>0&&Number.isFinite(commissionPct)&&commissionPct>=0&&commissionPct<100
 const gross=valid?n:0,commission=Math.round(gross*commissionPct)/100,deposit=Math.round((gross-(mode==='net'?commission:0))*100)/100
 const currency=rate?.currency_code??''
 return <section className="space-y-4">
 <h2 className="text-lg font-bold text-[#D4AF37]">Cotizar remesa</h2>
 <div className="grid grid-cols-2 gap-3"><label className="block text-sm">Envías desde<select className={field} value={route} onChange={e=>{setRoute(e.target.value);setAmount('')}}>{rates.map(r=><option key={key(r)} value={key(r)}>{r.payment_channel==='paypal'?'PayPal':r.currency_code==='USDT'?'USDT':(names[r.country_code]??r.country_code)+' · '+r.currency_code}</option>)}</select></label><div className="text-sm">Reciben en<div className={field}>Venezuela · VES</div></div></div>
 <label className="block text-sm">Monto enviado ({currency})<input className={field+' text-2xl font-bold'} inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value.replace(',','.'))} placeholder="0.00"/></label>
 <div className="rounded-xl border border-[#D4AF37]/30 bg-[#292216] p-4"><p className="text-xs text-zinc-400">Tasa STANDARD: {applied||'—'}</p><p className="mt-2 text-sm">Beneficiario recibe</p><p className="break-words text-3xl font-bold text-[#D4AF37]">Bs. {money(Math.round(gross*applied*100)/100)}</p></div>
 <div className="flex items-center justify-between rounded-xl border border-zinc-700 p-3"><span className="text-sm">Tu comisión ({commissionPct}%)</span><strong className="text-green-300">{money(commission)} {currency}</strong></div>
 <fieldset className="space-y-2"><legend className="mb-2 font-semibold">¿Cómo cobras tu comisión?</legend><label className="flex items-center gap-2 rounded-lg border border-zinc-700 p-3"><input type="radio" name="payment_mode" checked={mode==='full'} onChange={()=>setMode('full')}/>Pagar completo y acumular comisión</label><label className="flex items-center gap-2 rounded-lg border border-zinc-700 p-3"><input type="radio" name="payment_mode" checked={mode==='net'} onChange={()=>setMode('net')}/>Descontar comisión del pago (no se acumula)</label></fieldset>
 <div className="rounded-xl border border-[#D4AF37]/40 bg-[#242424] p-4"><p className="text-sm text-zinc-300">Total estimado a pagar a FIVIP</p><p className="text-2xl font-bold text-[#D4AF37]">{money(deposit)} {currency}</p><p className="mt-2 text-sm text-green-300">Comisión a acreditar en billetera al completar: {money(mode==='full'?commission:0)} {currency}</p>{mode==='net'&&<p className="mt-1 text-xs text-zinc-300">Ya retienes {money(commission)} {currency}. No se acredita ni se puede retirar otra vez.</p>}</div>
 <p className="text-sm text-zinc-300">Todas las remesas requieren el pago completo correspondiente, comprobante y verificación por FIVIP antes de transferir. No se aceptan remesas a crédito.</p>
 <button type="button" disabled className="w-full cursor-not-allowed rounded-xl bg-zinc-700 p-3 font-bold text-zinc-300">Registro de remesas en actualización</button>
 <p className="text-xs text-zinc-400">Cotización estimada. El nuevo flujo de beneficiario y comprobante aún no está conectado al motor de pagos. No realices depósitos basándote en esta pantalla.</p>
 </section>
}
