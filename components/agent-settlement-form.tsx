'use client'
import {useState,useRef} from 'react'
import {createClient} from '@/lib/supabase/client'
type Agent={id:string,display_name:string}
type Balance={agent_id:string,currency_code:string,balance:number|string}
type Account={id:string,account_label:string,currency_code:string}
const field='w-full rounded-lg border border-zinc-700 bg-[#101010] p-3 text-white'
export default function SettlementForm({agents,balances,accounts}:{agents:Agent[],balances:Balance[],accounts:Account[]}){
 const [agent,setAgent]=useState(agents[0]?.id??'')
 const [currency,setCurrency]=useState('')
 const [account,setAccount]=useState('')
 const [amount,setAmount]=useState('')
 const [reason,setReason]=useState('')
 const [busy,setBusy]=useState(false),[error,setError]=useState('')
 const request=useRef(''),running=useRef(false)
 const available=balances.filter(b=>b.agent_id===agent&&Number(b.balance)!==0)
 const selected=available.find(b=>b.currency_code===currency)??available[0]
 const balance=Number(selected?.balance??0)
 const banks=accounts.filter(a=>a.currency_code===selected?.currency_code)
 const bank=banks.find(a=>a.id===account)??banks[0]
 const direction=balance>0?'pay_agent':'collect_agent'
 async function submit(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault()
  if(running.current||!selected||!bank||!Number.isFinite(Number(amount))||Number(amount)<=0||Number(amount)>Math.abs(balance)||reason.trim().length<3)return
  running.current=true;setBusy(true);setError('')
  try{
   if(!request.current)request.current=crypto.randomUUID()
   const db=createClient()
   const {error}=await db.rpc('fivip_record_agent_settlement',{p_request_id:request.current,p_agent_id:agent,p_account_id:bank.id,p_currency:selected.currency_code,p_direction:direction,p_amount:amount,p_reason:reason.trim()})
   if(error)throw Error(error.message)
   window.location.assign('/empresa/billeteras?resultado=Liquidacion%20registrada')
  }catch(e){setError(e instanceof Error?e.message:'No se pudo registrar');setBusy(false);running.current=false}
 }
 return <form onSubmit={submit} className="space-y-3">
 <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
 <label>Agente<select className={field} value={agent} onChange={e=>{setAgent(e.target.value);setCurrency('');setAccount('');setAmount('');request.current=''}}>{agents.map(a=><option key={a.id} value={a.id}>{a.display_name}</option>)}</select></label>
 <label>Moneda<select className={field} value={selected?.currency_code??''} onChange={e=>{setCurrency(e.target.value);setAccount('');setAmount('');request.current=''}}>{!available.length&&<option value="">Sin saldo pendiente</option>}{available.map(b=><option key={b.currency_code} value={b.currency_code}>{b.currency_code}</option>)}</select></label>
 <div className="rounded-lg bg-zinc-800 p-3 sm:col-span-2"><p>{balance>0?'FIVIP debe al agente':balance<0?'Agente debe a FIVIP':'Sin saldo pendiente'}</p><strong className="text-xl text-[#D4AF37]">{Math.abs(balance).toLocaleString('es-PE',{maximumFractionDigits:8})} {selected?.currency_code}</strong></div>
 <label>Cuenta bancaria<select className={field} required value={bank?.id??''} onChange={e=>{setAccount(e.target.value);request.current=''}}>{!banks.length&&<option value="">Sin cuenta de esta moneda</option>}{banks.map(a=><option key={a.id} value={a.id}>{a.account_label}</option>)}</select></label>
 <label>Importe<input className={field} type="number" required min="0.00000001" step="0.00000001" max={Math.abs(balance)} value={amount} onChange={e=>{setAmount(e.target.value);request.current=''}}/><button type="button" onClick={()=>{setAmount(String(Math.abs(balance)));request.current=''}} className="text-sm text-[#D4AF37] underline">Liquidar todo</button></label>
 <label className="sm:col-span-2">Motivo / referencia<input className={field} required minLength={3} maxLength={180} value={reason} onChange={e=>{setReason(e.target.value);request.current=''}}/></label>
 </fieldset>
 <p className="text-xs text-zinc-400">Registra un pago o cobro ya efectuado. No realiza transferencias bancarias.</p>
 {error&&<p role="alert" className="text-red-400">{error}</p>}
 <button disabled={busy||!bank||!selected} className="w-full rounded-lg bg-[#D4AF37] p-3 font-bold text-black disabled:opacity-50">{busy?'Registrando…':balance>0?'Registrar pago al agente':balance<0?'Registrar cobro al agente':'Sin saldo pendiente'}</button>
 </form>
}
