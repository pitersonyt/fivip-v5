import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { ArrowLeft, Tv } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { isCustomer } from '@/lib/customer-access'
import { SubmitButton } from '@/components/ui/submit-button'
import { fazzilPlans, fazzilDate, fazzilStatus, fazzilOffers } from '@/lib/fazzil'
const path='/cliente/fazzil'
export const dynamic='force-dynamic'
async function submit(form:FormData){
 'use server'
 const db=await createClient()
 if(!db||!(await isCustomer(db)))redirect('/login')
 const offer=fazzilOffers.find(o=>o.plan+':'+o.months===String(form.get('plan')??''))
 if(!offer)redirect(path+'?resultado=error')
 const {error}=await db.rpc('fivip_fazzil_submit_order',{p_plan:offer.plan,p_months:offer.months})
 if(error)redirect(path+'?resultado='+(/pendiente|vigente/.test(error.message)?'vigente':'error'))
 revalidatePath(path);revalidatePath('/entretenimiento/fazzil')
 redirect(path+'?resultado=enviada')
}
export default async function Page({searchParams}:{searchParams:Promise<{resultado?:string}>}){
 const db=await createClient()
 if(!db||!(await isCustomer(db)))redirect('/login')
 const {data:auth}=await db.auth.getUser()
 if(!auth.user)redirect('/login')
 const [membership,requests]=await Promise.all([db.rpc('fivip_effective_plan'),db.from('fazzil_requests').select('id,plan,status,created_at,expires_at,term_months,price_usd,inventory_required,activated_on').eq('user_id',auth.user.id).order('created_at',{ascending:false}).limit(50)])
 const premium=membership.data==='PREMIUM'&&!membership.error
 const rows=requests.data??[]
 const blocked=rows.some(r=>['PENDING','ASSIGNED'].includes(r.status)||(r.status==='CONFIRMED'&&r.expires_at&&Date.parse(r.expires_at)>Date.now()+7*86400000))
 const {resultado}=await searchParams
 const messages:Record<string,string>={enviada:'Solicitud registrada. El equipo FIVIP confirmará la activación.',vigente:'Ya tienes una solicitud pendiente o una suscripción vigente; verifica tu beneficio Premium.',error:'No se pudo registrar la solicitud. Intenta nuevamente.'}
 return <main className="min-h-dvh bg-[#101010] p-4 text-white"><div className="mx-auto max-w-xl space-y-4">
 <a href="/cliente" className="inline-flex items-center gap-2 text-sm text-[#D4AF37]"><ArrowLeft size={17}/> Inicio</a>
 <header className="rounded-2xl border border-[#D4AF37]/40 bg-[#292216] p-5"><h1 className="flex items-center gap-2 text-2xl font-bold"><Tv className="text-[#D4AF37]"/> FAZZIL TV</h1><p className="mt-2 text-sm text-zinc-300">{premium?'Standard incluido con FIVIP Premium; mejora a Premium por US$4 al mes.':'Elige tu plan Standard o Premium.'}</p></header>
 {resultado&&messages[resultado]&&<p role="status" className="rounded-xl border border-zinc-700 p-3 text-sm">{messages[resultado]}</p>}
 <section className="space-y-3 rounded-2xl border border-zinc-800 bg-[#181818] p-4"><h2 className="font-bold">Solicitar activación o renovación</h2>
 {requests.error||membership.error?<p>Servicio temporalmente no disponible.</p>:blocked?<p className="text-sm text-zinc-300">Ya tienes una solicitud pendiente o un acceso vigente por más de 7 días. Podrás renovar o cambiar de plan cuando se acerque el vencimiento.</p>:<form action={submit} className="space-y-3">
 <label className="block text-sm">Plan<select name="plan" className="mt-1 w-full min-h-12 rounded-lg border border-zinc-700 bg-[#101010] px-3 text-white">{[...fazzilOffers].sort((a,b)=>a.price-b.price).filter(o=>premium?!(o.months===1&&['PERSONAL','MULTI'].includes(o.plan)):!['PREMIUM','UPGRADE'].includes(o.plan)).map(o=><option key={o.plan+o.months} value={o.plan+':'+o.months}>{o.label}</option>)}</select></label>
 <p className="text-xs text-zinc-400">Standard: 1 dispositivo. Premium: hasta 3 dispositivos. FIVIP verificará el pago si corresponde y asignará una cuenta disponible. No se cobra en esta pantalla.</p>
 <SubmitButton label="Enviar solicitud" pendingLabel="Enviando…" className="min-h-12 w-full rounded-lg bg-[#D4AF37] px-4 font-semibold text-black"/>
 </form>}</section>
 <section className="space-y-3 rounded-2xl border border-zinc-800 bg-[#181818] p-4"><h2 className="font-bold">Mis solicitudes y vencimientos</h2>{requests.error?<p>No se pudo cargar el historial.</p>:!rows.length?<p className="text-sm text-zinc-400">Aún no tienes solicitudes.</p>:rows.map(r=><article key={r.id} className="border-t border-zinc-700 pt-3 text-sm"><div className="flex justify-between gap-2"><strong>{fazzilPlans[r.plan]}</strong><span className="text-[#D4AF37]">{fazzilStatus(r,premium)}</span></div><p className="text-xs text-zinc-400">Solicitud: {fazzilDate(r.created_at)}</p>{<p className="mt-1">{r.term_months} mes(es) · US$ {Number(r.price_usd).toFixed(2)}</p>}{r.expires_at&&<p className="mt-1">Vencimiento: {fazzilDate(r.expires_at)}</p>}{r.inventory_required&&(r.status==='ASSIGNED'||(r.status==='CONFIRMED'&&r.expires_at&&Date.parse(r.expires_at)>Date.now()))&&(r.plan!=='PREMIUM'||premium)&&<a className="mt-3 block rounded-lg border border-[#D4AF37]/50 p-3 text-center text-[#D4AF37]" href={'/cliente/fazzil/acceso?id='+r.id}>Ver mis credenciales</a>}</article>)}</section>
 <a href="https://wa.me/51903471428" target="_blank" rel="noopener noreferrer" className="block rounded-lg border border-[#D4AF37]/40 p-3 text-center text-sm text-[#D4AF37]">Contactar con soporte</a>
 </div></main>
}
