import Link from 'next/link'
import {redirect} from 'next/navigation'
import {Crown,ArrowLeft} from 'lucide-react'
import {createClient} from '@/lib/supabase/server'
import {classifyMembership,renewalCutoff,remainingMembershipDays,membershipStateLabel,RENEWAL_WINDOW_DAYS} from '@/lib/membership-status'
import {queuePage,queueRange,queueCount} from '@/lib/remittance-queue'
import {QueuePagination} from '@/components/remittance-queue-pagination'

export const dynamic='force-dynamic'
const path='/clientes/membresias'
const format=(s:string|null)=>s&&Number.isFinite(Date.parse(s))?new Date(s).toLocaleString('es-PE',{timeZone:'America/Lima',dateStyle:'medium',timeStyle:'short'}):'Sin fecha válida'
const views=['todas','vigentes','por-vencer','vencidas','inactivas'] as const
type View=typeof views[number]
export default async function PremiumAdmin({searchParams}:{searchParams:Promise<{estado?:string;pagina?:string}>}){
 const db=await createClient();if(!db)throw Error('Servicio no disponible')
 const {data:auth,error:authError}=await db.auth.getUser();if(authError||!auth.user)redirect('/login')
 const permission=await db.rpc('fivip_is_super_admin');if(permission.error||permission.data!==true)redirect('/cliente')
 const p=await searchParams,view=views.includes(p.estado as View)?p.estado as View:'todas',page=queuePage(p.pagina),range=queueRange(page)
 const now=new Date(),current=now.toISOString(),cutoff=renewalCutoff(now)
 const filter=(query:ReturnType<ReturnType<typeof db.from>['select']>, state:View)=>{
  const q=query.eq('plan_code','PREMIUM')
  if(state==='vigentes')return q.eq('status','ACTIVE').gt('expires_at',current)
  if(state==='por-vencer')return q.eq('status','ACTIVE').gt('expires_at',current).lte('expires_at',cutoff)
  if(state==='vencidas')return q.eq('status','ACTIVE').lte('expires_at',current)
  if(state==='inactivas')return q.or('status.neq.ACTIVE,expires_at.is.null')
  return q
 }
 const [list,...counts]=await Promise.all([
  filter(db.from('customer_memberships').select('user_id,plan_code,status,expires_at',{count:'exact'}),view).order('expires_at',{ascending:true,nullsFirst:false}).order('user_id').range(range.from,range.to),
  ...views.map(v=>filter(db.from('customer_memberships').select('user_id',{count:'exact',head:true}),v))
 ])
 const rows=(list.data??[]) as {user_id:string;plan_code:string;status:string;expires_at:string|null}[]
 const members=rows.length?await db.from('customer_profiles').select('id,full_name').in('id',rows.map(r=>r.user_id)):{data:[],error:null}
 const names=new Map((members.data??[]).map(r=>[r.id,r.full_name]))
 const labels=['Todas las Premium','Vigentes','Vencen en 7 días','Vencidas','Inactivas']
 return <div className="space-y-5"><Link href="/clientes" className="inline-flex items-center gap-2 text-sm text-[#D4AF37]"><ArrowLeft size={17}/> Clientes</Link><header><h1 className="flex items-center gap-2 text-2xl font-bold"><Crown className="text-[#D4AF37]"/> Control de membresías Premium</h1><p className="mt-2 text-sm text-muted-foreground">Consulta vencimientos y gestiona renovaciones desde el registro del cliente. No se realizan cobros automáticos.</p></header><section className="grid grid-cols-2 gap-2 lg:grid-cols-5">{views.map((v,i)=><Link key={v} href={path+'?estado='+v} aria-current={v===view?'page':undefined} className={'rounded-xl border bg-card p-3 '+(v===view?'border-[#D4AF37]':'')}><p className="text-xs text-muted-foreground">{labels[i]}</p><p className="mt-2 text-2xl font-bold tabular-nums text-[#D4AF37]">{queueCount(counts[i])??'—'}</p></Link>)}</section><p className="text-xs text-muted-foreground">Las próximas a vencer están incluidas en las vigentes. El plazo de renovación es de {RENEWAL_WINDOW_DAYS} días desde ahora; las fechas se muestran en hora de Lima.</p><QueuePagination page={page} count={queueCount(list)} base={path} params={{estado:view}}/>{list.error?<p role="alert" className="rounded-xl border p-3">No se pudieron consultar las membresías.</p>:!rows.length?<p className="rounded-xl border p-4">No hay membresías en esta página.</p>:<section className="space-y-2">{rows.map(m=>{const state=classifyMembership(m,now),days=remainingMembershipDays(m.expires_at,now);return <article key={m.user_id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4"><div className="min-w-0 space-y-1"><p className="font-semibold">{names.get(m.user_id)||'Cliente FIVIP'}</p><p className="text-sm text-muted-foreground">{format(m.expires_at)}{(state==='active'||state==='expiring')&&days!==null?' · '+days+' días restantes':''}</p><p className={'text-sm font-semibold '+(state==='expiring'?'text-amber-400':state==='expired'||state==='inactive'?'text-red-400':'text-[#D4AF37]')}>{membershipStateLabel[state]}</p></div><Link href={'/clientes?q='+encodeURIComponent(m.user_id)} className="rounded-lg border border-[#D4AF37]/50 px-3 py-2.5 text-sm font-semibold text-[#D4AF37]">Ver / renovar</Link></article>})}</section>}</div>
}
