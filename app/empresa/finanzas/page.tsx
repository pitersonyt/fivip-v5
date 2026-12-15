import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
const company='4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'
const path='/empresa/finanzas'
const panel='rounded-xl border border-zinc-800 bg-[#181818] p-4 space-y-3'
const field='w-full rounded-lg border border-zinc-700 bg-[#101010] p-2 text-white'
type Currency={currency_code:string;accounts:number;uninitialized:number;negative_accounts:number;bank_balance:string;active_bank_balance:string;agent_payable:string;agent_receivable:string;bank_less_agent_payable:string;receipt_fee:string;receipts:number;reversals:number;missing_fees:number;agent_commissions:string;paid_agents:string;collected_agents:string}
type Day={day:string;completed_count:number;valued_count:number;quoted_profit_usdt:string|null}
type Report={currencies:Currency[];remittances:{completed_count:number;valued_count:number;quoted_profit_usdt:string|null;pending_count:number};daily:Day[];as_of:string}
const money=(v:string|null)=>v==null?'Sin valorar':Number(v).toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:8})
const date=(d:Date)=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Lima',year:'numeric',month:'2-digit',day:'2-digit'}).format(d)
function valid(s:unknown):s is string{return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s&&s>='2000-01-01'&&s<='9999-12-30'}
function Metric({label,value,detail}:{label:string,value:string,detail?:string}){return <div className="rounded-xl bg-[#242424] p-3"><p className="text-xs text-zinc-400">{label}</p><p className="mt-2 break-words text-xl font-bold text-[#D4AF37]">{value}</p>{detail&&<p className="mt-1 text-xs text-zinc-400">{detail}</p>}</div>}
export default async function Page({searchParams}:{searchParams:Promise<{desde?:string;hasta?:string;moneda?:string}>}){
 const db=await createClient();if(!db)throw Error('Servicio no disponible')
 const {data:{user}}=await db.auth.getUser();if(!user)redirect('/login')
 const access=await db.rpc('fivip_can_manage_company',{p_company_id:company});if(access.error||access.data!==true)redirect('/empresa')
 const q=await searchParams,today=date(new Date()),month=today.slice(0,7)+'-01'
 const weekday=new Date(today+'T00:00:00Z').getUTCDay()
 const monday=new Date(Date.parse(today+'T00:00:00Z')-((weekday+6)%7)*86400000).toISOString().slice(0,10)
 const from=valid(q.desde)?q.desde:month,to=valid(q.hasta)?q.hasta:today
 const result=from<=to?await db.rpc('fivip_financial_dashboard',{p_company_id:company,p_from:from,p_to:to}):null
 const report=result&&!result.error?result.data as Report:null
 const rows=report?.currencies??[]
 const selected=rows.some(c=>c.currency_code===q.moneda)?q.moneda:''
 const filtered=rows.filter(c=>!selected||c.currency_code===selected)
 const href=(a:string,b:string)=>path+'?desde='+a+'&hasta='+b+(selected?'&moneda='+encodeURIComponent(selected):'')
 const max=Math.max(1,...(report?.daily??[]).map(x=>Math.abs(Number(x.quoted_profit_usdt??0))))
 return <main className="min-h-dvh bg-[#101010] p-4 text-white sm:p-8"><div className="mx-auto max-w-6xl space-y-5">
 <a className="text-[#D4AF37]" href="/empresa">← Panel empresarial</a>
 <header><p className="text-sm text-[#D4AF37]">FIVIP PRO · CONTROL FINANCIERO</p><h1 className="text-2xl font-bold">Finanzas y rentabilidad</h1><p className="text-sm text-zinc-400">Saldos actuales y resultados del período, sin mezclar monedas.</p></header>
 <section className={panel}><div className="flex flex-wrap gap-2">{[['Hoy',today,today],['Esta semana',monday,today],['Este mes',month,today]].map(([label,a,b])=><a key={label} href={href(a,b)} className="rounded-lg border border-[#D4AF37]/50 px-3 py-2 text-[#D4AF37]">{label}</a>)}</div>
 <form action={path} method="GET" className="grid gap-3 sm:grid-cols-4"><label>Desde<input type="date" name="desde" required defaultValue={from} className={field}/></label><label>Hasta<input type="date" name="hasta" required defaultValue={to} className={field}/></label><label>Moneda<select name="moneda" defaultValue={selected} className={field}><option value="">Todas</option>{rows.map(c=><option key={c.currency_code}>{c.currency_code}</option>)}</select></label><button className="self-end rounded-lg bg-[#D4AF37] p-2 font-bold text-black">Consultar</button></form></section>
 {!report?<section className={panel}><p role="alert" className="text-amber-400">{from>to?'El rango de fechas es inválido.':result?.error?.code==='PGRST202'?'Motor financiero pendiente de instalación en Supabase.':'No se pudo consultar el motor financiero. Revisa los permisos y la instalación.'}</p></section>:<>
 <section className={panel}><h2 className="font-bold">Situación actual por moneda</h2><p className="text-xs text-zinc-400">No depende del rango de fechas. No incluye otros pasivos ni dinero pendiente de conciliación.</p>{filtered.map(c=><article key={c.currency_code} className="space-y-3 rounded-lg border border-zinc-700 p-3"><h3 className="font-bold text-[#D4AF37]">{c.currency_code}</h3><div className="grid gap-2 grid-cols-2 lg:grid-cols-4"><Metric label="Saldo bancario registrado" value={money(c.bank_balance)} detail={c.accounts+' cuentas'}/><Metric label="Deuda con agentes" value={money(c.agent_payable)}/><Metric label="Por cobrar a agentes" value={money(c.agent_receivable)}/><Metric label="Banco activo menos deuda a agentes" value={money(c.bank_less_agent_payable)} detail="No equivale a capital propio"/></div>{(c.uninitialized>0||c.negative_accounts>0)&&<p className="text-amber-400 text-xs">{c.uninitialized} cuentas sin saldo inicial · {c.negative_accounts} cuentas con saldo negativo. Total parcial.</p>}</article>)}{!filtered.length&&<p>Sin saldos registrados.</p>}</section>
 <section className={panel}><h2 className="font-bold">Resultados del período</h2><div className="grid gap-3 sm:grid-cols-3"><Metric label="Remesas completadas vigentes" value={String(report.remittances.completed_count)}/><Metric label="Rentabilidad cotizada de remesas" value={money(report.remittances.quoted_profit_usdt)+(report.remittances.quoted_profit_usdt!=null?' USDT':'')} detail={report.remittances.valued_count+' de '+report.remittances.completed_count+' valoradas; estimación, no utilidad real'}/><Metric label="Remesas pendientes actuales" value={String(report.remittances.pending_count)}/></div>
 {filtered.map(c=><article key={c.currency_code} className="space-y-2 rounded-lg border border-zinc-700 p-3"><h3 className="font-bold text-[#D4AF37]">{c.currency_code}</h3><div className="grid grid-cols-2 gap-2 lg:grid-cols-4"><Metric label="Comisiones recepción netas de anulaciones" value={money(c.receipt_fee)} detail={c.receipts+' recepciones · '+c.reversals+' anulaciones'}/><Metric label="Comisiones acreditadas a agentes" value={money(c.agent_commissions)} detail="No volver a descontar de la rentabilidad cotizada"/><Metric label="Pagos netos a agentes" value={money(c.paid_agents)}/><Metric label="Cobros netos a agentes" value={money(c.collected_agents)}/></div>{c.missing_fees>0&&<p className="text-amber-400 text-xs">Hay movimientos sin comisión registrada.</p>}</article>)}
 <p className="text-xs text-zinc-400">La ganancia por recepción EUR se registra en EUR; no se convierte ni suma automáticamente a USDT. Los gastos operativos aún no están incorporados.</p></section>
 <section className={panel}><h2 className="font-bold">Rentabilidad diaria cotizada de remesas (USDT)</h2><p className="text-xs text-zinc-400">Todas las monedas de origen; no es utilidad realizada. Se muestran hasta los últimos 31 días con actividad del período.</p>{report.daily.slice(-31).map(d=><div key={d.day} className="grid grid-cols-[90px_1fr_100px] items-center gap-2 text-xs"><span>{d.day}</span><div className="h-3 rounded bg-zinc-800">{d.quoted_profit_usdt!==null&&<div className={'h-3 rounded '+(Number(d.quoted_profit_usdt)<0?'bg-red-500':'bg-[#D4AF37]')} style={{width:Math.abs(Number(d.quoted_profit_usdt))/max*100+'%'}}/>}</div><span className="text-right">{money(d.quoted_profit_usdt)}</span></div>)}{!report.daily.length&&<p className="text-zinc-400 text-sm">Sin remesas completadas en el período.</p>}</section>
 </>}
 <a className="inline-block rounded-lg border border-[#D4AF37]/50 px-4 py-2 text-[#D4AF37]" href="/empresa/billeteras">Ver agentes y liquidaciones</a>
 </div></main>
}
