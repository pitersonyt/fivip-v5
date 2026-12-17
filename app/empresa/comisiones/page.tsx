import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { SubmitButton } from '@/components/ui/submit-button'
import NotificationBell from '@/components/notification-bell'
const company='4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'
const panel='rounded-xl border border-zinc-700 bg-[#181818] p-5 space-y-3'
const field='w-full rounded-lg border border-zinc-700 bg-[#101010] p-3 text-white'
const money=(x:unknown)=>Number(x??0).toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:8})
async function access(){
 const db=await createClient()
 if(!db)throw Error('Servicio no disponible')
 const {data:{user}}=await db.auth.getUser()
 if(!user)redirect('/login')
 const {data,error}=await db.rpc('fivip_can_manage_company',{p_company_id:company})
 if(error||data!==true)redirect('/empresa')
 return db
}
async function confirm(form:FormData){
 'use server'
 const db=await access()
 if(form.get('paid_confirm')!=='yes')redirect('/empresa/comisiones?resultado=Confirma%20el%20pago%20real')
 const {error}=await db.rpc('fivip_confirm_monthly_commission_payment',{p_id:String(form.get('id')??''),p_reference:String(form.get('reference')??'').trim(),p_paid_amount:String(form.get('amount')??'')})
 redirect('/empresa/comisiones?resultado='+encodeURIComponent(error?.message??'Pago registrado y período liquidado.'))
}
export default async function Page({searchParams}:{searchParams:Promise<{resultado?:string}>}){
 const db=await access()
 const {resultado}=await searchParams
 const [a,p,w]=await Promise.all([
 db.from('fivip_agents').select('id,display_name').eq('company_id',company),
 db.from('fivip_agent_commission_period_balances').select('*').eq('company_id',company).order('period_start',{ascending:false}),
 db.from('fivip_agent_commission_withdrawals').select('*').eq('company_id',company).order('requested_at',{ascending:false})
 ])
 if(a.error||p.error||w.error)throw Error('No se pudieron cargar las comisiones')
 const name=(id:string)=>(a.data??[]).find(x=>x.id===id)?.display_name??id
 return <main className="min-h-dvh bg-[#101010] p-4 text-white sm:p-8"><div className="mx-auto max-w-5xl space-y-5">
 <header className="flex flex-wrap items-center justify-between gap-3"><a href="/empresa" className="text-[#D4AF37]">← Panel empresarial</a><NotificationBell/></header>
 <h1 className="text-2xl font-bold text-[#D4AF37]">Comisiones de agentes · Binance Pay</h1>
 <p className="text-sm text-zinc-400">Solo comisiones de remesas completadas. Las recepciones de Zelle y euros se gestionan en su propio módulo.</p>
 {resultado&&<p role="status" className={panel}>{resultado}</p>}
 <section className={panel}><h2 className="font-bold">Acumulados por agente y mes</h2><div className="grid gap-3 sm:grid-cols-2">{(p.data??[]).map(x=>{const request=(w.data??[]).find(r=>r.agent_id===x.agent_id&&r.period_start===x.period_start);return <article key={x.agent_id+'-'+x.period_start} className="rounded-lg bg-[#252525] p-4"><p>{name(x.agent_id)} · {x.period_start.slice(0,7)}</p><p className="text-xl font-bold text-green-400">{money(x.amount_usdt)} USDT</p><p className="text-xs text-zinc-400">{x.movement_count} remesas · {request?.status==='paid'?'Pagado':request?.status==='pending'?'Retiro solicitado':x.closed?'Cerrado':'Acumulando'}</p></article>})}</div>{!p.data?.length&&<p>Sin comisiones.</p>}</section>
 <section className={panel}><h2 className="font-bold text-[#D4AF37]">Solicitudes y pagos mensuales</h2>{(w.data??[]).map(r=><article key={r.id} className="rounded-xl border border-zinc-700 p-4 space-y-3"><p className="font-bold">{name(r.agent_id)} · {r.period_start.slice(0,7)} · {r.status==='pending'?'Pendiente':r.status==='paid'?'Pagado':'Rechazado'}</p><p className="text-xl font-bold text-green-400">{money(r.amounts?.USDT)} USDT</p><p className="break-all">Binance Pay · {r.pay_type==='id'?'ID':'Correo'}: {r.pay_value}</p><p>Titular: {r.holder}</p>{r.status==='paid'&&<p className="text-green-400">Referencia: {r.pay_reference}</p>}{r.status==='pending'&&<form action={confirm} className="space-y-3"><input type="hidden" name="id" value={r.id}/><p className="text-xs text-amber-300">Realiza el pago real desde Binance Pay antes de registrarlo. Este botón no envía criptomonedas.</p><label className="block">Monto efectivamente enviado (USDT)<input name="amount" type="number" step="0.00000001" min="0.00000001" required className={field}/></label><label className="block">Referencia de Binance Pay<input name="reference" required minLength={4} maxLength={120} className={field}/></label><label className="flex gap-2 text-sm"><input name="paid_confirm" type="checkbox" value="yes" required/>Confirmo que ya efectué el pago al destinatario indicado.</label><SubmitButton label="Registrar pago efectuado" pendingLabel="Registrando..." className="w-full rounded-lg bg-[#D4AF37] p-3 font-bold text-black"/></form>}</article>)}{!w.data?.length&&<p>Sin solicitudes de retiro.</p>}</section>
 <a href="/empresa/billeteras" className="text-[#D4AF37] underline">Recepciones de dinero (Zelle y euros)</a>
 </div></main>
}
