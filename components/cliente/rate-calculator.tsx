'use client'
import { useState } from 'react'
import { ArrowRight, ArrowLeftRight } from 'lucide-react'
import { orderedRates,rateKey,rateLabel,formatRate,type CustomerRate } from '@/lib/customer-rates'
export type {CustomerRate} from '@/lib/customer-rates'

// Exact decimal arithmetic for the published-rate estimate; no operational quote or payment.
function decimal(s:string):[bigint,bigint]|null {
 if(!/^\d+(?:\.\d+)?$/.test(s))return null
 const [a,b='']=s.split('.');return [BigInt(a+b),10n**BigInt(b.length)]
}
function estimate(amount:string,rawRate:string,mode:'send'|'receive',decimals:number) {
 const a=decimal(amount),r=decimal(rawRate)
 if(!a||!r||a[0]<=0n||r[0]<=0n)return null
 const scale=10n**BigInt(decimals)
 const top=mode==='send'?a[0]*r[0]*scale:a[0]*r[1]*scale
 const bottom=mode==='send'?a[1]*r[1]:a[1]*r[0]
 const units=mode==='send'?top/bottom:(top+bottom-1n)/bottom
 const value=Number(units)/Number(scale)
 return Number.isFinite(value)&&value>0?value:null
}
const money=(n:number,d:number)=>n.toLocaleString('es-PE',{minimumFractionDigits:d,maximumFractionDigits:d})
const field='mt-2 w-full min-w-0 min-h-12 rounded-xl border border-zinc-700 bg-[#101010] px-3 py-3 text-sm text-white outline-none focus:border-[#D4AF37]'
export function CustomerRateCalculator({rates}:{rates:CustomerRate[]}){
 const ordered=orderedRates(rates)
 const [origin,setOrigin]=useState(()=>ordered[0]?rateKey(ordered[0]):'')
 const [destination,setDestination]=useState('VE:VES')
 const [mode,setMode]=useState<'send'|'receive'>('send')
 const [amount,setAmount]=useState('')
 const rate=ordered.find(r=>rateKey(r)===origin)??ordered[0]
 if(!rate)return <p className="rounded-xl border border-zinc-700 p-5">No hay tasas disponibles.</p>
 const originDecimals=['CLP','COP'].includes(rate.currency_code)?0:2
 const inputDecimals=mode==='send'?originDecimals:2
 const valid=destination==='VE:VES'&&/^\d+(?:\.\d+)?$/.test(amount)&&Number(amount)>0&&Number(amount)<=1000000000&&(amount.split('.')[1]?.length??0)<=inputDecimals
 const result=valid?estimate(amount,String(rate.rate_ves),mode,mode==='send'?2:originDecimals):null
 const send=result===null?null:mode==='send'?Number(amount):result
 const receive=result===null?null:mode==='send'?result:Number(amount)
 const support='https://wa.me/51903471428?text='+encodeURIComponent('Hola FIVIP, quisiera confirmar una remesa. Origen: '+rateLabel(rate)+'. Destino: Venezuela.'+(send!==null&&receive!==null?' Envío estimado: '+money(send,originDecimals)+' '+rate.currency_code+'. Recibe aproximadamente: '+money(receive,2)+' VES.':''))
 return <div className="grid min-w-0 items-start gap-3 lg:grid-cols-2">
 <section className="min-w-0 space-y-4 rounded-2xl border border-zinc-800 bg-[#181818] p-4 sm:p-5">
 <h2 className="text-xl font-bold text-[#D4AF37]">1. Cotizar remesa</h2>
 <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-2">
 <label className="min-w-0 text-sm">Envías desde<select className={field} value={origin} onChange={e=>{setOrigin(e.target.value);setAmount('')}}>{ordered.map(r=><option key={rateKey(r)} value={rateKey(r)}>{rateLabel(r)}</option>)}</select></label>
 <span className="mb-1 flex h-11 items-center text-[#D4AF37]" aria-hidden="true"><ArrowRight size={20}/></span>
 <label className="min-w-0 text-sm">Reciben en<select className={field} value={destination} onChange={e=>{setDestination(e.target.value);setAmount('')}}><option value="VE:VES">🇻🇪 Venezuela · VES</option></select></label>
 </div>
 <p className="text-xs text-zinc-400">Por ahora, las tasas comerciales publicadas permiten cotizar únicamente hacia Venezuela.</p>
 <div className="grid grid-cols-2 gap-2">{(['send','receive'] as const).map(m=><button key={m} type="button" aria-pressed={mode===m} onClick={()=>{setMode(m);setAmount('')}} className={'min-h-12 rounded-xl border px-2 py-2 text-sm font-bold '+(mode===m?'border-[#D4AF37] bg-[#D4AF37] text-black':'border-zinc-700 text-zinc-300')}>{m==='send'?'¿Cuánto envías?':'¿Cuánto quieres que reciba?'}</button>)}</div>
 <label className="block text-sm">{mode==='send'?'Monto que envías ('+rate.currency_code+')':'Monto que recibe (VES)'}<input className={field+' text-2xl font-bold'} inputMode={inputDecimals===0?'numeric':'decimal'} value={amount} onChange={e=>setAmount(e.target.value.replace(',','.'))} placeholder="0.00" maxLength={18}/></label>
 {amount&&!valid&&<p className="text-xs text-amber-300">Introduce un monto positivo válido{inputDecimals===0?' sin decimales':' con hasta dos decimales'}.</p>}
 <div className="rounded-xl border border-[#D4AF37]/30 bg-[#242424] p-4"><p className="text-xs text-zinc-400">Tu tasa comercial · {rate.plan_code}</p><p className="mt-2 text-xl font-bold text-[#D4AF37]">1 {rate.currency_code} = {formatRate(Number(rate.rate_ves))} VES</p></div>
 </section>
 <section aria-live="polite" className="min-w-0 space-y-4 rounded-2xl border border-[#D4AF37]/40 bg-[#181818] p-4 sm:p-5">
 <h2 className="text-xl font-bold text-[#D4AF37]">2. Resultado de la cotización</h2>
 <div className="rounded-xl bg-[#242424] p-4"><p className="text-sm text-zinc-300">Tú envías</p><p className="mt-2 break-words text-2xl font-bold">{send===null?'—':money(send,originDecimals)} {rate.currency_code}</p></div>
 <div className="flex justify-center text-[#D4AF37]" aria-hidden="true"><ArrowLeftRight size={20}/></div>
 <div className="rounded-xl border border-[#D4AF37]/30 bg-[#292216] p-4"><p className="text-sm text-zinc-300">Tu beneficiario recibe</p><p className="mt-2 break-words text-3xl font-bold text-[#D4AF37]">{receive===null?'—':money(receive,2)} VES</p></div>
 <p className="text-xs text-zinc-300">Estimación antes de posibles gastos bancarios y otros cargos. Confirma el importe final con FIVIP. No registra envíos ni pagos.</p>
 <a href={support} target="_blank" rel="noopener noreferrer" className="flex min-h-12 items-center justify-center rounded-xl bg-[#D4AF37] px-4 text-center font-bold text-black">Consultar envío por WhatsApp</a>
 </section>
 </div>
}
