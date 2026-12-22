import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { ArrowLeft, Tv } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { isCustomer } from '@/lib/customer-access'
import {validFazzilRequestId} from '@/lib/fazzil-links'
import FazzilCheckout from '@/components/cliente/fazzil-checkout'
import { fazzilPlans, fazzilDate, fazzilStatus, fazzilMoney, type FazzilOptions } from '@/lib/fazzil'
const path='/cliente/fazzil'
export const dynamic='force-dynamic'
async function cancelRequest(form:FormData){
 'use server'
 const db=await createClient()
 if(!db||!(await isCustomer(db)))redirect('/login')
 const id=form.get('id')
 if(!validFazzilRequestId(id))redirect(path+'?resultado=anulacion_error')
 const result=await db.rpc('fivip_fazzil_cancel',{p_id:id})
 if(result.error||result.data!=='CANCELLED')redirect(path+'?resultado=anulacion_error')
 revalidatePath(path);revalidatePath('/entretenimiento/fazzil')
 redirect(path+'?resultado=anulada')
}
export default async function Page({searchParams}:{searchParams:Promise<{resultado?:string;solicitud?:string}>}){
 const db=await createClient()
 if(!db||!(await isCustomer(db)))redirect('/login')
 const {data:auth}=await db.auth.getUser()
 if(!auth.user)redirect('/login')
 const {resultado,solicitud}=await searchParams
 const focus=validFazzilRequestId(solicitud)?solicitud:null
 let requestQuery=db.from('fazzil_requests').select('id,plan,status,created_at,expires_at,term_months,price_usd,inventory_required,activated_on,payment_country,payment_currency,payment_amount,payment_proof_path,payment_submitted_at').eq('user_id',auth.user.id)
 if(focus)requestQuery=requestQuery.eq('id',focus)
 const [membership,requests,checkout]=await Promise.all([db.rpc('fivip_effective_plan'),requestQuery.order('created_at',{ascending:false}).limit(50),db.rpc('fivip_fazzil_checkout_options')])
 const premium=membership.data==='PREMIUM'&&!membership.error
 const rows=requests.data??[]
 const blocked=rows.some(r=>['PENDING','ASSIGNED'].includes(r.status)||(r.status==='CONFIRMED'&&r.expires_at&&Date.parse(r.expires_at)>Date.now()+7*86400000))
 const existing=rows.find(r=>r.status==='PENDING'&&r.inventory_required&&Number(r.price_usd)>0&&!r.payment_proof_path)
 const messages:Record<string,string>={enviada:'Solicitud registrada. Te avisaremos al aprobarla y podrás ver tu acceso en esta pantalla.',vigente:'Ya tienes una solicitud pendiente o una suscripción vigente; verifica tu beneficio Premium.',error:'No se pudo registrar la solicitud. Intenta nuevamente.',anulada:'Solicitud anulada. Ya puedes solicitar otro plan.',anulacion_error:'No se pudo anular. Comprueba si la solicitud ya fue atendida.'}
 return <main className="min-h-dvh bg-[#101010] p-4 text-white"><div className="mx-auto max-w-3xl space-y-4">
 <a href="/cliente" className="inline-flex items-center gap-2 text-sm text-[#D4AF37]"><ArrowLeft size={17}/> Inicio</a>
 <header className="rounded-2xl border border-[#D4AF37]/40 bg-[#292216] p-5"><h1 className="flex items-center gap-2 text-2xl font-bold"><Tv className="text-[#D4AF37]"/> FAZZIL TV</h1><p className="mt-2 text-sm text-zinc-300">{premium?'Standard incluido con FIVIP Premium; mejora a Premium por US$4 al mes.':'Elige tu plan Standard o Premium.'}</p></header>
 {resultado&&messages[resultado]&&<p role="status" className="rounded-xl border border-zinc-700 p-3 text-sm">{messages[resultado]}</p>}
 {focus?<a href={path} className="block text-sm text-[#D4AF37]">← Todas mis suscripciones</a>:<section className="space-y-3 rounded-2xl border border-zinc-800 bg-[#181818] p-4"><h2 className="font-bold">Solicitar activación o renovación</h2>
 {requests.error||membership.error||checkout.error?<p>Servicio temporalmente no disponible.</p>:<FazzilCheckout locked={blocked&&!existing} options={checkout.data as FazzilOptions} premium={premium} existing={existing?{id:existing.id,plan:existing.plan,term_months:existing.term_months,price_usd:Number(existing.price_usd)}:undefined}/>}</section>}
 <section className="space-y-3 rounded-2xl border border-zinc-800 bg-[#181818] p-4"><h2 className="font-bold">{focus?'Detalle de mi solicitud':'Mis solicitudes y vencimientos'}</h2>{requests.error?<p>No se pudo cargar el historial.</p>:!rows.length?<p className="text-sm text-zinc-400">{focus?'Solicitud no disponible.':'Aún no tienes solicitudes.'}</p>:rows.map(r=><article key={r.id} className="border-t border-zinc-700 pt-3 text-sm"><div className="flex justify-between gap-2"><strong>{fazzilPlans[r.plan]}</strong><span className="text-[#D4AF37]">{fazzilStatus(r,premium)}</span></div><p className="text-xs text-zinc-400">Solicitud: {fazzilDate(r.created_at)}</p>{<p className="mt-1">{r.term_months} mes(es) · US$ {Number(r.price_usd).toFixed(2)}</p>}{r.payment_proof_path&&<p className={'mt-1 '+(r.status==='CANCELLED'?'text-zinc-400':'text-green-300')}>Comprobante recibido · {fazzilMoney(Number(r.payment_amount),r.payment_currency??"")}</p>}{r.expires_at&&<p className="mt-1">Vencimiento: {fazzilDate(r.expires_at)}</p>}{r.inventory_required&&(r.status==='ASSIGNED'||(r.status==='CONFIRMED'&&r.expires_at&&Date.parse(r.expires_at)>Date.now()))&&(r.plan!=='PREMIUM'||premium)&&<a className="mt-3 block rounded-lg border border-[#D4AF37]/50 p-3 text-center text-[#D4AF37]" href={'/cliente/fazzil/acceso?id='+r.id}>Ver mi cuenta e instalación</a>}{r.status==='PENDING'&&<form action={cancelRequest} className="mt-3 space-y-2"><input type="hidden" name="id" value={r.id}/>{r.payment_proof_path&&<p className="text-xs text-zinc-400">Anular no devuelve el dinero automáticamente. Si realizaste un pago, contacta con soporte.</p>}<button type="submit" className="min-h-11 w-full rounded-lg border border-red-500/40 px-3 py-2 text-sm font-semibold text-red-300 hover:bg-red-950/30">Anular solicitud</button></form>}{r.status==='CANCELLED'&&r.payment_proof_path&&<p className="mt-2 text-xs text-zinc-400">Comprobante conservado. Si realizaste un pago, contacta con soporte.</p>}</article>)}</section>
 <a href="https://wa.me/51903471428" target="_blank" rel="noopener noreferrer" className="block rounded-lg border border-[#D4AF37]/40 p-3 text-center text-sm text-[#D4AF37]">Contactar con soporte</a>
 </div></main>
}
