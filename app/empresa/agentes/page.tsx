import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { Users, UserPlus, Wallet, Coins, ArrowLeftRight, ChevronRight, Search, TrendingUp, Clock, Settings, ChevronLeft } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import NotificationBell from '@/components/notification-bell'
import { SubmitButton } from '@/components/ui/submit-button'

export const metadata: Metadata = {title:'Agentes · FIVIP PRO'}
const company='4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'
const base='/empresa/agentes'
const field='min-w-0 w-full rounded-xl border border-zinc-700 bg-[#101010] px-3 py-3 text-sm text-white'
const primary='inline-flex items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-4 py-3 text-sm font-bold text-black'
const secondary='inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-[#202020] px-3 py-3 text-sm font-semibold text-[#D4AF37] hover:border-[#D4AF37]/60'
const panel='rounded-2xl border border-zinc-800 bg-[#181818] p-4 sm:p-5'
type Agent={id:string;display_name:string;status:string;created_at:string;current_usdt:number;pending_usdt:number;pending_count:number;paid_usdt:number;closed_without_payment:number;pending_receipts:number;completed_total:number;pending_remittances:number;latest_remittance:string|null;receipt_balances:{currency:string;balance:number}[];analytics:{operations:number;valued:number;profit:number|null;commission:number|null}|null}
type Overview={period_start:string;period_end:string;today:string;general_commission_pct:number|null;agents:Agent[]}
const num=(v:unknown)=>Number(v??0)
const money=(v:unknown)=>num(v).toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:2})
const shortDate=(v:string)=>new Date(v.slice(0,10)+'T12:00:00Z').toLocaleDateString('es-PE',{day:'2-digit',month:'short',year:'numeric',timeZone:'America/Lima'})
const query=(id:string)=>'?agente='+encodeURIComponent(id)
const statuses:Record<string,string>={active:'Activo',suspended:'Suspendido',blocked:'Bloqueado'}
function Status({status}:{status:string}){return <span className={'shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold '+(status==='active'?'bg-green-950 text-green-300':status==='suspended'?'bg-amber-950 text-amber-300':'bg-red-950 text-red-300')}>{statuses[status]??status}</span>}
function profit(a:Agent){return a.analytics&&a.analytics.operations>0&&a.analytics.valued===0?'Por conciliar':money(a.analytics?.profit)+' USDT'}
function Metric({label,value,detail,highlight=false}:{label:string;value:string;detail?:string;highlight?:boolean}){return <div className={panel+' min-w-0'}><p className="text-xs text-zinc-400">{label}</p><p className={'mt-2 break-words text-lg font-bold tabular-nums sm:text-2xl '+(highlight?'text-[#D4AF37]':'text-white')}>{value}</p>{detail&&<p className="mt-1 text-xs text-zinc-500">{detail}</p>}</div>}
async function access(){
 const db=await createClient()
 if(!db)throw Error('Servicio no disponible')
 const {data:{user}}=await db.auth.getUser()
 if(!user)redirect('/login')
 const {data,error}=await db.rpc('fivip_can_manage_company',{p_company_id:company})
 if(error||data!==true)redirect('/empresa')
 return db
}
async function authorize(form:FormData){
 'use server'
 const db=await access()
 const email=String(form.get('email')??'').trim().toLowerCase()
 const name=String(form.get('display_name')??'').trim()
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||name.length<3||name.length>120)redirect(base+'?resultado=invalido')
 const {data,error}=await db.rpc('fivip_authorize_agent',{p_email:email,p_display_name:name})
 if(error||!data)redirect(base+'?resultado='+(error?.message.includes('verificar su correo')?'no_registrado':error?.message.includes('ya esta registrado')?'duplicado':error?.message.includes('empresarial')?'empresarial':'error'))
 redirect(base+query(String(data))+'&resultado=creado')
}
async function changeStatus(form:FormData){
 'use server'
 const db=await access()
 const id=String(form.get('agent')??''),status=String(form.get('status')??'')
 if(!['active','suspended','blocked'].includes(status))redirect(base+'?resultado=invalido')
 const {data:agent}=await db.from('fivip_agents').select('id').eq('company_id',company).eq('id',id).maybeSingle()
 if(!agent)redirect(base+'?resultado=invalido')
 const {error}=await db.rpc('fivip_set_agent_status',{p_agent_id:id,p_status:status})
 redirect(base+query(id)+'&resultado='+(error?'error':'actualizado'))
}
async function commission(form:FormData){
 'use server'
 const db=await access()
 const id=String(form.get('agent')??''),channel=String(form.get('channel')??''),raw=String(form.get('pct')??'').trim()
 const value=raw===''?null:Number(raw)
 if(value!==null&&(!Number.isFinite(value)||value<0||value>=100||!/^\d{1,2}(\.\d{1,4})?$/.test(raw)))redirect(base+query(id)+'&resultado=invalido')
 const {data:agent}=await db.from('fivip_agents').select('id').eq('company_id',company).eq('id',id).maybeSingle()
 if(!agent)redirect(base+'?resultado=invalido')
 const {error}=await db.rpc('fivip_set_agent_commission',{p_agent_id:id,p_channel_id:channel,p_commission_pct:value})
 redirect(base+query(id)+'&resultado='+(error?'error':'comision'))
}

