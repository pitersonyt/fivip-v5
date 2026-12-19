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
async function savePayment(form:FormData){
 'use server'
 const {db}=await access()
 const {error}=await db.rpc('fivip_save_commission_payment_profile',{p_pay_type:String(form.get('pay_type')??''),p_pay_value:String(form.get('pay_value')??'').trim(),p_holder:String(form.get('holder')??'').trim()})
 redirect('/agente/comisiones?resultado='+encodeURIComponent(error?.message??'Datos Binance Pay guardados para tus liquidaciones.'))
}
const money=(x:number|string)=>Number(x).toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:8})
const date=(s:string)=>new Date(s+'T12:00:00Z').toLocaleDateString('es-PE',{timeZone:'America/Lima'})
export default async function Page({searchParams}:{searchParams:Promise<{resultado?:string}>}){
 const {db,agent}=await access()
 const {resultado}=await searchParams
 const {data,error}=await db.rpc('fivip_my_commission_periods')
 if(error)throw Error('No se pudieron cargar los períodos')
 const periods=(data??[]) as Period[]
 const {data:requests,error:requestError}=await db.from('fivip_agent_commission_withdrawals').select('period_start,pay_type,pay_value,holder,pay_reference,paid_at,receipt_path').eq('agent_id',agent.agent_id).eq('company_id',agent.company_id)
 if(requestError)throw Error('No se pudo cargar el historial de liquidaciones')
 const {data:payment,error:paymentError}=await db.from('fivip_agent_commission_payment_profiles').select('pay_type,pay_value,holder').eq('agent_id',agent.agent_id).maybeSingle()
 const {data:shipmentCommissions,error:shipmentError}=await db.from('fivip_shipment_agent_commissions').select('finance_id,code,kilograms,usd_per_kg,amount_usd,amount_usdt,commission_pct,margin_base_usd,period_start,recorded_at,reversal_id').eq('agent_id',agent.agent_id).eq('company_id',agent.company_id).order('recorded_at',{ascending:false}).limit(100)
 const {data:movements,error:movementError}=await db.from('fivip_agent_wallet_movements').select('id,amount,created_at,commission_original_currency,commission_original_amount,commission_per_usdt,remittance_id').eq('company_id',agent.company_id).eq('agent_id',agent.agent_id).eq('movement_type','remittance_commission').order('created_at',{ascending:false}).limit(100)
 if(movementError)throw Error('No se pudo cargar el historial de comisiones')
 return <main className="min-h-dvh bg-[#101010] p-4 text-white sm:p-8"><div className="mx-auto max-w-3xl space-y-5">
 <header className="flex items-center justify-between gap-3"><BrandLogo/><a href="/agente" className="flex items-center gap-2 text-[#D4AF37]"><ArrowLeft size={18}/>Volver</a></header>
 <h1 className="text-2xl font-bold text-[#D4AF37]">Mis comisiones</h1>
 <p className="text-sm text-zinc-400">Tus comisiones de remesas y encomiendas se convierten a USDT al confirmar cada operación. Se liquida automáticamente del 1 al 15 y del 16 al último día del mes, al terminar cada quincena (hora de Lima). Recibirás un aviso con el total pendiente de pago por Binance Pay.</p>
 {resultado&&<p role="status" className="rounded-xl border border-[#D4AF37]/40 p-4">{resultado}</p>}
 {paymentError?<p role="alert" className="text-amber-300">No se pudieron cargar los datos Binance Pay.</p>:<details open={!payment} className="rounded-xl border border-zinc-700 bg-[#181818] p-4"><summary className="cursor-pointer font-bold text-[#D4AF37]">Mi cuenta Binance Pay {payment?'· Guardada':'· Completar'}</summary><form action={savePayment} className="mt-4 space-y-3"><label className="block text-sm">Tipo de identificación<select name="pay_type" defaultValue={payment?.pay_type??'id'} className="mt-1 w-full rounded-lg border border-zinc-700 bg-[#101010] p-3"><option value="id">ID de Binance Pay</option><option value="email">Correo de Binance</option></select></label><label className="block text-sm">ID o correo<input name="pay_value" required maxLength={254} defaultValue={payment?.pay_value??''} className="mt-1 w-full rounded-lg border border-zinc-700 bg-[#101010] p-3"/></label><label className="block text-sm">Titular<input name="holder" required minLength={3} maxLength={120} defaultValue={payment?.holder??''} className="mt-1 w-full rounded-lg border border-zinc-700 bg-[#101010] p-3"/></label><p className="text-xs text-zinc-400">Se usará para futuros cierres y liquidaciones pendientes sin datos. Una liquidación que ya tiene destinatario conserva sus datos; consulta a FIVIP si necesitas corregirlos.</p><SubmitButton label="Guardar datos de pago" pendingLabel="Guardando..." className="w-full rounded-xl bg-[#D4AF37] p-3 font-bold text-black"/></form></details>}
 {periods.map(p=><section key={p.period_start} className="space-y-4 rounded-xl border border-zinc-700 bg-[#181818] p-5">
  <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="flex items-center gap-2 font-bold capitalize"><CalendarDays size={20} className="text-[#D4AF37]"/>{new Date(p.period_start+'T12:00:00Z').toLocaleDateString('es-PE',{month:'long',year:'numeric',timeZone:'America/Lima'})} · {p.period_start.endsWith('-01')?'1.ª':'2.ª'} quincena</h2><span className="text-xs text-[#D4AF37]">{p.request_status==='pending'?'Pendiente de pago':p.request_status==='paid'?'Pagado':p.request_status==='rejected'?'Revisión rechazada':p.closed?'Período cerrado':'Acumulando'}</span></div>
  <p className="text-sm text-zinc-400">{date(p.period_start)} – {date(p.period_end)} · {p.movement_count} operaciones comisionadas</p>
  <div className="grid grid-cols-2 gap-3">{Object.entries(p.request_amounts??p.amounts).map(([currency,value])=><div key={currency} className="rounded-lg bg-[#252525] p-3"><p className="text-xs text-zinc-400">{currency}</p><p className="break-words text-xl font-bold text-green-400">{money(value)}</p></div>)}</div>
  {!Object.keys(p.amounts).length&&!p.request_status&&<p className="text-sm text-zinc-400">Sin comisiones acumuladas.</p>}
  {p.closed&&!p.request_status&&p.movement_count>0?<p className="text-sm text-zinc-400">Cierre automático pendiente de generación.</p>:!p.closed?<p className="text-sm text-zinc-400">Cierre automático al finalizar esta quincena.</p>:null}
  {(requests??[]).filter(r=>r.period_start===p.period_start).map(r=><div key={r.period_start} className="rounded-lg border border-zinc-700 p-3 text-sm">{r.pay_type?<><p>Binance Pay · {r.pay_type==='id'?'ID':'Correo'}: {r.pay_value}</p><p>Titular: {r.holder}</p></>:<p className="text-amber-300">Completa Mi cuenta Binance Pay para recibir el pago.</p>}{r.pay_reference&&<p className="text-green-400">Referencia de pago: {r.pay_reference}</p>}{r.paid_at&&<p>Pagado: {new Date(r.paid_at).toLocaleString('es-PE',{timeZone:'America/Lima'})}</p>}{r.paid_at&&r.receipt_path&&<CommissionReceipt path={r.receipt_path}/> }</div>)}
  {p.request_status==='pending'&&<p className="text-sm text-zinc-400">Liquidación generada automáticamente. Pendiente de pago real por FIVIP.</p>}
 </section>)}
 <section className="rounded-xl border border-zinc-700 bg-[#181818] p-5 space-y-3"><h2 className="font-bold text-[#D4AF37]">Historial de remesas · últimas 100</h2>{(movements??[]).map(m=><article key={m.id} className="border-b border-zinc-700 py-3"><p className="font-bold text-green-400">+ {money(m.amount)} USDT</p><p className="text-sm text-zinc-300">{money(m.commission_original_amount)} {m.commission_original_currency} · 1 USDT = {money(m.commission_per_usdt)} {m.commission_original_currency}</p><p className="text-xs text-zinc-400">{new Date(m.created_at).toLocaleString('es-PE',{timeZone:'America/Lima'})} · Remesa #{String(m.remittance_id).slice(0,8).toUpperCase()}</p></article>)}{!movements?.length&&<p className="text-sm text-zinc-400">Sin comisiones registradas.</p>}</section>
 <section className="rounded-xl border border-zinc-700 bg-[#181818] p-5 space-y-3"><h2 className="font-bold text-[#D4AF37]">Comisiones de encomiendas · últimas 100</h2>{shipmentError?<p className="text-amber-300 text-sm">No se pudo cargar el historial de encomiendas.</p>:shipmentCommissions?.length?shipmentCommissions.map(m=><article key={m.finance_id} className="border-b border-zinc-700 py-3"><div className="flex justify-between gap-2"><strong>{m.code}</strong><strong className={m.reversal_id?'text-zinc-500':'text-green-400'}>{money(m.amount_usdt)} USDT</strong></div><p className="text-sm text-zinc-300">{m.commission_pct==null?money(m.kilograms)+' kg × US$ '+money(m.usd_per_kg):Number(m.commission_pct)+'% de US$ '+money(m.margin_base_usd)} = US$ {money(m.amount_usd)}</p><p className="text-xs text-zinc-400">{m.reversal_id?'Revertida':'Quincena '+date(m.period_start)}</p></article>):<p className="text-sm text-zinc-400">Sin comisiones de encomiendas registradas.</p>}</section>
 </div></main>
}
