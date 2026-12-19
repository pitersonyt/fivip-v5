import type { Metadata } from 'next'
import { randomUUID } from 'node:crypto'
import { redirect } from 'next/navigation'
import { Wallet, Landmark, CheckCircle2, AlertTriangle, ArrowUpRight, ArrowDownLeft, ChevronLeft, ChevronRight, Clock, FileText, RefreshCw } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import NotificationBell from '@/components/notification-bell'
import { SubmitButton } from '@/components/ui/submit-button'

export const metadata: Metadata={title:'Liquidez y conciliación · FIVIP PRO'}
const company='4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'
const base='/empresa/liquidez'
const panel='rounded-2xl border border-zinc-800 bg-[#181818] p-4 sm:p-5'
const field='w-full min-w-0 rounded-xl border border-zinc-700 bg-[#101010] px-3 py-3 text-sm text-white'
const primary='inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-4 py-3 text-sm font-bold text-black'
const outlined='inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-[#202020] px-3 py-3 text-sm font-semibold text-[#D4AF37] hover:border-[#D4AF37]/60'
const countries:Record<string,string>={AR:'Argentina',CL:'Chile',CO:'Colombia',CR:'Costa Rica',EC:'Ecuador',EU:'Europa',MX:'México',PA:'Panamá',PE:'Perú',US:'Estados Unidos',VE:'Venezuela',ZZ:'Global'}
const flags:Record<string,string>={AR:'🇦🇷',CL:'🇨🇱',CO:'🇨🇴',CR:'🇨🇷',EC:'🇪🇨',EU:'🇪🇺',MX:'🇲🇽',PA:'🇵🇦',PE:'🇵🇪',US:'🇺🇸',VE:'🇻🇪',ZZ:'🌐'}
type Numeric=number|string
type Reconciliation={ledger:Numeric;observed:Numeric;difference:Numeric;at:string;note:string;movement_count:Numeric}
type Account={id:string;country_code:string;currency_code:string;channel_name:string;account_label:string;method_name:string;active:boolean;can_send:boolean;can_receive:boolean;initialized:boolean;ledger:string;movement_count:string;daily_in:Numeric;daily_out:Numeric;daily_adjustment:Numeric;daily_opening:Numeric;equivalent_usdt:Numeric|null;reference_at:string|null;latest_reconciliation:Reconciliation|null;reconciled_today:boolean}
type Group={country_code:string;currency_code:string;accounts:number;active_accounts:number;uninitialized:number;negative_accounts:number;reconciled_accounts:number;enabled_send:number;known_send:number;active_balance:Numeric;inactive_balance:Numeric;send_balance:Numeric;payout_count:number;payout_amount:Numeric;unassigned_payout:Numeric;after_payout:Numeric;incoming_count:number;incoming_amount:Numeric;daily_in:Numeric;daily_out:Numeric;daily_adjustment:Numeric;daily_opening:Numeric}
type Overview={today:string;day:string;accounts:Account[];groups:Group[];active_capital_usdt:Numeric;unvalued_active:number;reference_at:string|null}
const n=(v:unknown)=>Number(v??0)
const money=(v:unknown,currency='')=>n(v).toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:currency==='USDT'?8:2})+(currency?' '+currency:'')
const country=(code:string)=>countries[code]??code
const dateTime=(s:string)=>new Date(s).toLocaleString('es-PE',{timeZone:'America/Lima',dateStyle:'short',timeStyle:'short'})
const limaToday=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Lima',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const url=(view='saldos',date?:string,pais?:string,account?:string)=>base+'?'+new URLSearchParams({vista:view,...(date?{fecha:date}:{}),...(pais?{pais}:{}),...(account?{cuenta:account}:{})}).toString()
function Tone({value,currency}:{value:Numeric;currency:string}){return <span className={n(value)<0?'text-red-300':'text-green-400'}>{money(value,currency)}</span>}
function State({a}:{a:Account}){const rec=a.latest_reconciliation;const negative=a.initialized&&n(a.ledger)<0;const label=!a.initialized?'Sin saldo inicial':negative?'Saldo negativo':a.reconciled_today?'Conciliada hoy':rec&&n(rec.difference)!==0?'Diferencia registrada':rec?'Revisar nuevamente':'Por conciliar';return <span className={'inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold '+(a.reconciled_today&&!negative?'bg-green-950 text-green-300':'bg-amber-950 text-amber-300')}>{a.reconciled_today&&!negative?<CheckCircle2 size={13}/>:<Clock size={13}/>} {label}</span>}
function Metric({label,value,detail,color='text-white'}:{label:string;value:string;detail?:string;color?:string}){return <div className={panel+' min-w-0'}><p className="text-xs text-zinc-400">{label}</p><p className={'mt-1 break-words text-xl font-bold tabular-nums sm:text-2xl '+color}>{value}</p>{detail&&<p className="mt-1 text-xs text-zinc-500">{detail}</p>}</div>}
function Line({label,value,color='text-white'}:{label:string;value:string;color?:string}){return <div className="flex items-start justify-between gap-3 text-sm"><span className="min-w-0 text-zinc-400">{label}</span><strong className={'min-w-0 break-words text-right tabular-nums '+color}>{value}</strong></div>}
async function access(){
 const db=await createClient()
 if(!db)throw Error('Servicio no disponible')
 const {data:{user}}=await db.auth.getUser()
 if(!user)redirect('/login')
 const {data,error}=await db.rpc('fivip_can_manage_company',{p_company_id:company})
 if(error||data!==true)redirect('/empresa')
 return db
}
async function record(form:FormData){
 'use server'
 const db=await access()
 const id=String(form.get('account')??''),request=String(form.get('request')??''),count=String(form.get('movement_count')??''),book=String(form.get('ledger')??''),observed=String(form.get('observed')??'').trim(),note=String(form.get('note')??'').trim()
 if(!uuid.test(id))redirect(base+'?vista=conciliacion&resultado=invalido')
 const back=url('conciliacion',undefined,undefined,id)
 if(!uuid.test(request)||!/^\d+$/.test(count)||!/^[-]?\d{1,30}(\.\d{1,8})?$/.test(book)||!/^[-]?\d{1,15}(\.\d{1,8})?$/.test(observed)||Math.abs(Number(observed))>100000000000000||note.length>300||form.get('confirmed')!=='on')redirect(back+'&resultado=invalido')
 const {data,error}=await db.rpc('fivip_record_bank_reconciliation',{p_request_id:request,p_account_id:id,p_expected_count:count,p_expected_balance:book,p_observed_balance:observed,p_note:note})
 if(error||!data)redirect(back+'&resultado='+(error?.message.includes('saldo contable cambió')?'desactualizado':error?.message.includes('Explica la diferencia')?'nota':error?.message.includes('saldo inicial')?'inicial':'error'))
 redirect(back+'&resultado=guardado')
}

