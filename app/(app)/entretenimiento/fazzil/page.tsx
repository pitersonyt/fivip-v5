import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { Tv } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { queuePage,queueRange,queueCount } from '@/lib/remittance-queue'
import { QueuePagination } from '@/components/remittance-queue-pagination'
import {validFazzilRequestId,fazzilRequestLink} from '@/lib/fazzil-links'
import FazzilProof from '@/components/fazzil-proof'
import { fazzilPlans,fazzilDate,fazzilStatus,fazzilMoney } from '@/lib/fazzil'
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
 const id=String(form.get('id')??''),decision=String(form.get('decision')??''),expires=String(form.get('expires')??''),start=String(form.get('start')??'')
 const target=validFazzilRequestId(id)?fazzilRequestLink('manager',id):path
 const outcome=target+(target.includes('?')?'&':'?')+'resultado='
 if(!validFazzilRequestId(id)||!['confirm','reject','assign','activate'].includes(decision)||form.get('confirmar')!=='on')redirect(outcome+'invalido')
 if(['confirm','activate'].includes(decision)&&!/^\d{4}-\d{2}-\d{2}$/.test(expires))redirect(outcome+'invalido')
 if(decision==='activate'&&!/^\d{4}-\d{2}-\d{2}$/.test(start))redirect(outcome+'invalido')
 const result=decision==='assign'?await db.rpc('fivip_fazzil_assign_stock',{p_id:id,p_verified:form.get('paid')==='on'}):decision==='activate'?await db.rpc('fivip_fazzil_activate_stock',{p_id:id,p_start:start,p_end:expires}):await db.rpc('fivip_fazzil_review',{p_id:id,p_confirm:decision==='confirm',p_expires:decision==='confirm'?expires:null})
 if(result.error)redirect(outcome+(result.error.message.includes('Premium')?'premium':result.error.message.includes('inventario')?'stock':result.error.message.includes('pago')?'pago':'error'))
 revalidatePath(path);revalidatePath('/cliente/fazzil');revalidatePath(path+'/inventario')
 redirect(outcome+(decision==='assign'?'asignada':result.data==='CONFIRMED'?'confirmada':result.data==='CANCELLED'?'anulada':result.data==='REJECTED'?'rechazada':'error'))
}
export default async function Page({searchParams}:{searchParams:Promise<{estado?:string;pagina?:string;resultado?:string;solicitud?:string}>}){
 const db=await admin(),p=await searchParams,page=queuePage(p.pagina),range=queueRange(page)
 const focus=validFazzilRequestId(p.solicitud)?p.solicitud:null
 const view=p.estado==='todas'?'todas':p.estado==='vencimientos'?'vencimientos':'pendientes'
 let query=db.from('fazzil_requests').select('id,user_id,plan,status,created_at,expires_at,term_months,price_usd,inventory_required,payment_verified_at,activated_on,payment_country,payment_currency,payment_amount,payment_method_snapshot,payment_proof_path,payment_submitted_at',{count:'exact'})
 if(focus)query=query.eq('id',focus)
 else if(view==='pendientes')query=query.in('status',['PENDING','ASSIGNED'])
 if(!focus&&view==='vencimientos')query=query.eq('status','CONFIRMED').lte('expires_at',new Date(Date.now()+7*86400000).toISOString())
 const [result,pending]=await Promise.all([query.order(view==='vencimientos'?'expires_at':'created_at',{ascending:view!=='todas'}).order('id').range(focus?0:range.from,focus?0:range.to),db.from('fazzil_requests').select('id',{head:true,count:'exact'}).in('status',['PENDING','ASSIGNED'])])
 const rows=result.data??[]
 const ids=[...new Set(rows.map(r=>r.user_id))]
 const [profiles,memberships]=ids.length?await Promise.all([db.from('customer_profiles').select('id,full_name,whatsapp,country').in('id',ids),db.from('customer_memberships').select('user_id,plan_code,status,expires_at').in('user_id',ids)]):[{data:[],error:null},{data:[],error:null}]
 const names=new Map((profiles.data??[]).map(r=>[r.id,r]))
 const members=new Map((memberships.data??[]).map(r=>[r.user_id,r]))
 const messages:Record<string,string>={asignada:'Cuenta asignada; el cliente puede ver su acceso. Confirma el inicio real después.',stock:'No hay cuenta disponible de ese proveedor y duración.',pago:'Primero verifica el pago correspondiente.',confirmada:'Activación manual confirmada.',rechazada:'Solicitud rechazada.',anulada:'La solicitud ya fue anulada por el cliente.',invalido:'Confirma la decisión e indica fechas válidas.',premium:'El cliente ya no tiene Premium vigente.',error:'No se pudo guardar la decisión.'}
 return <div className="space-y-4"><header className="rounded-xl border bg-card p-4"><h1 className="flex items-center gap-2 text-2xl font-bold"><Tv className="text-[#D4AF37]"/> FAZZIL TV</h1><p className="mt-2 text-sm text-muted-foreground">Solicitudes, asignación de cuentas y renovaciones. Verifica el pago antes de asignar y confirma las fechas reales del servicio.</p><a href={path+'/inventario'} className="mt-3 inline-flex rounded-lg bg-[#D4AF37] px-4 py-3 font-bold text-black">Administrar inventario →</a><p className="mt-3 font-semibold text-[#D4AF37]">Pendientes: {queueCount(pending)??'No disponible'}</p><a className="mt-3 inline-block text-sm text-[#D4AF37] underline" href={path+'/precios'}>Gestionar precios por país</a></header>
 {p.resultado&&messages[p.resultado]&&<p role="status" className="rounded-lg border p-3">{messages[p.resultado]}</p>}
 {focus?<div className="flex flex-wrap items-center gap-3"><a className="rounded-lg border px-3 py-2 text-sm text-[#D4AF37]" href={path}>← Ver todas las solicitudes</a><p className="font-semibold">Detalle de solicitud · #{focus.slice(0,8).toUpperCase()}</p></div>:<nav className="flex flex-wrap gap-2">{[['pendientes','Pendientes'],['vencimientos','Vencidas y próximos 7 días'],['todas','Historial']].map(([key,label])=><a key={key} href={path+'?estado='+key} aria-current={view===key?'page':undefined} className={'rounded-lg border px-3 py-2 text-sm '+(view===key?'border-[#D4AF37] text-[#D4AF37]':'')}>{label}</a>)}</nav>}
 {!focus&&<QueuePagination page={page} count={queueCount(result)} base={path} params={{estado:view}}/>}
 {result.error?<p>No se pudo consultar el servicio.</p>:!rows.length?<p className="rounded-lg border p-4">{focus?'Solicitud no encontrada.':'No hay solicitudes en esta lista.'}</p>:rows.map(r=>{const profile=names.get(r.user_id),m=members.get(r.user_id),premium=!!(m&&m.plan_code==='PREMIUM'&&m.status==='ACTIVE'&&Date.parse(m.expires_at)>Date.now());return <article id={'solicitud-'+r.id} key={r.id} className={'space-y-3 rounded-xl border bg-card p-4 '+(focus?'border-[#D4AF37]/60':'')}><div className="flex flex-wrap justify-between gap-2"><div><p className="text-xs text-muted-foreground">Cliente · #{r.id.slice(0,8).toUpperCase()}</p><h2 className="text-lg font-bold">{profile?.full_name||'Cliente FIVIP'}</h2><p className="text-sm text-muted-foreground">{profile?.country} · {profile?.whatsapp||'Sin WhatsApp registrado'}</p></div><div className="text-right"><p className="text-xs text-muted-foreground">Plan adquirido</p><strong className="text-[#D4AF37]">{fazzilPlans[r.plan]} · {r.term_months===7?'6 + 1 gratis':r.term_months===1?'1 mes':r.term_months+' meses'}</strong><p className="mt-1 text-xl font-bold">{Number(r.price_usd)===0?'Incluido':r.payment_currency&&r.payment_amount!=null?fazzilMoney(Number(r.payment_amount),r.payment_currency):'US$ '+Number(r.price_usd).toFixed(2)}</p>{r.payment_currency&&r.payment_currency!=='USD'&&<p className="text-xs text-muted-foreground">Precio de referencia · US$ {Number(r.price_usd).toFixed(2)}</p>}{!focus&&<a href={fazzilRequestLink('manager',r.id)} className="text-xs text-[#D4AF37] underline">Ver solicitud</a>}</div></div><p className="text-sm">{fazzilStatus(r,premium)} · Solicitud {fazzilDate(r.created_at)}</p>{r.expires_at&&<p className="text-sm">Vencimiento: {fazzilDate(r.expires_at)}</p>}{['PREMIUM','UPGRADE'].includes(r.plan)&&<p className="text-sm text-muted-foreground">{premium?'Premium hasta '+fazzilDate(m!.expires_at):'Premium no vigente o no disponible'}</p>}
 {Number(r.price_usd)>0&&<div className="space-y-2 rounded-lg border p-3 text-sm">{r.payment_proof_path?<><p className="font-semibold text-[#D4AF37]">{r.payment_verified_at?'Pago verificado':'Pago declarado'}: {fazzilMoney(Number(r.payment_amount),r.payment_currency??'')} · {r.payment_country}</p><p>{r.payment_method_snapshot?.method} · {r.payment_method_snapshot?.label}</p><FazzilProof path={r.payment_proof_path}/></>:<p className="text-amber-400">Comprobante pendiente. El cliente puede adjuntarlo desde FAZZIL TV.</p>}</div>}
 {r.status==='CANCELLED'&&r.payment_proof_path&&<p className="rounded-lg border border-amber-600/40 p-3 text-sm text-amber-400">Anulada por el cliente con comprobante adjunto. Verifica si hubo un pago; no se realizó devolución automática.</p>}
 {r.status==='PENDING'&&r.inventory_required&&<form action={review} className="space-y-3"><input type="hidden" name="id" value={r.id}/>{Number(r.price_usd)>0&&<label className="flex gap-2 text-sm"><input type="checkbox" name="paid"/> Verifiqué el ingreso de {r.payment_currency?fazzilMoney(Number(r.payment_amount),r.payment_currency):'US$ '+Number(r.price_usd).toFixed(2)}</label>}<label className="flex gap-2 text-sm"><input type="checkbox" required name="confirmar"/> Confirmo mi decisión.</label><div className="flex flex-wrap gap-2"><button name="decision" value="assign" disabled={(['PREMIUM','UPGRADE'].includes(r.plan)&&!premium)||(Number(r.price_usd)>0&&!r.payment_proof_path)} className="rounded-lg bg-[#D4AF37] px-4 py-3 font-bold text-black">Asignar cuenta disponible</button><button name="decision" value="reject" className="rounded-lg border px-4 py-3">Rechazar</button></div></form>}
 {r.status==='ASSIGNED'&&<form action={review} className="space-y-3"><input type="hidden" name="id" value={r.id}/><div className="grid gap-2 sm:grid-cols-2"><label className="text-sm">Inicio real según proveedor<input type="date" name="start" required className="block w-full rounded-lg border bg-background p-2"/></label><label className="text-sm">Último día de servicio<input type="date" name="expires" required className="block w-full rounded-lg border bg-background p-2"/></label></div><label className="flex gap-2 text-sm"><input type="checkbox" required name="confirmar"/> Confirmo las fechas verificadas con el proveedor.</label><button name="decision" value="activate" className="rounded-lg bg-[#D4AF37] px-4 py-3 font-bold text-black">Confirmar activación real</button></form>}
 {r.status==='PENDING'&&!r.inventory_required&&<form action={review} className="space-y-3"><input type="hidden" name="id" value={r.id}/><label className="block text-sm">Último día de servicio (hora Lima)<input type="date" name="expires" className="mt-1 block w-full rounded-lg border bg-background p-2"/></label><label className="flex gap-2 text-sm"><input type="checkbox" name="confirmar" required/> Solicitud anterior: confirmo servicio manualmente habilitado y pago verificado si corresponde.</label><div className="flex flex-wrap gap-2"><button name="decision" value="confirm" className="rounded-lg bg-[#D4AF37] px-4 py-3 font-bold text-black" disabled={r.plan==='PREMIUM'&&!premium}>Confirmar activación</button><button name="decision" value="reject" className="rounded-lg border px-4 py-3">Rechazar</button></div></form>}</article>})}</div>
}
