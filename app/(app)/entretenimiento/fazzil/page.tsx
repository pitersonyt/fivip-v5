import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { Tv } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { queuePage,queueRange,queueCount } from '@/lib/remittance-queue'
import { QueuePagination } from '@/components/remittance-queue-pagination'
import { fazzilPlans,fazzilDate,fazzilStatus } from '@/lib/fazzil'
const path='/entretenimiento/fazzil'
export const dynamic='force-dynamic'
async function admin(){
 const db=await createClient()
 if(!db)throw Error('Servicio no disponible')
 const {data:auth,error}=await db.auth.getUser()
 if(error||!auth.user)redirect('/login')
 const permission=await db.rpc('fivip_is_super_admin')
 if(permission.error||permission.data!==true)redirect('/cliente')
 return db
}
async function review(form:FormData){
 'use server'
 const db=await admin()
 const id=String(form.get('id')??''),decision=String(form.get('decision')??''),expires=String(form.get('expires')??'')
 if(!/^[0-9a-f-]{36}$/i.test(id)||!['confirm','reject'].includes(decision)||form.get('confirmar')!=='on'||(decision==='confirm'&&!/^\d{4}-\d{2}-\d{2}$/.test(expires)))redirect(path+'?resultado=invalido')
 const {data,error}=await db.rpc('fivip_fazzil_review',{p_id:id,p_confirm:decision==='confirm',p_expires:decision==='confirm'?expires:null})
 if(error)redirect(path+'?resultado='+(error.message.includes('Premium')?'premium':'error'))
 revalidatePath(path);revalidatePath('/cliente/fazzil')
 redirect(path+'?resultado='+(data==='CONFIRMED'?'confirmada':'rechazada'))
}
export default async function Page({searchParams}:{searchParams:Promise<{estado?:string;pagina?:string;resultado?:string}>}){
 const db=await admin(),p=await searchParams,page=queuePage(p.pagina),range=queueRange(page)
 const view=p.estado==='todas'?'todas':p.estado==='vencimientos'?'vencimientos':'pendientes'
 let query=db.from('fazzil_requests').select('id,user_id,plan,status,created_at,expires_at',{count:'exact'})
 if(view==='pendientes')query=query.eq('status','PENDING')
 if(view==='vencimientos')query=query.eq('status','CONFIRMED').lte('expires_at',new Date(Date.now()+7*86400000).toISOString())
 const [result,pending]=await Promise.all([query.order(view==='vencimientos'?'expires_at':'created_at',{ascending:view!=='todas'}).order('id').range(range.from,range.to),db.from('fazzil_requests').select('id',{head:true,count:'exact'}).eq('status','PENDING')])
 const rows=result.data??[]
 const ids=[...new Set(rows.map(r=>r.user_id))]
 const [profiles,memberships]=ids.length?await Promise.all([db.from('customer_profiles').select('id,full_name,whatsapp,country').in('id',ids),db.from('customer_memberships').select('user_id,plan_code,status,expires_at').in('user_id',ids)]):[{data:[],error:null},{data:[],error:null}]
 const names=new Map((profiles.data??[]).map(r=>[r.id,r]))
 const members=new Map((memberships.data??[]).map(r=>[r.user_id,r]))
 const messages:Record<string,string>={confirmada:'Activación manual confirmada.',rechazada:'Solicitud rechazada.',invalido:'Confirma la decisión e indica un vencimiento válido si activas.',premium:'El cliente ya no tiene Premium vigente. No se confirmó la activación.',error:'No se pudo guardar la decisión.'}
 return <div className="space-y-4"><header className="rounded-xl border bg-card p-4"><h1 className="flex items-center gap-2 text-2xl font-bold"><Tv className="text-[#D4AF37]"/> FAZZIL TV</h1><p className="mt-2 text-sm text-muted-foreground">Solicitudes de activación y renovación. Confirma únicamente después de habilitar el servicio con tu proveedor y verificar el pago si corresponde. El beneficio Premium no genera cobro.</p><p className="mt-3 font-semibold text-[#D4AF37]">Pendientes: {queueCount(pending)??'No disponible'}</p></header>
 {p.resultado&&messages[p.resultado]&&<p role="status" className="rounded-lg border p-3">{messages[p.resultado]}</p>}
 <nav className="flex flex-wrap gap-2">{[['pendientes','Pendientes'],['vencimientos','Vencidas y próximos 7 días'],['todas','Historial']].map(([key,label])=><a key={key} href={path+'?estado='+key} aria-current={view===key?'page':undefined} className={'rounded-lg border px-3 py-2 text-sm '+(view===key?'border-[#D4AF37] text-[#D4AF37]':'')}>{label}</a>)}</nav>
 <QueuePagination page={page} count={queueCount(result)} base={path} params={{estado:view}}/>
 {result.error?<p>No se pudo consultar el servicio.</p>:!rows.length?<p className="rounded-lg border p-4">No hay solicitudes en esta lista.</p>:rows.map(r=>{const profile=names.get(r.user_id),m=members.get(r.user_id),premium=!!(m&&m.plan_code==='PREMIUM'&&m.status==='ACTIVE'&&Date.parse(m.expires_at)>Date.now());return <article key={r.id} className="space-y-3 rounded-xl border bg-card p-4"><div className="flex flex-wrap justify-between gap-2"><div><h2 className="font-semibold">{profile?.full_name||'Cliente FIVIP'}</h2><p className="text-sm text-muted-foreground">{profile?.country} · {profile?.whatsapp||'Sin WhatsApp registrado'}</p></div><strong className="text-[#D4AF37]">{fazzilPlans[r.plan]}</strong></div><p className="text-sm">{fazzilStatus(r,premium)} · Solicitud {fazzilDate(r.created_at)}</p>{r.expires_at&&<p className="text-sm">Vencimiento: {fazzilDate(r.expires_at)}</p>}{r.plan==='PREMIUM'&&<p className="text-sm text-muted-foreground">{premium?'Premium hasta '+fazzilDate(m!.expires_at):'Premium no vigente o no disponible'}</p>}
 {r.status==='PENDING'&&<form action={review} className="space-y-3"><input type="hidden" name="id" value={r.id}/><label className="block text-sm">Último día de servicio (hora Lima)<input type="date" name="expires" className="mt-1 block w-full rounded-lg border bg-background p-2"/></label><label className="flex gap-2 text-sm"><input type="checkbox" name="confirmar" required/> Confirmo que revisé la solicitud y, si la apruebo, el servicio fue activado manualmente.</label><div className="flex flex-wrap gap-2"><button name="decision" value="confirm" className="rounded-lg bg-[#D4AF37] px-4 py-3 text-sm font-bold text-black" disabled={r.plan==='PREMIUM'&&!premium}>Confirmar activación</button><button name="decision" value="reject" className="rounded-lg border px-4 py-3 text-sm">Rechazar</button></div></form>}</article>})}</div>
}
