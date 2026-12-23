import {ReceptionScanner} from '@/components/encomiendas/reception-scanner'
import type {Metadata} from 'next'
import Link from 'next/link'
import {redirect} from 'next/navigation'
import {revalidatePath} from 'next/cache'
import {ArrowLeft,Package,Truck,ClipboardList,FileText,Wallet,CheckCircle2,AlertTriangle,CalendarDays} from 'lucide-react'
import {createClient} from '@/lib/supabase/server'
import {loadDispatchPayments} from '@/lib/shipment-dispatch-payment'
import {SubmitButton} from '@/components/ui/submit-button'
import {SelectAll} from './select-all'

export const metadata:Metadata={title:'Almacén y despachos · FIVIP PRO'}
export const dynamic='force-dynamic'
const company='4b3e0add-49d9-4657-9952-2ba6c3ee3c7a',path='/empresa/encomiendas/almacen'
const panel='rounded-2xl border border-zinc-800 bg-[#181818] p-4 sm:p-5'
const primary='inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-4 py-3 text-sm font-bold text-black'
const secondary='inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-[#242424] px-3 py-2 text-sm font-semibold text-[#D4AF37]'
const field='w-full min-w-0 rounded-xl border border-zinc-700 bg-[#101010] px-3 py-3 text-sm text-white'
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const todayLima=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Lima',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
const valid=(s:unknown):s is string=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s&&s>='2020-01-01'
function nextThursday(today:string){const d=new Date(today+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+((4-d.getUTCDay()+7)%7));return d.toISOString().slice(0,10)}
function previousDay(s:string){const d=new Date(s+'T12:00:00Z');d.setUTCDate(d.getUTCDate()-1);return d.toISOString().slice(0,10)}
const dateLabel=(s:string)=>new Intl.DateTimeFormat('es-PE',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'}).format(new Date(s+'T12:00:00Z'))
const fmt=(n:number|null|undefined)=>Number(n??0).toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:2})
type Row={id:string;code:string;recipient:string;city:string;region:string|null;status:string;received:string|null;departure:string|null;estimated:string|null;packages:number;physical:number;volumetric:number;fob:number|null;reviewed:boolean|null;measured:boolean;declared:boolean;guides:number;accounted:boolean}
type Overview={assigned:Row[];pending:Row[];assigned_count:number;pending_count:number;prereg_count:number;closed:boolean}
type FinancialRow={id:string;quoted:number|null;paid:number;balance:number|null;profit:number|null;ready?:boolean}
type Report={shipments:number;packages:number;physical:number;volumetric:number;quoted:number;paid:number;balance:number;recognized_profit:number;recognized:number;unknown_quotes:number;details:FinancialRow[]}
async function access(){const db=await createClient();if(!db)throw Error('Servicio no disponible');const {data:{user}}=await db.auth.getUser();if(!user)redirect('/login');const [a,b]=await Promise.all([db.rpc('fivip_is_super_admin'),db.rpc('fivip_can_manage_company',{p_company_id:company})]);if(a.error||b.error||a.data!==true||b.data!==true)redirect('/empresa');return db}
async function move(form:FormData){
 'use server'
 const db=await access(),date=String(form.get('departure')??''),mode=String(form.get('mode')??''),ids=form.getAll('shipment').map(String)
 if(!valid(date))redirect(path+'?estado=invalido')
 const back=path+'?salida='+date+'&estado='
 if(date<todayLima()||!['assign','remove'].includes(mode)||ids.length<1||ids.length>100||new Set(ids).size!==ids.length||ids.some(id=>!uuid.test(id)))redirect(back+'invalido')
 const r=await db.rpc('fivip_warehouse_move_batch',{p_company_id:company,p_ids:ids,p_from:mode==='remove'?date:null,p_to:mode==='assign'?date:null})
 if(r.error||Number(r.data)!==ids.length)redirect(back+'error')
 revalidatePath(path);revalidatePath('/encomiendas/manifiestos');revalidatePath('/encomiendas/listado');revalidatePath('/empresa/encomiendas');revalidatePath('/empresa/encomiendas/cierre')
 redirect(back+(mode==='assign'?'asignado':'retirado'))
}
const msg:Record<string,string>={asignado:'Encomiendas asignadas a la salida. No se cambió su estado de seguimiento.',retirado:'Encomiendas retiradas de la salida. Permanecen disponibles en almacén.',invalido:'Selecciona al menos una encomienda y una fecha vigente.',error:'No se guardó ningún cambio. Revisa si alguna encomienda ya tiene guía, registro financiero, fecha incompatible o cierre.'}
function Metric({label,value,detail}:{label:string;value:string;detail?:string}){return <div className="min-w-0 rounded-xl border border-zinc-800 bg-[#141414] p-3"><p className="text-xs text-zinc-400">{label}</p><p className="mt-1 break-words text-xl font-bold tabular-nums sm:text-2xl">{value}</p>{detail&&<p className="mt-1 text-xs text-zinc-500">{detail}</p>}</div>}
function Flag({ok,label}:{ok:boolean;label:string}){return <span className={'inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs '+(ok?'bg-green-950/70 text-green-300':'bg-amber-950/70 text-amber-300')}>{ok?<CheckCircle2 size={13}/>:<AlertTriangle size={13}/>} {label}</span>}
function eligible(row:Row,date:string,closed:boolean,today:string){return !closed&&date>=today&&['Recibida','En preparación'].includes(row.status)&&!!row.received&&row.received<=date&&!row.guides&&!row.accounted&&(!!row.departure||!row.estimated||row.estimated>=date)}
async function loadPendingPayments(db:Awaited<ReturnType<typeof access>>, ids:string[]){
 const result=new Map<string,FinancialRow>()
 for(let i=0;i<ids.length;i+=30){
  const batch=ids.slice(i,i+30)
  const [quotes,entries]=await Promise.all([
   db.from('encomiendas').select('id,importe_cobro_usd',{count:'exact'}).eq('company_id',company).in('id',batch),
   db.from('fivip_shipment_cash_entries').select('shipment_id,amount_usd,reversal_of',{count:'exact'}).eq('company_id',company).eq('kind','payment').in('shipment_id',batch),
  ])
  // Never display "paid" if rows are missing, inaccessible or truncated.
  if(quotes.error||entries.error||quotes.count!==quotes.data?.length||entries.count!==entries.data?.length||quotes.data?.length!==batch.length)continue
  for(const quote of quotes.data??[]){
   const paid=Math.round((entries.data??[]).filter(e=>e.shipment_id===quote.id).reduce((sum,e)=>sum+(e.reversal_of?-1:1)*Number(e.amount_usd),0)*100)/100
   const quoted=quote.importe_cobro_usd==null?null:Number(quote.importe_cobro_usd)
   if(!Number.isFinite(paid)||(quoted!==null&&!Number.isFinite(quoted)))continue
   result.set(quote.id,{id:quote.id,quoted,paid,balance:quoted===null?null:Math.max(0,Math.round((quoted-paid)*100)/100),profit:null})
  }
 }
 return result
}
function PaymentSummary({f}:{f?:FinancialRow}){
 if(!f)return <Flag ok={false} label="Cobro sin verificar"/>
 const complete=f.ready===true
 return <div className="grid gap-2 rounded-lg border border-zinc-800 p-2 text-sm">
  <Flag ok={complete} label={f.quoted===null||f.balance===null?'Sin cotización':complete?'Cobro completo':f.paid>0?'Pago parcial':'Pendiente de pago'}/>
  <div className="grid grid-cols-3 gap-1 text-xs">
   <div><p className="text-zinc-400">Cotizado</p><p className="font-semibold">{f.quoted===null?'—':'US$ '+fmt(f.quoted)}</p></div>
   <div><p className="text-zinc-400">Cobrado</p><p className="font-semibold text-green-300">US$ {fmt(f.paid)}</p></div>
   <div><p className="text-zinc-400">Saldo</p><p className={'font-semibold '+(complete?'text-green-300':'text-amber-300')}>{f.balance===null?'—':'US$ '+fmt(f.balance)}</p></div>
  </div>
 </div>
}
function ShipmentList({rows,date,mode,closed,today,count,finance}:{rows:Row[];date:string;mode:'assign'|'remove';closed:boolean;today:string;count:number;finance:Map<string,FinancialRow>}){
 const movable=rows.filter(r=>eligible(r,date,closed,today)).length
 return <form action={move} className={panel+' space-y-3'}>
 <input type="hidden" name="departure" value={date}/><input type="hidden" name="mode" value={mode}/>
 <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="flex items-center gap-2 font-bold">{mode==='assign'?<Package size={19} className="text-[#D4AF37]"/>:<Truck size={19} className="text-[#D4AF37]"/>}{mode==='assign'?'Registradas sin salida':'Encomiendas de esta salida'}</h2><p className="text-xs text-zinc-400">{count} registradas · {movable} seleccionables en esta vista</p></div>{movable>0&&<SelectAll/>}</div>
 {count>rows.length&&<p className="text-xs text-amber-300">Mostrando las primeras {rows.length} de {count}. Puede haber registros adicionales fuera de esta vista.</p>}
 {rows.length===0?<p className="rounded-xl border border-dashed border-zinc-700 p-5 text-center text-sm text-zinc-400">{mode==='assign'?'No hay encomiendas registradas sin fecha de salida.':'Todavía no hay encomiendas en esta salida.'}</p>:rows.map(r=>{
 const selectable=eligible(r,date,closed,today),f=finance.get(r.id)
 return <article key={r.id} className="space-y-2 rounded-xl border border-zinc-800 bg-[#121212] p-3">
 <div className="flex items-start gap-3">{selectable&&<label className="flex min-h-10 shrink-0 items-center"><input type="checkbox" name="shipment" value={r.id} aria-label={'Seleccionar '+r.code} className="h-5 w-5 accent-[#D4AF37]"/></label>}<div className="min-w-0 flex-1"><p className="break-words font-bold text-[#D4AF37]">{r.code}</p><p className="break-words text-sm">{r.recipient}</p><p className="break-words text-xs text-zinc-400">{[r.city,r.region].filter(Boolean).join(', ')} · {r.status}</p></div><span className="shrink-0 rounded-lg bg-zinc-800 px-2 py-1 text-xs">{r.packages} paq.</span></div>
 <div className="grid grid-cols-2 gap-2 text-sm"><div><p className="text-xs text-zinc-500">Físico</p><p>{fmt(r.physical)} kg</p></div><div><p className="text-xs text-zinc-500">Volumétrico</p><p>{fmt(r.volumetric)} kg</p></div></div>
 <div className="flex flex-wrap gap-1.5"><Flag ok={r.measured} label={r.measured?'Medidas completas':'Revisar medidas'}/><Flag ok={r.declared} label={r.declared?'FOB conciliado':'Revisar declaración'}/><Flag ok={!!r.reviewed} label={r.reviewed?'Revisada':'Sin marcar revisión'}/></div>
 <PaymentSummary f={f}/>{f?.ready!==true&&<p className="text-xs font-semibold text-red-400">No autorizada para despacho · pago completo obligatorio</p>}
 <p className="text-xs text-zinc-400">Recepción: {r.received??'Sin fecha registrada'}</p><p className="text-xs text-zinc-400">{r.guides>0?r.guides+' guía(s) ZOOM vinculadas':'Sin guía ZOOM (se asigna después)'}{r.accounted?' · Registro financiero existente':''}</p>
 {!selectable&&<p className="text-xs text-zinc-500">{closed?'Salida con cierre financiero':date<today?'Salida pasada: consulta histórica':r.guides||r.accounted?'Protegida: guía o registro financiero existente':!r.received?'Falta confirmar la fecha de recepción':!['Recibida','En preparación'].includes(r.status)?'Estado de despacho avanzado':'Revisa las fechas de recepción y llegada estimada'}</p>}
 <div className="flex flex-wrap gap-2 text-xs font-medium text-[#D4AF37]"><Link className="rounded-md border border-zinc-700 px-2 py-2" href={'/encomiendas/documentos/'+r.id+'/declaracion'}>Declaración</Link><Link className="rounded-md border border-zinc-700 px-2 py-2" href={'/encomiendas/documentos/'+r.id+'/etiqueta'}>Etiqueta + Control (A4 horizontal)</Link><Link className="rounded-md border border-zinc-700 px-2 py-2" href={'/encomiendas/documentos/'+r.id+'/comprobante'}>Comprobante</Link><Link className="rounded-md border border-zinc-700 px-2 py-2" href={'/empresa/encomiendas?envio='+r.id}>Pagos y costos</Link><Link className="rounded-md border border-zinc-700 px-2 py-2" href={'/empresa/encomiendas/pagos?envio='+r.id}>Adjuntar comprobante</Link></div>
 </article>})}
 {movable>0&&<SubmitButton className={mode==='assign'?primary+' w-full':secondary+' w-full'} label={mode==='assign'?'Asignar seleccionadas a esta salida':'Retirar seleccionadas de esta salida'} pendingLabel="Guardando..."/>}
 </form>
}
export default async function Page({searchParams}:{searchParams:Promise<{salida?:string;estado?:string}>}){
 const db=await access(),p=await searchParams,today=todayLima(),date=valid(p.salida)?p.salida:nextThursday(today)
 const [overview,report,dates,guests]=await Promise.all([db.rpc('fivip_warehouse_overview',{p_company_id:company,p_departure:date}),db.rpc('fivip_departure_control',{p_company_id:company,p_departure:date}),db.rpc('fivip_departure_dates',{p_company_id:company}),db.from('fivip_guest_preregistros').select('id',{head:true,count:'exact'}).is('accepted_id',null).is('cancelled_at',null).gt('expires_at',new Date().toISOString())])
 const data=overview.data as Overview|null,financial=report.error?null:report.data as Report|null,finance=new Map<string,FinancialRow>((financial?.details??[]).map(r=>[r.id,r]))
 const pendingIds=[...new Set([...(data?.pending??[]),...(data?.assigned??[])].map(r=>r.id))].filter(id=>!finance.has(id))
 for(const [id,row] of await loadPendingPayments(db,pendingIds))finance.set(id,row)
 const dispatch=await loadDispatchPayments([...new Set([...finance.keys(),...(data?.pending??[]).map(r=>r.id),...(data?.assigned??[]).map(r=>r.id)])])
 for(const [id,row] of dispatch)finance.set(id,{id,quoted:row.quoted,paid:row.paid,balance:row.quoted===null?null:Math.max(0,Math.round((row.quoted-row.paid)*100)/100),profit:finance.get(id)?.profit??null,ready:row.ready})
 const releaseReady=!!data&&!!financial&&financial.details.filter(r=>dispatch.get(r.id)?.ready===true).length===data.assigned_count&&financial.details.length===data.assigned_count
 const dateList=(dates.data??[]) as string[]
 return <main className="min-h-dvh bg-[#101010] p-3 text-white sm:p-8"><div className="mx-auto max-w-6xl space-y-4">
 <Link href="/empresa/encomiendas" className="inline-flex min-h-10 items-center gap-2 text-sm text-[#D4AF37]"><ArrowLeft size={17}/> Encomiendas</Link>
 <ReceptionScanner/>
 <header className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-2xl font-bold sm:text-3xl">Almacén y despachos</h1><p className="mt-1 text-sm text-zinc-400">Perú → Venezuela · Control de salida semanal</p></div><Link href="/encomiendas/nueva" className={primary}>+ Registrar encomienda</Link></header>
 <section className={panel+' space-y-3'}><div className="flex items-center gap-3"><CalendarDays size={25} className="shrink-0 text-[#D4AF37]"/><div><p className="text-xs text-zinc-400">Salida seleccionada</p><h2 className="text-lg font-bold capitalize">{dateLabel(date)}</h2><p className="text-xs text-zinc-400">{new Date(date+'T12:00:00Z').getUTCDay()===4?'Recepción habitual hasta '+dateLabel(previousDay(date))+' · 12:00 p. m.':'Fecha especial de salida'} · hora de Lima</p></div></div>
 <form method="GET" action={path} className="grid gap-2 sm:grid-cols-[1fr_auto]"><label className="text-sm"><span className="sr-only">Fecha de salida</span><input name="salida" type="date" required defaultValue={date} className={field}/></label><button className={secondary}>Consultar salida</button></form>
 {dateList.length>0&&<div className="flex flex-wrap gap-2">{[...new Set([nextThursday(today),...dateList.slice(0,7)])].map(d=><Link key={d} href={path+'?salida='+d} className={'rounded-lg px-3 py-2 text-xs '+(d===date?'bg-[#D4AF37] font-bold text-black':'border border-zinc-700 text-zinc-300')}>{d}</Link>)}</div>}</section>
 {p.estado&&msg[p.estado]&&<p role="status" className={panel+' '+(['asignado','retirado'].includes(p.estado)?'text-green-300':'text-amber-300')}>{msg[p.estado]}</p>}
 {overview.error||!data?<p role="alert" className={panel+' text-amber-300'}>No se pudo consultar el almacén. No se habilitarán movimientos hasta recuperar los datos.</p>:<>
 <div className="grid grid-cols-2 gap-2 sm:grid-cols-4"><Metric label="Pre-registros pendientes" value={guests.error?'—':String(data.prereg_count+(guests.count??0))} detail="Sin convertir"/><Metric label="Recibidas sin salida" value={String(data.pending_count)} detail="Verificar recepción"/><Metric label="Encomiendas de la salida" value={String(data.assigned_count)}/><Metric label="Paquetes de la salida" value={financial?String(financial.packages):'—'}/></div>
 <div className={panel+' space-y-3'}><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold text-[#D4AF37]">Resumen de la salida</h2><span className={'rounded-full px-3 py-1 text-xs font-bold '+(data.closed?'bg-green-950 text-green-300':'bg-zinc-800 text-zinc-300')}>{data.closed?'Con cierre financiero':'Sin cierre financiero'}</span></div>
 <div className="grid grid-cols-2 gap-2 sm:grid-cols-4"><Metric label="Peso físico" value={financial?fmt(financial.physical)+' kg':'—'}/><Metric label="Peso volumétrico" value={financial?fmt(financial.volumetric)+' kg':'—'}/><Metric label="Cobrado" value={financial?'US$ '+fmt(financial.paid):'—'}/><Metric label="Pendiente conocido" value={financial?'US$ '+fmt(financial.balance):'—'} detail={financial?.unknown_quotes?financial.unknown_quotes+' sin cotización':undefined}/></div>
 {!financial&&<p className="text-xs text-amber-300">Resumen financiero no disponible; no se asumirá un saldo de cero.</p>}
 <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4"><Link href="/encomiendas/pre-registros" className={secondary}><ClipboardList size={17}/> Pre-registros</Link>{data.assigned_count>0&&releaseReady&&<><Link href={'/encomiendas/manifiesto/'+date} className={secondary}><FileText size={17}/> Manifiesto PDF</Link><a href={'/api/encomiendas/manifiesto?fecha='+date} className={secondary} download>Exportar CSV</a></>}<Link href={'/empresa/encomiendas/cierre?salida='+date} className={secondary}><Wallet size={17}/> Cierre y ganancias</Link></div>
 {data.assigned_count>0&&!releaseReady&&<p role="alert" className="rounded-lg border border-red-800 bg-red-950/30 p-3 text-sm text-red-300">Manifiesto bloqueado. Verifica el saldo y registra los pagos completos o retira las encomiendas pendientes de esta salida.</p>}
 <p className="text-xs text-zinc-400">Puedes asignar una salida futura, pero el despacho y el manifiesto oficial requieren el pago completo. No se fía. Las encomiendas con saldo o sin cotización verificada deben quedarse en almacén.</p></div>
 <div className="grid items-start gap-4 md:grid-cols-2"><ShipmentList rows={data.pending} count={data.pending_count} date={date} mode="assign" today={today} closed={data.closed} finance={finance}/><ShipmentList rows={data.assigned} count={data.assigned_count} date={date} mode="remove" today={today} closed={data.closed} finance={finance}/></div>
 </>}
 </div></main>
}
