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
 return db
}
async function request(form:FormData){
 'use server'
 const db=await access()
 const period=String(form.get('period')??'')
 if(!/^\d{4}-\d{2}-01$/.test(period))redirect('/agente/comisiones?resultado=Periodo%20invalido')
 const {error}=await db.rpc('fivip_request_monthly_commissions',{p_period:period})
 redirect('/agente/comisiones?resultado='+encodeURIComponent(error?.message??'Solicitud registrada. Administración revisará tu pago en USDT por Binance Pay.'))
}
const money=(x:number|string)=>Number(x).toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:8})
const date=(s:string)=>new Date(s+'T12:00:00Z').toLocaleDateString('es-PE',{timeZone:'America/Lima'})
export default async function Page({searchParams}:{searchParams:Promise<{resultado?:string}>}){
 const db=await access()
 const {resultado}=await searchParams
 const {data,error}=await db.rpc('fivip_my_commission_periods')
 if(error)throw Error('No se pudieron cargar los períodos')
 const periods=(data??[]) as Period[]
 return <main className="min-h-dvh bg-[#101010] p-4 text-white sm:p-8"><div className="mx-auto max-w-3xl space-y-5">
 <header className="flex items-center justify-between gap-3"><BrandLogo/><a href="/agente" className="flex items-center gap-2 text-[#D4AF37]"><ArrowLeft size={18}/>Volver</a></header>
 <h1 className="text-2xl font-bold text-[#D4AF37]">Retirar comisiones</h1>
 <p className="text-sm text-zinc-400">Cada comisión se convierte automáticamente a USDT con la referencia vigente de FIVIP al completar la remesa. Se acumula del día 1 al último día de cada mes y se retira el total por Binance Pay. Horario de Lima.</p>
 {resultado&&<p role="status" className="rounded-xl border border-[#D4AF37]/40 p-4">{resultado}</p>}
 {periods.map(p=><section key={p.period_start} className="space-y-4 rounded-xl border border-zinc-700 bg-[#181818] p-5">
  <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="flex items-center gap-2 font-bold capitalize"><CalendarDays size={20} className="text-[#D4AF37]"/>{new Date(p.period_start+'T12:00:00Z').toLocaleDateString('es-PE',{month:'long',year:'numeric',timeZone:'America/Lima'})}</h2><span className="text-xs text-[#D4AF37]">{p.request_status==='pending'?'Solicitud pendiente':p.request_status==='paid'?'Pagado':p.request_status==='rejected'?'Revisión rechazada':p.closed?'Período cerrado':'Acumulando'}</span></div>
  <p className="text-sm text-zinc-400">{date(p.period_start)} – {date(p.period_end)} · {p.movement_count} remesas completadas</p>
  <div className="grid grid-cols-2 gap-3">{Object.entries(p.request_amounts??p.amounts).map(([currency,value])=><div key={currency} className="rounded-lg bg-[#252525] p-3"><p className="text-xs text-zinc-400">{currency}</p><p className="break-words text-xl font-bold text-green-400">{money(value)}</p></div>)}</div>
  {!Object.keys(p.amounts).length&&!p.request_status&&<p className="text-sm text-zinc-400">Sin comisiones acumuladas.</p>}
  {p.closed&&!p.request_status&&p.movement_count>0?<form action={request}><input type="hidden" name="period" value={p.period_start}/><SubmitButton label="Solicitar retiro en USDT · Binance Pay" pendingLabel="Registrando..." className="w-full rounded-lg bg-[#D4AF37] p-3 font-bold text-black"/></form>:!p.closed?<p className="rounded-lg border border-zinc-700 p-3 text-sm text-zinc-400">Retiro habilitado desde el primer día del siguiente mes.</p>:null}
  {p.request_status==='pending'&&<p className="text-sm text-zinc-400">Pendiente de revisión por FIVIP. Pago en USDT mediante Binance Pay. Aún no se ha efectuado ningún pago.</p>}
 </section>)}
 </div></main>
}
