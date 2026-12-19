import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import {CommissionPaymentForm,CommissionReceipt} from '@/components/commission-receipt'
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
export default async function Page({searchParams}:{searchParams:Promise<{resultado?:string;agente?:string}>}){
 const db=await access()
 const {resultado,agente}=await searchParams
 if(agente&&!/^[0-9a-f-]{36}$/i.test(agente))redirect('/empresa/agentes')
 let agentQuery=db.from('fivip_agents').select('id,display_name').eq('company_id',company)
 let periodQuery=db.from('fivip_agent_commission_period_balances').select('*').eq('company_id',company)
 let withdrawalQuery=db.from('fivip_agent_commission_withdrawals').select('*').eq('company_id',company)
 if(agente){agentQuery=agentQuery.eq('id',agente);periodQuery=periodQuery.eq('agent_id',agente);withdrawalQuery=withdrawalQuery.eq('agent_id',agente)}
 const [a,p,w]=await Promise.all([
 agentQuery,
 periodQuery.order('period_start',{ascending:false}),
 withdrawalQuery.order('requested_at',{ascending:false})
 ])
 if(a.error||p.error||w.error)throw Error('No se pudieron cargar las comisiones')
 if(agente&&!a.data?.length)redirect('/empresa/agentes')
 const name=(id:string)=>(a.data??[]).find(x=>x.id===id)?.display_name??id
 return <main className="min-h-dvh bg-[#101010] p-4 text-white sm:p-8"><div className="mx-auto max-w-5xl space-y-5">
 <header className="flex flex-wrap items-center justify-between gap-3"><a href={agente?"/empresa/agentes?agente="+encodeURIComponent(agente):"/empresa/agentes"} className="text-[#D4AF37]">← Panel de agentes</a><NotificationBell/></header>
 <h1 className="text-2xl font-bold text-[#D4AF37]">Comisiones de agentes · Binance Pay</h1>
 {agente&&<div className="flex flex-wrap justify-between gap-2 rounded-xl border border-[#D4AF37]/30 p-3"><strong>{name(agente)}</strong><a href="/empresa/comisiones" className="text-sm text-[#D4AF37]">Ver todos</a></div>}
 <p className="text-sm text-zinc-400">Cierres automáticos al finalizar los días 15 y último día del mes (hora Lima). Incluye comisiones de remesas completadas y encomiendas contabilizadas. Las recepciones de Zelle y euros se gestionan en su propio módulo.</p>
 {resultado&&<p role="status" className={panel}>{resultado}</p>}
 <section className={panel}><h2 className="font-bold">Acumulados por agente y quincena</h2><div className="grid gap-3 sm:grid-cols-2">{(p.data??[]).map(x=>{const request=(w.data??[]).find(r=>r.agent_id===x.agent_id&&r.period_start===x.period_start);return <article key={x.agent_id+'-'+x.period_start} className="rounded-lg bg-[#252525] p-4"><p>{name(x.agent_id)} · {x.period_start+' · '+(x.period_start.endsWith('-01')?'1.ª quincena':'2.ª quincena')}</p><p className="text-xl font-bold text-green-400">{money(x.amount_usdt)} USDT</p><p className="text-xs text-zinc-400">{x.movement_count} remesas · {request?.status==='paid'?'Pagado':request?.status==='pending'?'Pendiente de pago':x.closed?'Cerrado':'Acumulando'}</p></article>})}</div>{!p.data?.length&&<p>Sin comisiones.</p>}</section>
 <section className={panel}><h2 className="font-bold text-[#D4AF37]">Liquidaciones quincenales automáticas</h2>{(w.data??[]).map(r=><article key={r.id} className="rounded-xl border border-zinc-700 p-4 space-y-3"><p className="font-bold">{name(r.agent_id)} · {r.period_start+' · '+(r.period_start.endsWith('-01')?'1.ª quincena':'2.ª quincena')} · {r.status==='pending'?'Pendiente':r.status==='paid'?'Pagado':'Rechazado'}</p><p className="text-xl font-bold text-green-400">{money(r.amounts?.USDT)} USDT</p>{r.pay_type?<><p className="break-all">Binance Pay · {r.pay_type==='id'?'ID':'Correo'}: {r.pay_value}</p><p>Titular: {r.holder}</p></>:<p className="text-amber-300">El agente debe registrar sus datos de Binance Pay.</p>}{r.status==='paid'&&<p className="text-green-400">Referencia: {r.pay_reference}</p>}{r.status==='paid'&&r.receipt_path&&<CommissionReceipt path={r.receipt_path}/>}{r.status==='pending'&&r.pay_type&&r.pay_value&&r.holder&&<CommissionPaymentForm id={r.id} expected={String(r.amounts?.USDT??'')}/>}</article>)}{!w.data?.length&&<p>Sin liquidaciones cerradas todavía.</p>}</section>
 <a href={"/empresa/billeteras"+(agente?"?agente="+encodeURIComponent(agente):"")} className="text-[#D4AF37] underline">Recepciones de dinero (Zelle y euros)</a>
 </div></main>
}
