'use client'
import {useState} from 'react'
import {SubmitButton} from '@/components/ui/submit-button'
type Bank={id:string;account_label:string;currency_code:string;balance:number|string}
const field='w-full rounded-lg border border-zinc-700 bg-[#101010] p-3 text-white'
const money=(n:number)=>n.toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:8})
export default function DebtForm({action,currencies,accounts,interestEnabled}:{action:(form:FormData)=>Promise<void>;currencies:string[];accounts:Bank[];interestEnabled:boolean}){
 const [direction,setDirection]=useState('receivable'),[currency,setCurrency]=useState(currencies.includes('USD')?'USD':currencies[0]??'USD'),[amount,setAmount]=useState(''),[withInterest,setWithInterest]=useState(false),[pct,setPct]=useState(''),[cash,setCash]=useState(false)
 const capital=Number(amount)||0,interest=withInterest?Math.round(capital*(Number(pct)||0)/100*1e8)/1e8:0,total=capital+interest
 const banks=accounts.filter(a=>a.currency_code===currency)
 return <form action={action} className="space-y-4">
 <input type="hidden" name="direction" value={direction}/><input type="hidden" name="origin" value={cash?'cash':'existing'}/>
 <div className="grid grid-cols-2 gap-2">{[['receivable','Me deben'],['payable','Yo debo']].map(([value,label])=><button type="button" key={value} aria-pressed={direction===value} onClick={()=>setDirection(value)} className={'rounded-lg border p-3 font-bold '+(direction===value?'border-[#D4AF37] bg-[#D4AF37] text-black':'border-zinc-700 text-zinc-300')}>{label}</button>)}</div>
 <div className="grid gap-3 sm:grid-cols-2">
 <label>Persona o empresa<input name="counterparty" required minLength={2} maxLength={120} placeholder="Nombre" className={field}/></label>
 <label>Moneda<select name="currency" value={currency} onChange={e=>setCurrency(e.target.value)} className={field}>{currencies.map(c=><option key={c}>{c}</option>)}</select></label>
 <label>Monto de la deuda<input name="amount" required type="number" min="0.00000001" max="10000000000" step="0.00000001" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="0.00" className={field}/></label>
 <label>Fecha de vencimiento<input name="due" required type="date" className={field}/></label>
 </div>
 <label className="flex items-center gap-2"><input type="checkbox" checked={withInterest} disabled={!interestEnabled} onChange={e=>setWithInterest(e.target.checked)}/>Agregar interés fijo (%)</label>
 {!interestEnabled&&<p className="text-xs text-zinc-400">Interés opcional pendiente de instalar.</p>}
 {withInterest?<label>Porcentaje acordado<input required name="interest_pct" type="number" min="0.0001" max="100" step="0.0001" value={pct} onChange={e=>setPct(e.target.value)} placeholder="Ej. 10" className={field}/><span className="text-xs text-zinc-400">Se aplica una sola vez. No es mensual ni se acumula por mora.</span></label>:<input type="hidden" name="interest_pct" value="0"/>}
 <div className="rounded-lg bg-[#242424] p-3 space-y-1 text-sm"><div className="flex justify-between"><span>Capital</span><strong>{money(capital)} {currency}</strong></div>{withInterest&&<div className="flex justify-between"><span>Interés acordado</span><strong>{money(interest)} {currency}</strong></div>}<div className="flex justify-between border-t border-zinc-700 pt-2 font-bold text-[#D4AF37]"><span>Total {direction==='receivable'?'por cobrar':'por pagar'}</span><span>{money(total)} {currency}</span></div></div>
 <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={cash} onChange={e=>setCash(e.target.checked)}/>Registrar también el movimiento bancario del préstamo</label>
 {cash&&<label>Cuenta bancaria<select name="account" required className={field}><option value="">Selecciona cuenta en {currency}</option>{banks.map(a=><option key={a.id} value={a.id}>{a.account_label} · {money(Number(a.balance))} {currency}</option>)}</select><span className="text-xs text-zinc-400">Solo se contabiliza el capital. El interés se registra al cobrar o pagar.</span></label>}
 <details className="text-sm"><summary className="cursor-pointer text-zinc-400">Agregar nota (opcional)</summary><input name="description" maxLength={180} placeholder="Referencia o motivo" className={field}/></details>
 <p className="text-xs text-zinc-400">{cash?'Confirma que el préstamo ya se efectuó y no fue contabilizado antes.':'Se registra la deuda sin mover saldos bancarios.'}</p>
 <input type="hidden" name="confirmed" value="on"/>
 <SubmitButton label="Guardar deuda" pendingLabel="Guardando..." className="w-full rounded-lg bg-[#D4AF37] p-3 font-bold text-black"/>
 </form>
}
