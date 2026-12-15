import NotificationBell from '@/components/notification-bell'
import FinancialExport from '@/components/financial-export'
import {randomUUID} from 'node:crypto'
import {redirect} from 'next/navigation'
import {createClient} from '@/lib/supabase/server'
import {SubmitButton} from '@/components/ui/submit-button'
const company='4b3e0add-49d9-4657-9952-2ba6c3ee3c7a',path='/empresa/deudas'
const panel='rounded-xl border border-zinc-800 bg-[#181818] p-4 space-y-3'
const field='w-full rounded-lg border border-zinc-700 bg-[#101010] p-3 text-white'
const button='rounded-lg bg-[#D4AF37] p-3 font-bold text-black'
const money=(v:unknown)=>Number(v).toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:8})
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
const amountOk=(v:string)=>/^\d{1,11}(\.\d{1,8})?$/.test(v)&&Number(v)>0&&Number(v)<=1e10
const labels:Record<string,string>={pending:'Pendiente',overdue:'Vencida',settled:'Liquidada'}
type Summary={currency_code:string;receivable:string;payable:string;overdue_count:number;open_count:number}
async function access(){
 const db=await createClient();if(!db)throw Error('Servicio no disponible')
 const {data:{user}}=await db.auth.getUser();if(!user)redirect('/login')
 const a=await db.rpc('fivip_can_manage_company',{p_company_id:company});if(a.error||a.data!==true)redirect('/empresa')
 return db
}
async function operate(requestId:string,debtId:string|null,reversal:string|null,form:FormData){
 'use server'
 const db=await access(),s=(k:string)=>String(form.get(k)??'').trim()
 const desc=s('description'),amount=s('amount'),account=s('account')
 const target=path+'?'+(debtId?'deuda='+encodeURIComponent(debtId)+'&':'')+'resultado='
 if(desc.length<3||desc.length>180||s('confirmed')!=='on')redirect(target+'Confirma%20los%20datos')
 let r
 if(debtId){
  if(!uuid(debtId)||(!reversal&&(!uuid(account)||!amountOk(amount))))redirect(target+'Abono%20invalido')
  r=await db.rpc('fivip_record_general_debt_payment',{p_company_id:company,p_request_id:requestId,p_debt_id:debtId,p_account_id:reversal?null:account,p_amount:reversal?null:amount,p_description:desc,p_reversal_of:reversal})
 }else{
  const direction=s('direction'),origin=s('origin'),counterparty=s('counterparty'),currency=s('currency').toUpperCase(),due=s('due')
  if(!['receivable','payable'].includes(direction)||!['existing','cash'].includes(origin)||counterparty.length<2||counterparty.length>120||!amountOk(amount)||! /^[A-Z]{3,5}$/.test(currency)||! /^\d{4}-\d{2}-\d{2}$/.test(due)||(origin==='cash'&&!uuid(account)))redirect(target+'Datos%20invalidos')
  r=await db.rpc('fivip_create_general_debt',{p_company_id:company,p_request_id:requestId,p_direction:direction,p_origin:origin,p_counterparty:counterparty,p_currency:currency,p_principal:amount,p_due_date:due,p_description:desc,p_account_id:origin==='cash'?account:null})
 }
 redirect(target+encodeURIComponent(r.error?.message??(reversal?'Abono anulado':debtId?'Abono registrado':'Deuda registrada')))
}
export default async function Page({searchParams}:{searchParams:Promise<{resultado?:string;estado?:string;tipo?:string;pagina?:string;deuda?:string;movpagina?:string;reporte?:string}>}){
 const db=await access(),q=await searchParams
 const pageNum=(v:string|undefined)=>{const n=Number(v??1);return Number.isSafeInteger(n)&&n>0?Math.min(n,100000):1}
 const page=pageNum(q.pagina),mp=pageNum(q.movpagina)
 const status=['pending','overdue','settled'].includes(q.estado??'')?q.estado!:''
 const direction=['receivable','payable'].includes(q.tipo??'')?q.tipo!:''
 let query=db.from('fivip_general_debt_balances').select('*',{count:'exact'}).eq('company_id',company)
 if(status)query=query.eq('status',status)
 if(direction)query=query.eq('direction',direction)
 const [a,d,s]=await Promise.all([
  db.from('fivip_bank_account_valuation').select('id,account_label,method_name,currency_code,balance,active,initialized').eq('company_id',company).order('currency_code').order('account_label'),
  query.order('due_date').order('id').range((page-1)*30,page*30-1),
  db.rpc('fivip_general_debt_summary',{p_company_id:company})
 ])
 if(a.error||d.error||s.error)throw Error('No se pudieron consultar las deudas')
 const accounts=a.data??[],eligible=accounts.filter(x=>x.active&&x.initialized),debts=d.data??[],summary=(s.data??[]) as Summary[]
 const currencies=Array.from(new Set(['USD','USDT','PEN','VES','EUR',...accounts.map(x=>String(x.currency_code))])).sort()
 const selected=uuid(q.deuda)?await db.from('fivip_general_debt_balances').select('*').eq('company_id',company).eq('id',q.deuda).maybeSingle():null
 if(selected?.error)throw Error('No se pudo consultar la deuda')
 const debt=selected?.data
 const payments=debt?await db.from('fivip_general_debt_payments').select('*',{count:'exact'}).eq('company_id',company).eq('debt_id',debt.id).order('created_at',{ascending:false}).order('id',{ascending:false}).range((mp-1)*50,mp*50-1):null
 if(payments?.error)throw Error('No se pudieron consultar los abonos')
 const ids=(payments?.data??[]).filter(x=>!x.reversal_of).map(x=>x.id)
 const rev=ids.length?await db.from('fivip_general_debt_payments').select('reversal_of').eq('company_id',company).in('reversal_of',ids):null
 if(rev?.error)throw Error('No se pudieron consultar las anulaciones')
 const reversed=new Set((rev?.data??[]).map(x=>x.reversal_of))
 const bankChoices=(currency:string)=>eligible.filter(x=>x.currency_code===currency)
 const listUrl=(p:number)=>path+'?'+new URLSearchParams({pagina:String(p),estado:status,tipo:direction}).toString()
 const totalPages=Math.max(1,Math.ceil((d.count??0)/30)),mpages=Math.max(1,Math.ceil((payments?.count??0)/50))
 const today=new Date().toLocaleDateString('en-CA',{timeZone:'America/Lima',year:'numeric',month:'2-digit',day:'2-digit'})
 const exp=q.reporte==='1'?await db.rpc('fivip_debt_export',{p_company_id:company}):null
 const expData=exp&&!exp.error?exp.data as {debts:Record<string,unknown>[];payments:Record<string,unknown>[]} :null
 const cell=(v:unknown)=>v==null?'':String(v)
 const sheets=expData?[
 {name:'Deudas',header:4,numeric:[4,5,6],widths:[32,18,18,12,22,22,22,18,18,48,40],rows:[['FIVIP PRO - Deudas generales'],['Saldos actuales al '+today],['No incluye billeteras de agentes'],['Persona / empresa','Tipo','Origen','Moneda','Original','Abonado','Pendiente','Vencimiento','Estado','Descripción','Código'],...expData.debts.map(d=>[d.counterparty,d.direction==='receivable'?'Por cobrar':'Por pagar',d.origin==='existing'?'Previa':'Préstamo',d.currency_code,d.principal,d.paid,d.balance,d.due_date,labels[String(d.status)]??d.status,d.description,d.id].map(cell))]},
 {name:'Abonos',header:4,numeric:[4],widths:[28,32,18,12,22,48,40,40,40],rows:[['FIVIP PRO - Historial de abonos'],['Consulta al '+today],['Importes negativos corresponden a anulaciones'],['Fecha Lima','Persona / empresa','Tipo','Moneda','Importe','Descripción','Deuda','Código','Anulación de'],...expData.payments.map(p=>[new Date(String(p.created_at)).toLocaleString('es-PE',{timeZone:'America/Lima'}),p.counterparty,p.direction==='receivable'?'Cobro':'Pago',p.currency_code,p.amount,p.description,p.debt_id,p.id,p.reversal_of].map(cell))]}
 ]:null
 return <main className="min-h-dvh bg-[#101010] p-4 text-white sm:p-8"><div className="mx-auto max-w-6xl space-y-5">
 <div className="flex flex-wrap justify-between gap-2"><a href="/empresa" className="text-[#D4AF37]">← Panel empresarial</a><a href="/empresa/finanzas" className="text-[#D4AF37]">Finanzas y rentabilidad →</a></div>
 <div className="flex flex-wrap items-center justify-between gap-2"><h1 className="text-2xl font-bold text-[#D4AF37]">Deudas generales FIVIP</h1><NotificationBell /></div>
 <p className="text-sm text-zinc-400">Préstamos y obligaciones independientes de las billeteras de agentes. No registres aquí una deuda ya contabilizada en agentes.</p>
 {q.resultado&&<p role="status" className={panel}>{q.resultado}</p>}
 <section className={panel}><h2 className="font-bold">Reportes de deudas</h2><p className="text-sm text-zinc-400">Saldos actuales e historial completo de abonos y anulaciones, hasta 10.000 registros por hoja.</p>{sheets?<FinancialExport sheets={sheets} from={today} to={today}/>:<a href={path+'?reporte=1'} className="inline-block rounded-lg border border-[#D4AF37]/50 px-4 py-2 text-[#D4AF37]">Preparar reporte completo</a>}{exp?.error&&<p className="text-amber-400">{exp.error.message}</p>}</section>
 <section className={panel}><h2 className="font-bold">Saldos pendientes actuales</h2><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{summary.map(x=><article key={x.currency_code} className="rounded-lg bg-zinc-800 p-3 space-y-2"><p className="font-bold text-[#D4AF37]">{x.currency_code}</p><p>Por cobrar <strong className="text-green-400">{money(x.receivable)}</strong></p><p>Por pagar <strong className="text-red-400">{money(x.payable)}</strong></p><p className="text-sm text-amber-400">{x.overdue_count} vencidas · {x.open_count} abiertas</p></article>)}</div>{!summary.length&&<p>Sin deudas registradas.</p>}</section>
 {debt&&<section className={panel} id="detalle"><div className="flex flex-wrap justify-between gap-2"><h2 className="font-bold text-[#D4AF37]">{debt.counterparty} · {debt.currency_code}</h2><a href={path} className="text-zinc-400">Cerrar detalle</a></div><p>{debt.direction==='receivable'?'Por cobrar':'Por pagar'} · {labels[debt.status]??debt.status} · Vence {debt.due_date}</p><p>{debt.description}</p><div className="grid grid-cols-3 gap-2"><div>Original<p className="font-bold">{money(debt.principal)}</p></div><div>Abonado<p className="font-bold">{money(debt.paid)}</p></div><div>Pendiente<p className="font-bold text-[#D4AF37]">{money(debt.balance)}</p></div></div>
 {Number(debt.balance)>0&&<div className="rounded-lg border border-zinc-700 p-3 space-y-3"><h3 className="font-bold">Registrar {debt.direction==='receivable'?'cobro':'pago'}</h3>{bankChoices(debt.currency_code).length?<form action={operate.bind(null,randomUUID(),debt.id,null)} className="grid gap-3 sm:grid-cols-2"><label>Cuenta bancaria<select name="account" required className={field}>{bankChoices(debt.currency_code).map(x=><option key={x.id} value={x.id}>{x.account_label} · {money(x.balance)} {x.currency_code}</option>)}</select></label><label>Importe (máximo {money(debt.balance)})<input name="amount" required type="number" min="0.00000001" step="0.00000001" max={String(debt.balance)} defaultValue={String(debt.balance)} className={field}/></label><label className="sm:col-span-2">Referencia / motivo<input name="description" required minLength={3} maxLength={180} className={field}/></label><label className="sm:col-span-2 flex gap-2 text-sm text-zinc-400"><input type="checkbox" name="confirmed" required/>Confirmo que el movimiento ya se realizó.</label><SubmitButton label="Registrar abono" pendingLabel="Registrando..." className={button}/></form>:<p className="text-amber-400">No hay cuenta activa y conciliada en {debt.currency_code}.</p>}</div>}
 <h3 className="font-bold">Historial de abonos</h3>{(payments?.data??[]).map(x=><article key={x.id} className="border-t border-zinc-700 py-3 space-y-2"><p className="font-bold">{x.reversal_of?'Anulación':reversed.has(x.id)?'Abono anulado':'Abono'} · {money(x.amount)} {debt.currency_code}</p><p>{x.description}</p><p className="text-xs text-zinc-400">{accounts.find(a=>a.id===x.account_id)?.account_label??'Cuenta registrada'} · {new Date(x.created_at).toLocaleString('es-PE',{timeZone:'America/Lima'})}</p>{!x.reversal_of&&!reversed.has(x.id)&&<details><summary className="cursor-pointer text-red-400 text-sm">Anular abono</summary><form action={operate.bind(null,randomUUID(),debt.id,x.id)} className="space-y-2"><input name="description" required minLength={3} maxLength={180} placeholder="Motivo de anulación" className={field}/><label className="flex gap-2 text-sm text-zinc-400"><input name="confirmed" type="checkbox" required/>Confirmo la restitución del saldo contable.</label><SubmitButton label="Anular abono" pendingLabel="Anulando..." className="rounded-lg border border-red-600 px-3 py-2 text-red-400"/></form></details>}</article>)}{!payments?.data?.length&&<p>Sin abonos.</p>}<div className="flex justify-between text-sm">{mp>1?<a className="text-[#D4AF37]" href={path+'?deuda='+debt.id+'&movpagina='+(mp-1)+'#detalle'}>Anterior</a>:<span/>}<span>Página {mp} de {mpages}</span>{mp<mpages?<a className="text-[#D4AF37]" href={path+'?deuda='+debt.id+'&movpagina='+(mp+1)+'#detalle'}>Siguiente</a>:<span/>}</div></section>}
 <details className={panel} open={!debts.length&&!debt}><summary className="cursor-pointer font-bold text-[#D4AF37]">Registrar nueva deuda</summary><form action={operate.bind(null,randomUUID(),null,null)} className="grid gap-3 sm:grid-cols-2">
 <label>Tipo<select name="direction" className={field}><option value="receivable">Por cobrar — me deben</option><option value="payable">Por pagar — debo</option></select></label>
 <label>Origen<select name="origin" className={field}><option value="existing">Deuda previa — sin movimiento bancario</option><option value="cash">Préstamo nuevo — mover banco ahora</option></select></label>
 <label>Persona / empresa<input name="counterparty" required minLength={2} maxLength={120} className={field}/></label>
 <label>Moneda<select name="currency" required className={field}>{currencies.map(x=><option key={x}>{x}</option>)}</select></label>
 <label>Monto original<input name="amount" required type="number" min="0.00000001" max="10000000000" step="0.00000001" className={field}/></label>
 <label>Fecha de vencimiento<input name="due" required type="date" defaultValue={today} className={field}/></label>
 <label>Cuenta bancaria (solo préstamo nuevo)<select name="account" className={field}><option value="">Sin movimiento bancario</option>{eligible.map(x=><option key={x.id} value={x.id}>{x.account_label} · {x.currency_code} · {money(x.balance)}</option>)}</select></label>
 <label>Descripción / referencia<input name="description" required minLength={3} maxLength={180} className={field}/></label>
 <label className="sm:col-span-2 flex gap-2 text-sm text-zinc-400"><input type="checkbox" name="confirmed" required/>Confirmo el origen de la deuda. Si es un préstamo nuevo, el sistema contabiliza el movimiento bancario ya realizado.</label>
 <SubmitButton label="Registrar deuda" pendingLabel="Registrando..." className={button}/></form></details>
 <section className={panel}><h2 className="font-bold">Historial de deudas · {d.count??0}</h2><form method="GET" action={path} className="grid gap-2 sm:grid-cols-3"><select name="estado" defaultValue={status} className={field}><option value="">Todos los estados</option><option value="pending">Pendientes</option><option value="overdue">Vencidas</option><option value="settled">Liquidadas</option></select><select name="tipo" defaultValue={direction} className={field}><option value="">Todos los tipos</option><option value="receivable">Por cobrar</option><option value="payable">Por pagar</option></select><button className={button}>Filtrar</button></form>
 {debts.map(x=><article key={x.id} className="rounded-lg border border-zinc-700 p-3 space-y-1"><div className="flex flex-wrap justify-between gap-2"><p className="font-bold">{x.counterparty} · {x.direction==='receivable'?'Por cobrar':'Por pagar'}</p><p className={x.status==='overdue'?'text-red-400':x.status==='settled'?'text-green-400':'text-amber-400'}>{labels[x.status]??x.status}</p></div><p>Saldo: <strong className="text-[#D4AF37]">{money(x.balance)} {x.currency_code}</strong> · Original {money(x.principal)}</p><p className="text-xs text-zinc-400">Vence {x.due_date} · {x.origin==='existing'?'Deuda previa':'Préstamo nuevo'}</p><a className="inline-block text-[#D4AF37] underline" href={path+'?deuda='+x.id+'#detalle'}>Ver detalle / abonar</a></article>)}{!debts.length&&<p>Sin resultados.</p>}
 <div className="flex justify-between text-sm">{page>1?<a className="text-[#D4AF37]" href={listUrl(page-1)}>Anterior</a>:<span/>}<span>Página {page} de {totalPages}</span>{page<totalPages?<a className="text-[#D4AF37]" href={listUrl(page+1)}>Siguiente</a>:<span/>}</div></section>
 </div></main>
}
