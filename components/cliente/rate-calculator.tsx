'use client'
import { useState } from 'react'
export type CustomerRate = {published_at:string;country_code:string;currency_code:string;payment_channel:string;plan_code:string;rate_ves:number|string}
const labels:Record<string,string>={
'PE:PEN:general':'🇵🇪 Perú · Soles','CL:CLP:general':'🇨🇱 Chile · Pesos','US:USD:general':'🇺🇸 Estados Unidos · USD','EU:EUR:general':'🇪🇺 Europa · Euros','MX:MXN:general':'🇲🇽 México · Pesos','CR:CRC:general':'🇨🇷 Costa Rica · Colones','ZZ:USD:paypal':'PayPal · USD','EC:USD:general':'🇪🇨 Ecuador · USD','AR:ARS:general':'🇦🇷 Argentina · Pesos','PA:USD:general':'🇵🇦 Panamá · USD','CO:COP:general':'🇨🇴 Colombia · Pesos','ZZ:USDT:general':'USDT'
}
const key=(r:CustomerRate)=>r.country_code+':'+r.currency_code+':'+r.payment_channel
const fmt=(n:number,d=2)=>n.toLocaleString('es-PE',{maximumFractionDigits:d})
const label=(r:CustomerRate)=>labels[key(r)]??(r.country_code+' · '+r.currency_code+' · '+r.payment_channel)
export function CustomerRateCalculator({rates}:{rates:CustomerRate[]}){
 const ordered=[...rates].sort((a,b)=>{const i=Object.keys(labels).indexOf(key(a)),j=Object.keys(labels).indexOf(key(b));return (i<0?999:i)-(j<0?999:j)})
 const [selected,setSelected]=useState(key(ordered[0]))
 const [amount,setAmount]=useState('')
 const [mode,setMode]=useState<'send'|'receive'>('send')
 const rate=ordered.find(r=>key(r)===selected)??ordered[0]
 const value=Number(amount),fx=Number(rate.rate_ves)
 const decimals=['CLP','COP'].includes(rate.currency_code)?0:2
 const valid=/^\d+(?:\.\d+)?$/.test(amount)&&Number.isFinite(value)&&value>0&&value<=1000000000&&Number.isFinite(fx)&&fx>0
 const result=valid?(mode==='send'?Math.floor(value*fx*100)/100:Math.ceil(value/fx*10**decimals)/10**decimals):0
 const output=Number.isFinite(result)&&result>0?fmt(result,mode==='send'?2:decimals):'—'
 const support='https://wa.me/51903471428?text='+encodeURIComponent('Hola FIVIP, quisiera consultar una remesa a Venezuela.'+(valid?' Origen: '+label(rate)+'. '+(mode==='send'?'Envío: '+amount+' '+rate.currency_code:'Recibe: '+amount+' VES')+'.':''))
 const inputClass='mt-2 w-full min-h-12 rounded-xl border border-zinc-700 bg-[#202020] px-3 py-3 text-white outline-none focus:border-[#D4AF37]'
 return <>
 <section className="rounded-2xl border border-[#D4AF37]/40 bg-[#181818] p-5 space-y-4">
   <h2 className="text-xl font-bold">Calculadora de envíos</h2>
   <div className="grid grid-cols-2 gap-2">{(['send','receive'] as const).map(m=><button key={m} type="button" aria-pressed={mode===m} onClick={()=>{setMode(m);setAmount('')}} className={'min-h-11 rounded-lg border px-2 text-sm font-bold '+(mode===m?'border-[#D4AF37] bg-[#D4AF37] text-black':'border-zinc-700 text-zinc-300')}>{m==='send'?'Quiero enviar':'Quiero que reciba'}</button>)}</div>
   <label className="block text-sm text-zinc-300">País / moneda de origen<select className={inputClass} value={key(rate)} onChange={e=>setSelected(e.target.value)}>{ordered.map(r=><option key={key(r)} value={key(r)}>{label(r)}</option>)}</select></label>
   <label className="block text-sm text-zinc-300">{mode==='send'?'Monto a enviar ('+rate.currency_code+')':'Monto a recibir (VES)'}<input className={inputClass} inputMode="decimal" type="text" value={amount} onChange={e=>setAmount(e.target.value.replace(',','.'))} placeholder="0.00" maxLength={18}/></label>
   <div className="rounded-xl border border-[#D4AF37]/30 bg-[#292216] p-4"><p className="text-sm text-zinc-300">Tasa: 1 {rate.currency_code} = {fmt(fx,8)} VES</p><p className="mt-3 text-sm text-zinc-300">{mode==='send'?'Recibe aproximadamente':'Envía aproximadamente'}</p><p className="mt-1 break-all text-3xl font-bold text-[#D4AF37]" aria-live="polite">{output} {mode==='send'?'VES':rate.currency_code}</p><p className="mt-3 text-xs text-zinc-300">Estimación con la última tasa publicada, antes de posibles gastos bancarios u otros cargos. Confirma el monto final con FIVIP. No registra un envío ni un pago.</p></div>
   <a href={support} target="_blank" rel="noopener noreferrer" className="flex min-h-12 items-center justify-center rounded-xl bg-[#D4AF37] px-4 text-center font-bold text-black">Consultar envío por WhatsApp</a>
 </section>
 <section><h2 className="mb-3 text-lg font-semibold">Tasas disponibles · {rate.plan_code}</h2><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{ordered.map(r=><button key={key(r)} type="button" onClick={()=>setSelected(key(r))} aria-pressed={key(r)===key(rate)} className={'rounded-xl border p-3 text-left '+(key(r)===key(rate)?'border-[#D4AF37] bg-[#292216]':'border-zinc-800 bg-[#181818]')}><span className="block text-xs text-zinc-300">{label(r)}</span><span className="mt-2 block break-all text-xl font-bold text-[#D4AF37]">{fmt(Number(r.rate_ves),8)}</span><span className="text-xs text-zinc-400">VES por unidad</span></button>)}</div></section>
 </>
}