export default async function Page({searchParams}:{searchParams:Promise<{vista?:string;fecha?:string;pais?:string;cuenta?:string;resultado?:string}>}){
 const db=await access(),params=await searchParams
 const today=limaToday()
 const date=typeof params.fecha==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(params.fecha)&&Number.isFinite(Date.parse(params.fecha))&&new Date(params.fecha).toISOString().slice(0,10)===params.fecha&&params.fecha<=today&&params.fecha>='2020-01-01'?params.fecha:today
 const view=['saldos','conciliacion','movimientos'].includes(params.vista??'')?params.vista!:'saldos'
 const [res,admin]=await Promise.all([db.rpc('fivip_liquidity_overview',{p_company_id:company,p_day:date}),db.rpc('fivip_is_super_admin')])
 if(res.error||!res.data)throw Error('No se pudo consultar la liquidez')
 const data=res.data as Overview
 const accounts=data.accounts,groups=data.groups
 const selected=typeof params.cuenta==='string'?accounts.find(a=>a.id===params.cuenta):undefined
 const pais=groups.some(g=>g.country_code===params.pais)?params.pais:undefined
 const visible=groups.filter(g=>!pais||g.country_code===pais)
 const filteredAccounts=accounts.filter(a=>!pais||a.country_code===pais)
 const active=accounts.filter(a=>a.active)
 const reconciled=active.filter(a=>a.reconciled_today).length
 const negative=active.filter(a=>a.initialized&&n(a.ledger)<0).length
 const remaining=active.length-reconciled
 const history=selected?await db.from('fivip_bank_reconciliations').select('id,ledger_balance,observed_balance,difference,note,recorded_at,currency_code').eq('company_id',company).eq('account_id',selected.id).order('recorded_at',{ascending:false}).limit(30):null
 const messages:Record<string,string>={guardado:'Comparación de saldos guardada. No se modificó el libro bancario.',desactualizado:'El saldo cambió mientras revisabas. Consulta el nuevo saldo y vuelve a comprobarlo con tu banco.',nota:'Indica el motivo de la diferencia o escribe “Pendiente de investigar”.',inicial:'Registra el saldo inicial antes de conciliar.',invalido:'Revisa el importe y confirma que consultaste el banco.',error:'No se pudo guardar la conciliación.'}
 const message=params.resultado?messages[params.resultado]:null
 const isSuper=admin.data===true
 return <main className="min-h-dvh bg-[#101010] text-white p-3 sm:p-8"><div className="mx-auto max-w-6xl space-y-5">
  <header className="flex items-center justify-between gap-3"><a href={selected?url('conciliacion',date,pais):'/empresa'} className="flex items-center gap-1 text-sm text-[#D4AF37]"><ChevronLeft size={18}/>{selected?'Todas las cuentas':'Panel empresarial'}</a><NotificationBell/></header>
  <div className="flex flex-wrap items-center justify-between gap-2"><div className="min-w-0"><h1 className="break-words text-2xl font-bold sm:text-3xl">{selected?selected.account_label:'Liquidez bancaria'}</h1><p className="mt-1 text-sm text-zinc-400">{selected?country(selected.country_code)+' · '+selected.method_name+' · '+selected.currency_code:'Saldos, pagos pendientes y conciliación bancaria'}</p></div>{isSuper&&!selected&&<a href="/bank-accounts" className={outlined}><Landmark size={17}/> Cuentas</a>}{selected&&<State a={selected}/>}</div>
  {message&&<p role="status" className={panel+' '+(params.resultado==='guardado'?'text-green-300':'text-amber-300')}>{message}</p>}
  {selected?<><section className="grid grid-cols-2 gap-2">
    <Metric label="Saldo contable actual" value={selected.initialized?money(selected.ledger,selected.currency_code):'Sin inicializar'} color={n(selected.ledger)<0?'text-red-300':'text-[#D4AF37]'}/>
    <Metric label="Último saldo bancario consultado" value={selected.latest_reconciliation?money(selected.latest_reconciliation.observed,selected.currency_code):'Sin registro'} detail={selected.latest_reconciliation?dateTime(selected.latest_reconciliation.at):undefined}/>
    {selected.latest_reconciliation&&<><Metric label="Diferencia en última revisión" value={money(selected.latest_reconciliation.difference,selected.currency_code)} color={n(selected.latest_reconciliation.difference)===0?'text-green-400':'text-amber-300'}/><Metric label="Saldo contable de esa revisión" value={money(selected.latest_reconciliation.ledger,selected.currency_code)} detail="Histórico"/></>}
  </section>
  <section className={panel}><h2 className="font-bold text-[#D4AF37]">Conciliar cuenta</h2><p className="mt-2 text-sm text-zinc-400">Consulta el saldo real en el banco o billetera. El sistema lo compara con el saldo de FIVIP y guarda la revisión; no modifica dinero ni movimientos.</p>
  {!selected.initialized?<div className="mt-4 rounded-xl border border-amber-700/40 p-3 text-amber-300">Esta cuenta necesita un saldo inicial registrado.{isSuper&&<a href="/bank-accounts/saldos" className="mt-2 block underline">Registrar saldo inicial →</a>}</div>:<form action={record} className="mt-4 space-y-4">
   <input type="hidden" name="account" value={selected.id}/><input type="hidden" name="request" value={randomUUID()}/><input type="hidden" name="movement_count" value={selected.movement_count}/><input type="hidden" name="ledger" value={selected.ledger}/>
   <label className="block text-sm">Saldo real del banco ({selected.currency_code})<input className={field+' mt-2 text-xl font-bold'} name="observed" type="number" step="any" min="-100000000000000" max="100000000000000" required placeholder="0.00"/></label>
   <label className="block text-sm">Observación (obligatoria si hay diferencia)<textarea className={field+' mt-2'} name="note" maxLength={300} rows={3} placeholder="Motivo de la diferencia o pendiente de investigar"/></label>
   <label className="flex items-start gap-3 text-sm text-zinc-300"><input type="checkbox" name="confirmed" required className="mt-1 accent-[#D4AF37]"/> Confirmo que consulté el saldo de esta cuenta en el banco o billetera.</label>
   <SubmitButton className={primary+' w-full'} label="Guardar conciliación" pendingLabel="Guardando…"/>
  </form>}</section>
  {isSuper&&<div className="grid grid-cols-1 gap-2 sm:grid-cols-2"><a href={'/bank-accounts/saldos/'+selected.id+'#movimientos'} className={outlined}><FileText size={18}/> Movimientos de la cuenta</a>{selected.initialized&&<a href={'/bank-accounts/saldos/'+selected.id+'?op=adjust'} className={outlined}><RefreshCw size={18}/> Ajuste contable manual</a>}</div>}
  <section className={panel}><h2 className="font-bold">Historial de conciliaciones</h2>{history?.error?<p className="mt-3 text-sm text-amber-300">No se pudo cargar el historial.</p>:history?.data?.length?history.data.map(r=><article key={r.id} className="mt-3 space-y-1.5 border-t border-zinc-800 pt-3"><div className="flex justify-between gap-2"><p className="text-xs text-zinc-400">{dateTime(r.recorded_at)}</p><span className={'text-xs font-bold '+(n(r.difference)===0?'text-green-400':'text-amber-300')}>{n(r.difference)===0?'Coincide':'Diferencia'}</span></div><Line label="Saldo FIVIP" value={money(r.ledger_balance,r.currency_code)}/><Line label="Saldo real" value={money(r.observed_balance,r.currency_code)}/><Line label="Diferencia" value={money(r.difference,r.currency_code)} color={n(r.difference)===0?'text-green-400':'text-amber-300'}/>{r.note&&<p className="break-words text-xs text-zinc-400">{r.note}</p>}</article>):<p className="mt-3 text-sm text-zinc-400">Todavía no hay revisiones guardadas.</p>}</section>
  </>:<>
  <section className="grid grid-cols-2 gap-2 sm:grid-cols-4">
   <Metric label="Capital contable activo" value={money(data.active_capital_usdt,'USDT')} color="text-[#D4AF37]" detail={data.unvalued_active?data.unvalued_active+' cuentas sin valorar; total parcial':'Equivalencia estimada'}/>
   <Metric label="Cuentas activas" value={String(active.length)} detail={accounts.length+' registradas'}/>
   <Metric label="Conciliadas hoy" value={reconciled+' / '+active.length} color={remaining?'text-amber-300':'text-green-400'} detail={remaining+' por revisar'}/>
   <Metric label="Saldos negativos" value={String(negative)} color={negative?'text-red-300':'text-green-400'} detail="Contables, no bancarios"/>
  </section>
  <p className="text-xs text-zinc-500">El capital es una valoración del libro bancario, no la ganancia ni el saldo real del banco.{data.reference_at?' Referencia: '+dateTime(data.reference_at)+'.':''}</p>
  <a href={'/empresa/cierre-caja'+(view==='movimientos'?'?fecha='+date:'')} className="flex items-center justify-between gap-3 rounded-xl border border-[#D4AF37]/40 bg-[#181818] p-4 text-sm font-bold text-[#D4AF37]"><span className="flex items-center gap-2"><FileText size={19}/> Cierre diario de caja</span><ChevronRight size={18}/></a>
  <nav aria-label="Secciones de liquidez" className="grid grid-cols-3 gap-1.5 rounded-2xl border border-zinc-800 bg-[#181818] p-1.5">{[['saldos','Liquidez'],['conciliacion','Conciliar'],['movimientos','Movimientos']].map(([key,label])=><a key={key} href={url(key,date,pais)} aria-current={view===key?'page':undefined} className={'rounded-xl px-1 py-3 text-center text-xs font-semibold sm:text-sm '+(view===key?'bg-[#D4AF37] text-black':'text-zinc-300 hover:bg-zinc-800')}>{label}</a>)}</nav>
  <form method="GET" action={base} className="flex flex-wrap items-end gap-2"><input type="hidden" name="vista" value={view}/><label className="min-w-[150px] flex-1 text-xs text-zinc-400">País<select name="pais" className={field+' mt-1'} defaultValue={pais??''}><option value="">Todos los países</option>{Array.from(new Set(groups.map(g=>g.country_code))).map(code=><option key={code} value={code}>{country(code)}</option>)}</select></label>{view==='movimientos'&&<label className="min-w-[135px] flex-1 text-xs text-zinc-400">Fecha (Lima)<input type="date" name="fecha" defaultValue={date} max={today} min="2020-01-01" className={field+' mt-1'}/></label>}<button className={outlined}>Consultar</button>{pais&&<a href={url(view,date)} className="text-sm text-[#D4AF37]">Todos</a>}</form>
  {view==='saldos'&&<><p className="text-xs text-zinc-400">Saldo habilitado para pagar menos remesas ya verificadas y aún no pagadas. Es una estimación contable; no incluye depósitos sin verificar, obligaciones de agentes, otras deudas ni gastos futuros.</p>
   <section className="grid gap-3 md:grid-cols-2">{visible.map(g=>{const hasKnown=g.known_send>0;return <article key={g.country_code+g.currency_code} className={panel+' space-y-3'}><div className="flex items-center gap-2"><span className="text-xl">{flags[g.country_code]??'🌐'}</span><div className="min-w-0 flex-1"><h2 className="font-bold">{country(g.country_code)}</h2><p className="text-xs text-zinc-400">{g.active_accounts} cuentas activas · {g.currency_code}</p></div>{(g.negative_accounts>0||g.uninitialized>0||n(g.after_payout)<0)&&<span title="Revisar liquidez" className="rounded-full bg-amber-950 p-2 text-amber-300"><AlertTriangle size={16}/></span>}</div>
    <div className="rounded-xl bg-[#242424] p-3"><p className="text-xs text-zinc-400">Saldo contable activo</p><p className="mt-1 break-words text-2xl font-bold tabular-nums"><Tone value={g.active_balance} currency={g.currency_code}/></p>{g.uninitialized>0&&<p className="text-xs text-amber-300">Parcial: {g.uninitialized} sin saldo inicial</p>}</div>
    <Line label="Habilitado para pagar" value={hasKnown?money(g.send_balance,g.currency_code):'Sin saldo habilitado'}/><Line label={'Remesas por pagar ('+g.payout_count+')'} value={money(g.payout_amount,g.currency_code)} color={g.payout_count?'text-amber-300':'text-zinc-300'}/>
    <div className="border-t border-zinc-700 pt-3"><Line label="Proyección tras pagos" value={hasKnown?money(g.after_payout,g.currency_code):'No disponible'} color={n(g.after_payout)<0?'text-red-300':'text-[#D4AF37]'}/>{g.enabled_send>g.known_send&&<p className="mt-1 text-xs text-amber-300">Hay cuentas de pago sin saldo inicial.</p>}{n(g.unassigned_payout)>0&&<p className="mt-1 text-xs text-amber-300">Sin cuenta de pago asignada: {money(g.unassigned_payout,g.currency_code)}</p>}</div>
    <details><summary className="cursor-pointer text-sm font-semibold text-[#D4AF37]">Ver detalle de cuentas</summary><div className="mt-3 space-y-2"><Line label="Por recibir / verificar" value={money(g.incoming_amount,g.currency_code)}/>{n(g.inactive_balance)!==0&&<Line label="Saldo en cuentas inactivas" value={money(g.inactive_balance,g.currency_code)}/>}
    {accounts.filter(a=>a.country_code===g.country_code&&a.currency_code===g.currency_code).map(a=><a key={a.id} href={url('conciliacion',date,pais,a.id)} className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 p-3 text-sm"><div className="min-w-0"><p className="break-words font-semibold">{a.account_label}{!a.active?' · Inactiva':''}</p><p className="mt-1 text-xs text-zinc-400">{a.can_send?'Paga':a.can_receive?'Solo recibe':'No habilitada'}</p></div><div className="flex items-center gap-2"><strong className="break-words text-right">{a.initialized?money(a.ledger,a.currency_code):'Sin saldo'}</strong><ChevronRight className="shrink-0 text-[#D4AF37]" size={17}/></div></a>)}</div></details>
   </article>})}</section></>}
  {view==='conciliacion'&&<><section className={panel+' flex items-start gap-3'}><CheckCircle2 className="mt-0.5 shrink-0 text-[#D4AF37]" size={21}/><div><h2 className="font-bold">Revisión de cuentas de hoy</h2><p className="mt-1 text-sm text-zinc-400">Compara cada cuenta con el banco. Si llegan movimientos posteriores, debes revisarla nuevamente.</p><p className="mt-2 text-sm font-semibold text-[#D4AF37]">{remaining===0&&active.length>0?'Todas las cuentas activas coinciden al momento de consultar.':remaining+' cuentas activas pendientes de conciliar hoy.'}</p></div></section><section className="grid gap-3 md:grid-cols-2">{filteredAccounts.map(a=><a href={url('conciliacion',date,pais,a.id)} key={a.id} className={panel+' block hover:border-[#D4AF37]/50'}><div className="flex flex-wrap items-center justify-between gap-2"><div className="min-w-0"><h2 className="break-words font-bold">{flags[a.country_code]??'🌐'} {a.account_label}</h2><p className="text-xs text-zinc-400">{a.method_name} · {a.currency_code}{a.active?'':' · Inactiva'}</p></div><State a={a}/></div><div className="my-4 grid grid-cols-2 gap-3"><div><p className="text-xs text-zinc-400">Contable</p><p className="break-words text-lg font-bold">{a.initialized?<Tone value={a.ledger} currency={a.currency_code}/>:'Sin inicializar'}</p></div><div><p className="text-xs text-zinc-400">Último saldo real</p><p className="break-words text-lg font-bold">{a.latest_reconciliation?money(a.latest_reconciliation.observed,a.currency_code):'—'}</p></div></div><div className="flex justify-between gap-2 border-t border-zinc-800 pt-3 text-xs"><span className="text-zinc-400">{a.latest_reconciliation?'Revisada '+dateTime(a.latest_reconciliation.at):'Aún sin conciliación'}</span><span className="flex items-center gap-1 font-semibold text-[#D4AF37]">Revisar<ChevronRight size={16}/></span></div></a>)}</section>{!filteredAccounts.length&&<p className="py-4 text-center text-zinc-400">No hay cuentas en este país.</p>}</>}
  {view==='movimientos'&&<><section className={panel}><h2 className="font-bold text-[#D4AF37]">Resumen de movimientos del {date}</h2><p className="mt-1 text-sm text-zinc-400">Entradas y salidas efectivamente registradas en el libro bancario; los saldos iniciales y ajustes se muestran aparte. No suma monedas diferentes.</p></section><section className="grid gap-3 md:grid-cols-2">{visible.map(g=><article key={g.country_code+g.currency_code} className={panel+' space-y-3'}><h2 className="font-bold">{flags[g.country_code]??'🌐'} {country(g.country_code)} · {g.currency_code}</h2><div className="grid grid-cols-2 gap-2"><div className="rounded-xl bg-green-950/40 p-3"><p className="flex items-center gap-1 text-xs text-green-300"><ArrowDownLeft size={15}/> Entradas</p><p className="mt-1 break-words font-bold text-green-400">{money(g.daily_in,g.currency_code)}</p></div><div className="rounded-xl bg-red-950/40 p-3"><p className="flex items-center gap-1 text-xs text-red-300"><ArrowUpRight size={15}/> Salidas</p><p className="mt-1 break-words font-bold text-red-300">{money(g.daily_out,g.currency_code)}</p></div></div><Line label="Flujo neto" value={money(n(g.daily_in)-n(g.daily_out),g.currency_code)}/><Line label="Ajustes contables" value={money(g.daily_adjustment,g.currency_code)}/><Line label="Saldos iniciales" value={money(g.daily_opening,g.currency_code)}/>{isSuper&&<details><summary className="cursor-pointer text-sm text-[#D4AF37]">Movimientos por cuenta</summary><div className="mt-2 space-y-2">{accounts.filter(a=>a.country_code===g.country_code&&a.currency_code===g.currency_code).map(a=><a key={a.id} className="flex justify-between gap-2 rounded-lg border border-zinc-800 p-3 text-sm" href={'/bank-accounts/saldos/'+a.id+'#movimientos'}>{a.account_label}<ChevronRight size={16} className="shrink-0 text-[#D4AF37]"/></a>)}</div></details>}</article>)}</section></>}
  <div className="grid grid-cols-2 gap-2"><a href="/empresa/comisiones" className={outlined}>Comisiones</a><a href="/empresa/billeteras" className={outlined}>Saldos de agentes</a><a href="/empresa/deudas" className={outlined}>Deudas generales</a><a href="/empresa/finanzas" className={outlined}>Ganancias</a></div>
  </>}
 </div></main>
}
