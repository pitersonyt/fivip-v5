import {redirect} from 'next/navigation'
import {Wallet,ArrowLeft} from 'lucide-react'
import {createClient} from '@/lib/supabase/server'
import {isCustomer} from '@/lib/customer-access'
import {SubmitButton} from '@/components/ui/submit-button'
import {revalidatePath} from 'next/cache'
import {queuePage,queueRange,queueCount} from '@/lib/remittance-queue'
import {QueuePagination} from '@/components/remittance-queue-pagination'

const path='/cliente/puntos'
const testEmail='prueba@fivip.example'
const title:Record<string,string>={TEST_CREDIT:'Recarga simulada',TEST_DEBIT:'Retiro simulado',PENDING:'Pendiente',APPROVED:'Aprobada',REJECTED:'Rechazada'}
const panel='rounded-2xl border border-zinc-800 bg-[#181818] p-4 space-y-3'
const field='w-full min-h-11 rounded-lg border border-zinc-700 bg-[#101010] px-3 text-white'
const format=(value:unknown)=>Number(value).toLocaleString('es-PE')+' FP'
async function submit(form:FormData){
 'use server'
 const db=await createClient();if(!db||!(await isCustomer(db)))redirect('/login')
 const {data:auth,error}=await db.auth.getUser();if(error||auth.user?.email!==testEmail)redirect(path+'?resultado=no-autorizado')
 const kind=String(form.get('tipo')??''),raw=String(form.get('puntos')??''),points=Number(raw)
 if(!['TEST_CREDIT','TEST_DEBIT'].includes(kind)||!/^\d{1,7}$/.test(raw)||!Number.isSafeInteger(points)||points<1||points>1000000||form.get('confirmar')!=='on')redirect(path+'?resultado=invalido')
 const result=await db.rpc('fivip_submit_test_fp_request',{p_kind:kind,p_points:points})
 if(result.error)redirect(path+'?resultado='+(result.error.message.includes('insuficientes')?'saldo':result.error.message.includes('pendiente')?'pendiente':'error'))
 revalidatePath(path);revalidatePath('/clientes/puntos');redirect(path+'?resultado=enviada')
}
export const dynamic='force-dynamic'
export default async function Page({searchParams}:{searchParams:Promise<{resultado?:string;pagina?:string}>}){
 const db=await createClient();if(!db||!(await isCustomer(db)))redirect('/login')
 const {data:auth,error}=await db.auth.getUser();if(error||!auth.user)redirect('/login')
 const p=await searchParams,page=queuePage(p.pagina),range=queueRange(page),test=auth.user.email===testEmail
 const [balance,requests,movements]=await Promise.all([
  db.rpc('fivip_get_test_balance'),
  db.from('fp_test_requests').select('id,kind,points,status,created_at,reviewed_at').eq('user_id',auth.user.id).order('created_at',{ascending:false}).order('id').limit(30),
  db.from('fp_test_movements').select('id,movement_type,points,created_at',{count:'exact'}).eq('user_id',auth.user.id).order('created_at',{ascending:false}).order('id',{ascending:false}).range(range.from,range.to)
 ])
 const messages:Record<string,string>={enviada:'Solicitud de prueba registrada. Espera la revisión del administrador.',saldo:'Saldo de prueba insuficiente.',pendiente:'Ya hay una solicitud del mismo tipo pendiente.',invalido:'Revisa los datos y confirma la simulación.',error:'No se pudo registrar la solicitud.', 'no-autorizado':'Solo la cuenta de prueba puede realizar simulaciones.'}
 return <main className="min-h-dvh bg-[#101010] p-4 text-white"><div className="mx-auto max-w-2xl space-y-4"><a className="inline-flex items-center gap-2 text-sm text-[#D4AF37]" href="/cliente"><ArrowLeft size={17}/> Inicio</a><header className="rounded-2xl border border-[#D4AF37]/40 bg-[#292216] p-5"><h1 className="flex items-center gap-2 text-xl font-bold"><Wallet className="text-[#D4AF37]"/> FIVIP Points</h1><p className="mt-3 text-xs text-zinc-300">Saldo de prueba</p><p className="text-3xl font-bold text-[#D4AF37]">{balance.error||balance.data==null?'No disponible':format(balance.data)}</p><p className="mt-2 text-sm text-zinc-300">Sin valor monetario. No es dinero, no permite transferencias ni retiros reales.</p></header>{p.resultado&&messages[p.resultado]&&<p role="status" className="rounded-xl border border-zinc-700 p-3 text-sm">{messages[p.resultado]}</p>}{test?<section className={panel}><h2 className="font-semibold text-[#D4AF37]">Simular recarga o retiro</h2><form action={submit} className="space-y-3"><label className="block text-sm">Tipo<select name="tipo" className={field}><option value="TEST_CREDIT">Recarga de prueba</option><option value="TEST_DEBIT">Retiro de prueba</option></select></label><label className="block text-sm">Cantidad FP<input name="puntos" min="1" max="1000000" step="1" type="number" required className={field}/></label><label className="flex items-start gap-2 text-sm text-zinc-300"><input required name="confirmar" type="checkbox" className="mt-1 accent-[#D4AF37]"/> Comprendo que no se enviará ni recibirá dinero.</label><SubmitButton className="w-full min-h-11 rounded-lg bg-[#D4AF37] px-4 font-bold text-black" label="Enviar solicitud de prueba" pendingLabel="Enviando…"/></form></section>:<p className={panel}>Las recargas y retiros están en etapa de pruebas internas. No envíes dinero para adquirir FP.</p>}<section className={panel}><h2 className="font-semibold">Solicitudes de prueba</h2>{requests.error?<p className="text-sm text-zinc-400">No se pudieron consultar las solicitudes.</p>:!requests.data?.length?<p className="text-sm text-zinc-400">Sin solicitudes.</p>:requests.data.map(r=><div key={r.id} className="border-t border-zinc-700 pt-2 text-sm"><div className="flex justify-between gap-2"><strong>{title[r.kind]??'Solicitud'}</strong><strong>{format(r.points)}</strong></div><p className="mt-1 text-xs text-zinc-400">{title[r.status]??'No disponible'} · {new Date(r.created_at).toLocaleString('es-PE',{timeZone:'America/Lima'})}</p></div>)}</section><section className={panel}><h2 className="font-semibold">Historial de puntos</h2><QueuePagination page={page} count={queueCount(movements)} base={path} params={{}}/>{movements.error?<p>No se pudo consultar el historial.</p>:!movements.data?.length?<p className="text-sm text-zinc-400">Sin movimientos en esta página.</p>:movements.data.map(m=><div key={m.id} className="flex justify-between gap-3 border-t border-zinc-700 pt-2 text-sm"><div><p>{m.movement_type==='TEST_CREDIT'?'Puntos recibidos':'Puntos descontados'}</p><p className="text-xs text-zinc-400">{new Date(m.created_at).toLocaleString('es-PE',{timeZone:'America/Lima'})}</p></div><strong className={m.movement_type==='TEST_CREDIT'?'text-green-300':'text-red-300'}>{m.movement_type==='TEST_CREDIT'?'+':'−'}{format(m.points)}</strong></div>)}</section></div></main>
}
