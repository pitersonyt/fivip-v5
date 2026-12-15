import {randomUUID} from 'node:crypto'
import {redirect} from 'next/navigation'
import {createClient} from '@/lib/supabase/server'
import {SubmitButton} from '@/components/ui/submit-button'
const company='4b3e0add-49d9-4657-9952-2ba6c3ee3c7a',path='/empresa/gastos'
const categories:Record<string,string>={alquiler:'Alquiler',personal:'Personal',servicios:'Servicios',publicidad:'Publicidad',transporte:'Transporte',tecnologia:'Tecnología',impuestos:'Impuestos',otros:'Otros'}
const panel='rounded-xl border border-zinc-800 bg-[#181818] p-4 space-y-3'
const field='w-full rounded-lg border border-zinc-700 bg-[#101010] p-3 text-white'
const button='rounded-lg bg-[#D4AF37] p-3 font-bold text-black'
const money=(v:unknown)=>Number(v).toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:8})
async function access(){
 const db=await createClient();if(!db)throw Error('Servicio no disponible')
 const {data:{user}}=await db.auth.getUser();if(!user)redirect('/login')
 const a=await db.rpc('fivip_can_manage_company',{p_company_id:company});if(a.error||a.data!==true)redirect('/empresa')
 return db
}
async function record(requestId:string,reversal:string|null,form:FormData){
 'use server'
 const db=await access(),s=(k:string)=>String(form.get(k)??'').trim()
 const amount=s('amount'),category=s('category'),description=s('description')
 if(description.length<3||description.length>180||(!reversal&&(!Object.hasOwn(categories,category)||!/^\d{1,11}(\.\d{1,8})?$/.test(amount)||Number(amount)<=0||Number(amount)>1e10||!s('account'))))redirect(path+'?resultado=Datos%20invalidos')
 if(s('confirmed')!=='on')redirect(path+'?resultado=Confirma%20la%20operacion')
 const r=await db.rpc('fivip_record_operating_expense',{p_company_id:company,p_request_id:requestId,p_account_id:reversal?null:s('account'),p_category:reversal?null:category,p_amount:reversal?null:amount,p_description:description,p_reversal_of:reversal})
 redirect(path+'?resultado='+encodeURIComponent(r.error?.message??(reversal?'Gasto anulado':'Gasto registrado')))
}
export default async function Page({searchParams}:{searchParams:Promise<{resultado?:string;pagina?:string}>}){
 const db=await access(),q=await searchParams
 const raw=Number(q.pagina??1),page=Number.isSafeInteger(raw)&&raw>0?Math.min(raw,100000):1
 const [a,e]=await Promise.all([
  db.from('fivip_bank_account_valuation').select('id,account_label,method_name,currency_code,balance,active,initialized').eq('company_id',company).order('currency_code').order('account_label'),
  db.from('fivip_operating_expenses').select('*',{count:'exact'}).eq('company_id',company).order('created_at',{ascending:false}).order('id',{ascending:false}).range((page-1)*50,page*50-1)
 ])
 if(a.error||e.error)throw Error('No se pudieron cargar los gastos')
 const accounts=a.data??[],eligible=accounts.filter(x=>x.active&&x.initialized),expenses=e.data??[]
 const ids=expenses.filter(x=>!x.reversal_of).map(x=>x.id)
 const reversed=ids.length?await db.from('fivip_operating_expenses').select('reversal_of').eq('company_id',company).in('reversal_of',ids):{data:[],error:null}
 if(reversed.error)throw Error('No se pudo verificar las anulaciones')
 const reversedIds=new Set((reversed.data??[]).map(x=>x.reversal_of))
 const pages=Math.max(1,Math.ceil((e.count??0)/50))
 return <main className="min-h-dvh bg-[#101010] p-4 text-white sm:p-8"><div className="mx-auto max-w-6xl space-y-5">
 <div className="flex flex-wrap justify-between gap-2"><a href="/empresa" className="text-[#D4AF37]">← Panel empresarial</a><a href="/empresa/finanzas" className="text-[#D4AF37]">Finanzas y rentabilidad →</a></div>
 <h1 className="text-2xl font-bold text-[#D4AF37]">Gastos operativos</h1>
 {q.resultado&&<p role="status" className={panel}>{q.resultado}</p>}
 <section className={panel}><h2 className="font-bold">Registrar gasto pagado</h2><p className="text-sm text-zinc-400">Registra únicamente gastos ya efectuados. Se descontarán de la cuenta contable, sin transferir dinero.</p>
 {eligible.length?<form action={record.bind(null,randomUUID(),null)} className="grid gap-3 sm:grid-cols-2">
 <label>Cuenta bancaria<select required name="account" className={field}>{eligible.map(x=><option key={x.id} value={x.id}>{x.method_name} · {x.account_label} · {money(x.balance)} {x.currency_code}</option>)}</select></label>
 <label>Categoría<select required name="category" className={field}>{Object.entries(categories).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
 <label>Importe<input required name="amount" type="number" min="0.00000001" max="10000000000" step="0.00000001" className={field}/></label>
 <label>Descripción / referencia<input required name="description" minLength={3} maxLength={180} className={field}/></label>
 <label className="flex items-start gap-2 text-sm text-zinc-400 sm:col-span-2"><input required name="confirmed" type="checkbox" className="mt-1"/>Confirmo que el gasto ya fue pagado y no se registró antes.</label>
 <SubmitButton label="Registrar gasto" pendingLabel="Registrando..." className={button}/>
 </form>:<p className="text-amber-400">No hay cuentas activas con saldo inicial registrado.</p>}</section>
 <section className={panel}><h2 className="font-bold">Historial de gastos · {e.count??0} movimientos</h2>{expenses.map(x=><article key={x.id} className="rounded-lg border border-zinc-700 p-3 space-y-2">
 <div className="flex justify-between gap-2"><p className="font-bold">{categories[x.category]??x.category} · {x.reversal_of?'Anulación':reversedIds.has(x.id)?'Anulado':'Registrado'}</p><p className={Number(x.amount)<0?'text-green-400':'text-red-400'}>{money(-Number(x.amount))} {x.currency_code}</p></div>
 <p>{x.description}</p><p className="text-xs text-zinc-400">{accounts.find(a=>a.id===x.account_id)?.account_label??'Cuenta registrada'} · {new Date(x.created_at).toLocaleString('es-PE',{timeZone:'America/Lima'})} · #{String(x.id).replace(/-/g,'').slice(0,8).toUpperCase()}</p>
 {!x.reversal_of&&!reversedIds.has(x.id)&&<details><summary className="cursor-pointer text-sm text-red-400">Anular gasto</summary><form action={record.bind(null,randomUUID(),x.id)} className="space-y-2"><input name="description" required minLength={3} maxLength={180} placeholder="Motivo de anulación" className={field}/><label className="flex gap-2 text-xs text-zinc-400"><input required type="checkbox" name="confirmed"/>Confirmo que corresponde restituir el saldo contable.</label><SubmitButton label="Confirmar anulación" pendingLabel="Anulando..." className="rounded-lg border border-red-600 px-3 py-2 text-red-400"/></form></details>}
 </article>)}{!expenses.length&&<p>Sin gastos registrados.</p>}
 <div className="flex justify-between text-sm">{page>1?<a className="text-[#D4AF37]" href={path+'?pagina='+(page-1)}>Anterior</a>:<span/>}<span>Página {page} de {pages}</span>{page<pages?<a className="text-[#D4AF37]" href={path+'?pagina='+(page+1)}>Siguiente</a>:<span/>}</div></section>
 </div></main>
}
