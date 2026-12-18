import {CommissionReceipt} from '@/components/commission-receipt'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { BrandLogo } from '@/components/brand-logo'
import { SubmitButton } from '@/components/ui/submit-button'
import { ArrowLeft, CalendarDays } from 'lucide-react'
type Period={period_start:string;period_end:string;closed:boolean;amounts:Record<string,number|string>;movement_count:number;request_status:string|null;request_amounts:Record<string,number|string>|null}
async function access(){
 const db=await createClient()
 if(!db)throw Error('Servicio no disponible')
 const {data:{user}}=await db.auth.getUser()
 if(!user)redirect('/login')
 const {data,error}=await db.rpc('fivip_my_agent_access')
 if(error||data?.[0]?.agent_status!=='active')redirect('/agente')
 return {db,agent:data[0]}
}
async function request(form:FormData){
 'use server'
 const {db}=await access()
 const period=String(form.get('period')??'')
 if(!/^\d{4}-\d{2}-01$/.test(period))redirect('/agente/comisiones?resultado=Periodo%20invalido')
 const {error}=await db.rpc('fivip_request_monthly_commissions',{p_period:period,p_pay_type:String(form.get('pay_type')??''),p_pay_value:String(form.get('pay_value')??'').trim(),p_holder:String(form.get('holder')??'').trim()})
 redirect('/agente/comisiones?resultado='+encodeURIComponent(error?.message??'Solicitud registrada. Administración revisará tu pago en USDT por Binance Pay.'))
}
const money=(x:number|string)=>Number(x).toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:8})
const date=(s:string)=>new Date(s+'T12:00:00Z').toLocaleDateString('es-PE',{timeZone:'America/Lima'})
export default async function Page({searchParams}:{searchParams:Promise<{resultado?:string}>}){
 const {db,agent}=await access()
 const {resultado}=await searchParams
 const {data,error}=await db.rpc('fivip_my_commission_periods')
 if(error)throw Error('No se pudieron cargar los períodos')
 const periods=(data??[]) as Period[]
 const {data:requests,error:requestError}=await db.from('fivip_agent_commission_withdrawals').select('period_start,pay_type,pay_value,holder,pay_reference,paid_at,receipt_path').eq('requested_by',(await db.auth.getUser()).data.user?.id??'')
 if(requestError)throw Error('No se pudo cargar el historial de retiros')
 const {data:movements,error:movementError}=await db.from('fivip_agent_wallet_movements').select('id,amount,created_at,commission_original_currency,commission_original_amount,commission_per_usdt,remittance_id').eq('company_id',agent.company_id).eq('agent_id',agent.agent_id).eq('movement_type','remittance_commission').order('created_at',{ascending:false}).limit(100)
 if(movementError)throw Error('No se pudo cargar el historial de comisiones')
 return <main className="min-h-dvh bg-[#101010] p-4 text-white sm:p-8"><div className="mx-auto max-w-3xl space-y-5">
 <header className="flex items-center justify-between gap-3"><BrandLogo/><a href="/agente" className="flex items-center gap-2 text-[#D4AF37]"><ArrowLeft size={18}/>Volver</a></header>
 <h1 className="text-2xl font-bold text-[#D4AF37]">Mis comisiones de remesas</h1>
 <p className="text-sm text-zinc-400">Cada comisión se convierte automáticamente a USDT con la referencia vigente de FIVIP al completar la remesa. Se acumula del día 1 al último día de cada mes y se retira el total por Binance Pay. Horario de Lima.</p>
 {resultado&&<p role="status" className="rounded-xl border border-[#D4AF37]/40 p-4">{resultado}</p>}
 {periods.map(p=><section key={p.period_start} className="space-y-4 rounded-xl border border-zinc-700 bg-[#181818] p-5">
  <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="flex items-center gap-2 font-bold capitalize"><CalendarDays size={20} className="text-[#D4AF37]"/>{new Date(p.period_start+'T12:00:00Z').toLocaleDateString('es-PE',{month:'long',year:'numeric',timeZone:'America/Lima'})}</h2><span className="text-xs text-[#D4AF37]">{p.request_status==='pending'?'Solicitud pendiente':p.request_status==='paid'?'Pagado':p.request_status==='rejected'?'Revisión rechazada':p.closed?'Período cerrado':'Acumulando'}</span></div>
  <p className="text-sm text-zinc-400">{date(p.period_start)} – {date(p.period_end)} · {p.movement_count} remesas completadas</p>
  <div className="grid grid-cols-2 gap-3">{Object.entries(p.request_amounts??p.amounts).map(([currency,value])=><div key={currency} className="rounded-lg bg-[#252525] p-3"><p className="text-xs text-zinc-400">{currency}</p><p className="break-words text-xl font-bold text-green-400">{money(value)}</p></div>)}</div>
  {!Object.keys(p.amounts).length&&!p.request_status&&<p className="text-sm text-zinc-400">Sin comisiones acumuladas.</p>}
  {p.closed&&!p.request_status&&p.movement_count>0?<form action={request} className="space-y-3"><input type="hidden" name="period" value={p.period_start}/><p className="font-bold text-[#D4AF37]">Datos para tu pago por Binance Pay</p><label className="block text-sm">Identificación<select name="pay_type" required className="mt-1 w-full rounded-lg border border-zinc-700 bg-[#101010] p-3"><option value="id">ID de Binance Pay</option><option value="email">Correo de Binance</option></select></label><label className="block text-sm">ID o correo, según opción<input name="pay_value" required maxLength={254} autoComplete="off" className="mt-1 w-full rounded-lg border border-zinc-700 bg-[#101010] p-3" placeholder="ID o correo registrado"/></label><label className="block text-sm">Nombre del titular<input name="holder" required minLength={3} maxLength={120} className="mt-1 w-full rounded-lg border border-zinc-700 bg-[#101010] p-3"/></label><p className="text-xs text-zinc-400">Revisa los datos antes de solicitar. Se solicitará todo el saldo del período.</p><SubmitButton label="Solicitar retiro en USDT · Binance Pay" pendingLabel="Registrando..." className="w-full rounded-lg bg-[#D4AF37] p-3 font-bold text-black"/></form>:!p.closed?<p className="rounded-lg border border-zinc-700 p-3 text-sm text-zinc-400">Retiro habilitado desde el primer día del siguiente mes.</p>:null}
  {(requests??[]).filter(r=>r.period_start===p.period_start).map(r=><div key={r.period_start} className="rounded-lg border border-zinc-700 p-3 text-sm"><p>Binance Pay · {r.pay_type==='id'?'ID':'Correo'}: {r.pay_value}</p><p>Titular: {r.holder}</p>{r.pay_reference&&<p className="text-green-400">Referencia de pago: {r.pay_reference}</p>}{r.paid_at&&<p>Pagado: {new Date(r.paid_at).toLocaleString('es-PE',{timeZone:'America/Lima'})}</p>}{r.paid_at&&r.receipt_path&&<CommissionReceipt path={r.receipt_path}/> }</div>)}
  {p.request_status==='pending'&&<p className="text-sm text-zinc-400">Pendiente de revisión por FIVIP. Pago en USDT mediante Binance Pay. Aún no se ha efectuado ningún pago.</p>}
 </section>)}
 <section className="rounded-xl border border-zinc-700 bg-[#181818] p-5 space-y-3"><h2 className="font-bold text-[#D4AF37]">Historial de comisiones · últimas 100</h2>{(movements??[]).map(m=><article key={m.id} className="border-b border-zinc-700 py-3"><p className="font-bold text-green-400">+ {money(m.amount)} USDT</p><p className="text-sm text-zinc-300">{money(m.commission_original_amount)} {m.commission_original_currency} · 1 USDT = {money(m.commission_per_usdt)} {m.commission_original_currency}</p><p className="text-xs text-zinc-400">{new Date(m.created_at).toLocaleString('es-PE',{timeZone:'America/Lima'})} · Remesa #{String(m.remittance_id).slice(0,8).toUpperCase()}</p></article>)}{!movements?.length&&<p className="text-sm text-zinc-400">Sin comisiones registradas.</p>}</section>
 </div></main>
}