export default async function Page({searchParams}:{searchParams:Promise<{agente?:string;q?:string;estado?:string;resultado?:string}>}){
 const db=await access()
 const params=await searchParams
 const [res,admin]=await Promise.all([db.rpc('fivip_admin_agent_overview',{p_company_id:company}),db.rpc('fivip_is_super_admin')])
 if(res.error||!res.data)throw Error('No se pudo consultar el panel de agentes')
 const overview=res.data as Overview, agents=overview.agents??[]
 const selected=agents.find(a=>a.id===params.agente)
 const q=typeof params.q==='string'?params.q.trim().slice(0,120):''
 const state=['active','suspended','blocked'].includes(params.estado??'')?params.estado:''
 const list=agents.filter(a=>a.display_name.toLocaleLowerCase('es').includes(q.toLocaleLowerCase('es'))&&(!state||a.status===state))
 const total=(key:'current_usdt'|'pending_usdt'|'pending_count'|'pending_receipts'|'closed_without_payment')=>agents.reduce((s,a)=>s+num(a[key]),0)
 const valued=agents.reduce((s,a)=>s+num(a.analytics?.valued),0), operations=agents.reduce((s,a)=>s+num(a.analytics?.operations),0), netProfit=agents.reduce((s,a)=>s+num(a.analytics?.profit),0)
 const messages:Record<string,string>={creado:'Agente autorizado correctamente.',actualizado:'Estado del agente actualizado.',comision:'Comisión por canal guardada.',no_registrado:'El usuario debe registrarse y verificar su correo.',duplicado:'Ese usuario ya es agente.',empresarial:'El usuario ya pertenece a una cuenta empresarial.',invalido:'Revisa los datos ingresados.',error:'No se pudo completar la operación.'}
 const result=params.resultado?messages[params.resultado]:null
 const good=['creado','actualizado','comision'].includes(params.resultado??'')
 const extras=selected?await Promise.all([db.from('fivip_remittance_channels').select('id,display_name,currency_code,receive_enabled').eq('company_id',company).order('display_name'),db.from('fivip_agent_commission_rules').select('channel_id,commission_pct').eq('company_id',company).eq('agent_id',selected.id)]):null
 return <main className="min-h-dvh bg-[#101010] text-white p-3 sm:p-8"><div className="mx-auto max-w-6xl space-y-5">
  <header className="flex items-center justify-between gap-3"><a href={selected?base:'/empresa'} className="flex items-center gap-1 text-sm text-[#D4AF37]"><ChevronLeft size={18}/>{selected?'Todos los agentes':'Panel empresarial'}</a><NotificationBell/></header>
  <div className="flex flex-wrap items-center justify-between gap-3"><div className="min-w-0"><h1 className="break-words text-2xl font-bold sm:text-3xl">{selected?selected.display_name:'Agentes'}</h1><p className="mt-1 text-sm text-zinc-400">Quincena: {shortDate(overview.period_start)} – {shortDate(overview.period_end)}</p></div>{selected?<Status status={selected.status}/>:<a href="#autorizar" className={primary}><UserPlus size={17}/> Nuevo agente</a>}</div>
  {result&&<p role="status" className={panel+' '+(good?'text-green-300':'text-amber-300')}>{result}</p>}
  {!selected?<><section className="grid grid-cols-2 gap-2 sm:grid-cols-4">
   <Metric label="Agentes activos" value={agents.filter(a=>a.status==='active').length+' / '+agents.length} detail="Directorio" highlight/>
   <Metric label="Comisión quincenal" value={money(total('current_usdt'))+' USDT'} detail="Acumulada, aún abierta"/>
   <Metric label="Liquidaciones por pagar" value={money(total('pending_usdt'))+' USDT'} detail={total('pending_count')+' pendientes'} highlight/>
   <Metric label="Ganancia FIVIP · remesas" value={operations>0&&valued===0?'Por conciliar':money(netProfit)+' USDT'} detail={valued<operations?'Parcial: '+valued+' / '+operations+' conciliadas':'Quincena actual'}/>
  </section>
  {total('closed_without_payment')!==0&&<p className="rounded-xl border border-amber-600/30 bg-amber-950/20 p-3 text-sm text-amber-300">Comisiones de períodos cerrados por revisar: {money(total('closed_without_payment'))} USDT.</p>}
  <div className="grid grid-cols-2 gap-2"><a href="/empresa/comisiones" className={secondary}><Coins size={18}/> Liquidaciones</a><a href="/empresa/encomiendas/agentes" className={secondary}><Coins size={18}/> Ganancias de encomiendas</a><a href="/empresa/billeteras" className={secondary}><Wallet size={18}/> Recepciones ({total('pending_receipts')})</a></div>
  <form method="GET" action={base} className="flex flex-wrap items-end gap-2"><label className="min-w-0 flex-1"><span className="sr-only">Buscar agente</span><input name="q" defaultValue={q} placeholder="Buscar agente…" className={field}/></label><label className="min-w-[120px]"><span className="sr-only">Estado</span><select name="estado" defaultValue={state??''} className={field}><option value="">Todos</option><option value="active">Activos</option><option value="suspended">Suspendidos</option><option value="blocked">Bloqueados</option></select></label><button className={secondary} aria-label="Buscar"><Search size={18}/></button>{(q||state)&&<a href={base} className="text-sm text-[#D4AF37]">Limpiar</a>}</form>
  <section className="grid gap-3 lg:grid-cols-2">{list.map(a=><a key={a.id} href={base+query(a.id)} className={panel+' min-w-0 block hover:border-[#D4AF37]/50'}>
    <div className="flex items-center gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#D4AF37]/15 text-[#D4AF37]"><Users size={20}/></span><h2 className="min-w-0 flex-1 break-words font-bold">{a.display_name}</h2><Status status={a.status}/></div>
    <div className="mt-4 grid grid-cols-2 gap-3 border-t border-zinc-800 pt-4"><div><p className="text-xs text-zinc-400">Comisión actual</p><p className="mt-1 break-words text-lg font-bold text-green-400">{money(a.current_usdt)} USDT</p></div><div><p className="text-xs text-zinc-400">Ganancia FIVIP · remesas</p><p className="mt-1 break-words text-lg font-bold text-[#D4AF37]">{profit(a)}</p>{a.analytics&&a.analytics.valued<a.analytics.operations&&<p className="text-xs text-amber-300">Parcial · sin conciliar: {a.analytics.operations-a.analytics.valued}</p>}</div><div><p className="text-xs text-zinc-400">Remesas completadas · quincena</p><p className="font-semibold">{a.analytics?.operations??0}</p></div><div><p className="text-xs text-zinc-400">Por pagar</p><p className="font-semibold">{money(a.pending_usdt)} USDT</p></div></div>
    <div className="mt-4 flex items-center justify-between gap-2 border-t border-zinc-800 pt-3 text-sm"><span className="text-zinc-400">{a.pending_receipts} recepciones · {a.pending_remittances} remesas pendientes</span><ChevronRight size={18} className="shrink-0 text-[#D4AF37]"/></div>
  </a>)}</section>{!list.length&&<p className="py-6 text-center text-zinc-400">No se encontraron agentes.</p>}
  <section id="autorizar" className={panel+' scroll-mt-4'}><h2 className="font-bold text-[#D4AF37]">Autorizar agente</h2><p className="mt-1 text-xs text-zinc-400">Debe tener una cuenta con correo verificado.</p><form action={authorize} className="mt-4 grid gap-3 sm:grid-cols-2"><label className="text-sm">Nombre completo<input className={field+' mt-1'} name="display_name" required minLength={3} maxLength={120}/></label><label className="text-sm">Correo registrado<input className={field+' mt-1'} type="email" name="email" required/></label><SubmitButton className={primary+' sm:col-span-2'} label="Autorizar agente" pendingLabel="Autorizando…"/></form></section>
  </>:<>
  <section className="grid grid-cols-2 gap-2 sm:grid-cols-4"><Metric label="Comisión actual" value={money(selected.current_usdt)+' USDT'} highlight/><Metric label="Por liquidar" value={money(selected.pending_usdt)+' USDT'} detail={selected.pending_count+' cierres pendientes'}/><Metric label="Comisiones pagadas" value={money(selected.paid_usdt)+' USDT'} detail="Histórico"/><Metric label="Ganancia FIVIP · remesas" value={profit(selected)} detail={(selected.analytics?.valued??0)+' / '+(selected.analytics?.operations??0)+' conciliadas'}/></section>
  {num(selected.closed_without_payment)!==0&&<p className="rounded-xl border border-amber-600/40 bg-amber-950/20 p-3 text-sm text-amber-300">Comisiones cerradas que requieren revisión: {money(selected.closed_without_payment)} USDT.</p>}
  <section className={panel}><div className="flex items-center justify-between"><h2 className="flex items-center gap-2 font-bold"><ArrowLeftRight size={19} className="text-[#D4AF37]"/> Remesas</h2>{admin.data===true&&<a href={'/remittances/historial'+query(selected.id)} className="text-sm text-[#D4AF37]">Historial →</a>}</div><div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3"><div><p className="text-zinc-400">Completadas en la quincena</p><p className="text-xl font-bold">{selected.analytics?.operations??0}</p></div><div><p className="text-zinc-400">Pendientes</p><p className="text-xl font-bold">{selected.pending_remittances}</p></div><div><p className="text-zinc-400">Completadas históricas</p><p className="text-xl font-bold">{selected.completed_total}</p></div></div><p className="mt-3 text-xs text-zinc-500">Último registro: {selected.latest_remittance?new Date(selected.latest_remittance).toLocaleString('es-PE',{timeZone:'America/Lima'}):'Sin remesas registradas'}</p></section>
  <section className={panel}><h2 className="flex items-center gap-2 font-bold"><Wallet size={19} className="text-[#D4AF37]"/> Recepciones y saldo</h2><p className="mt-1 text-xs text-zinc-400">Saldos independientes de la comisión de remesas.</p><div className="mt-3 grid grid-cols-2 gap-2">{selected.receipt_balances.length?selected.receipt_balances.map(b=><div key={b.currency} className="rounded-xl bg-[#242424] p-3"><p className={'break-words text-lg font-bold '+(num(b.balance)<0?'text-red-400':'text-green-400')}>{money(b.balance)} {b.currency}</p><p className="text-xs text-zinc-400">{num(b.balance)>0?'A favor del agente':num(b.balance)<0?'A favor de FIVIP':'Sin saldo'}</p></div>):<p className="col-span-2 text-sm text-zinc-400">Sin movimientos de recepción.</p>}</div><p className="mt-3 text-sm text-zinc-300">{selected.pending_receipts} recepciones pendientes de aprobación</p></section>
  <section className="grid grid-cols-1 gap-2 sm:grid-cols-2"><a className={primary} href={'/empresa/comisiones'+query(selected.id)}><Coins size={18}/> Ver comisiones y liquidaciones</a><a className={secondary} href={'/empresa/billeteras'+query(selected.id)}><Wallet size={18}/> Recepciones y estado de cuenta</a></section>
  <details className={panel}><summary className="cursor-pointer font-bold text-[#D4AF37]">Configurar comisiones de remesas</summary><p className="mt-3 text-sm text-zinc-400">Comisión general de FIVIP: <strong className="text-white">{overview.general_commission_pct??'No definida'}{overview.general_commission_pct!==null?'%':''}</strong>. Los cambios especiales se aplican por canal; no modifican los movimientos ya registrados.</p>{extras?.some(x=>x.error)?<p className="mt-3 text-amber-300">No se pudo consultar la configuración.</p>:<div className="mt-3 space-y-2">{(extras?.[0].data??[]).filter(c=>c.receive_enabled).map(c=>{const rule=(extras?.[1].data??[]).find(r=>r.channel_id===c.id);return <form key={c.id} action={commission} className="grid grid-cols-[minmax(0,1fr)_95px_auto] items-end gap-2 rounded-xl border border-zinc-800 p-3"><input type="hidden" name="agent" value={selected.id}/><input type="hidden" name="channel" value={c.id}/><div className="min-w-0"><p className="break-words text-sm font-semibold">{c.display_name}</p><p className="text-xs text-zinc-400">{rule?'Especial: '+rule.commission_pct+'%':'General'}</p></div><label className="text-xs text-zinc-400">Comisión %<input name="pct" type="number" min="0" max="99.9999" step=".0001" defaultValue={rule?.commission_pct??''} placeholder="General" className={field+' mt-1 px-2'}/></label><SubmitButton className={secondary+' px-2'} label="Guardar" pendingLabel="…"/></form>})}<p className="text-xs text-zinc-500">Deja vacío el porcentaje para usar la comisión general vigente.</p></div>}</details>
  <details className={panel}><summary className="cursor-pointer font-bold text-[#D4AF37]">Estado y acceso</summary><p className="mt-3 text-xs text-zinc-400">Autorizado el {new Date(selected.created_at).toLocaleDateString('es-PE',{timeZone:'America/Lima'})}</p><form action={changeStatus} className="mt-3 flex flex-wrap items-end gap-2"><input type="hidden" name="agent" value={selected.id}/><label className="min-w-0 flex-1 text-sm">Estado del agente<select name="status" className={field+' mt-1'} defaultValue={selected.status}><option value="active">Activo</option><option value="suspended">Suspendido</option><option value="blocked">Bloqueado</option></select></label><SubmitButton className={secondary} label="Guardar estado" pendingLabel="Guardando…"/></form></details>
  </>}
 </div></main>
}
