import { redirect } from 'next/navigation'
import { Crown, ArrowLeft } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { isCustomer } from '@/lib/customer-access'
import { classifyMembership, remainingMembershipDays, membershipStateLabel } from '@/lib/membership-status'
import { BrandLogo } from '@/components/brand-logo'

export const dynamic = 'force-dynamic'
type Summary = {
  plan_code: string
  real_month: number
  potential_month: number
  real_total: number
  potential_total: number
  services: { code: string; name: string; real_month: number; potential_month: number }[]
  history: { month: string; real_usd: number; potential_usd: number }[]
}
const usd = (n: number) => 'US$ ' + Number(n).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export default async function MembershipPage() {
  const db = await createClient()
  if (!db || !(await isCustomer(db))) redirect('/login')
  const {data:auth,error:authError}=await db.auth.getUser()
  if(authError||!auth.user)redirect('/login')
  const [{data,error},quota,details,planPrice,payments]=await Promise.all([
    db.rpc('fivip_customer_benefits_summary'),db.rpc('fivip_envio_cupos'),
    db.from('customer_memberships').select('plan_code,status,expires_at').eq('user_id',auth.user.id).maybeSingle(),
    db.from('membership_plans').select('monthly_price_usd').eq('code','PREMIUM').eq('active',true).maybeSingle(),
    db.from('membership_payments').select('id,source,amount_usd,months,approved_at,created_at').eq('user_id',auth.user.id).eq('status','APPROVED').order('created_at',{ascending:false}).order('id').limit(12)
  ])
  const now=new Date(),state=details.error?'unknown':classifyMembership(details.data,now),expiresAt=details.data?.expires_at??null,remaining=remainingMembershipDays(expiresAt,now)
  const price=planPrice.error?NaN:Number(planPrice.data?.monthly_price_usd),validPrice=Number.isFinite(price)&&price>0
  const balance = quota.data?.[0] as { disponibles: number; ciclo: string } | undefined
  const s = data as Summary | null
  const premium = s?.plan_code === 'PREMIUM'
  const month = Number(premium ? s?.real_month : s?.potential_month)
  return <main className="min-h-dvh bg-[#101010] px-4 py-5 text-white">
    <div className="mx-auto max-w-3xl space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3"><BrandLogo/><a href="/cliente" className="flex min-h-11 items-center gap-2 rounded-lg border border-zinc-700 px-3"><ArrowLeft size={18}/> Volver</a></header>
      <section className="rounded-2xl border border-[#D4AF37]/50 bg-[#292216] p-5">
        <h1 className="flex items-center gap-2 text-xl font-bold text-[#D4AF37]"><Crown/> Centro de beneficios</h1>
        {s && !error && <p className="mt-2">Tu membresía: {s.plan_code}</p>}
        <p className="mt-2 text-sm text-zinc-300">Premium · {validPrice?usd(price)+' al mes':'Precio no disponible'}</p>
        {state!=='standard'&&state!=='unknown'&&<div className="mt-3 space-y-1 rounded-xl border border-[#D4AF37]/30 bg-[#181818] p-3 text-sm"><p className={'font-semibold '+(state==='expiring'?'text-amber-300':'text-[#D4AF37]')}>{membershipStateLabel[state]}</p>{remaining!==null&&expiresAt&&<p>Vencimiento: {new Date(expiresAt).toLocaleString('es-PE',{timeZone:'America/Lima',dateStyle:'medium',timeStyle:'short'})}{(state==='active'||state==='expiring')&&' · '+remaining+' días restantes'}</p>}</div>}
        {state==='unknown'&&<p className="mt-2 text-xs text-zinc-400">No se pudo verificar el vencimiento.</p>}
        <a href="https://wa.me/51903471428?text=Hola%20FIVIP%2C%20quisiera%20consultar%20la%20activaci%C3%B3n%20o%20renovaci%C3%B3n%20de%20mi%20membres%C3%ADa%20Premium." target="_blank" rel="noopener noreferrer" className="mt-4 flex min-h-11 items-center justify-center rounded-xl bg-[#D4AF37] px-4 text-center text-sm font-bold text-black">{premium?'Consultar renovación':'Solicitar Premium'}</a>
      </section>
      <section className="rounded-2xl border border-zinc-800 bg-[#181818] p-5">
        <h2 className="font-semibold text-[#D4AF37]">Encomiendas Premium</h2>
        <p className="mt-2 text-sm text-zinc-300">US$1 de descuento por kilo facturable hasta 10 kg por ciclo mensual. Los kilos sin usar no se acumulan.</p>
        {premium && (balance ? <>
          <p className="mt-3 text-xl font-bold">{balance.disponibles} de 10 kg disponibles</p>
          <p className="text-sm text-zinc-400">{10-balance.disponibles} kg usados · Ciclo desde el {new Date(balance.ciclo).toLocaleDateString('es-PE',{timeZone:'America/Lima'})}</p>
        </> : <p>Saldo no disponible</p>)}
      </section>
      <section className="rounded-2xl border border-zinc-800 bg-[#181818] p-5"><h2 className="font-semibold text-[#D4AF37]">Activaciones y renovaciones confirmadas</h2>{payments.error?<p className="mt-2 text-sm text-zinc-400">No se pudo consultar el historial.</p>:!payments.data?.length?<p className="mt-2 text-sm text-zinc-400">Todavía no tienes activaciones registradas.</p>:<ul className="mt-2 divide-y divide-zinc-800">{payments.data.map(p=><li key={p.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm"><div><p className="font-semibold">{p.source==='COURTESY'?'Cortesía':'Pago confirmado'} · {p.months} {p.months===1?'mes':'meses'}</p><p className="text-xs text-zinc-400">{new Date(p.approved_at??p.created_at).toLocaleDateString('es-PE',{timeZone:'America/Lima'})}</p></div><strong>{p.amount_usd==null?'No disponible':usd(p.amount_usd)}</strong></li>)}</ul>}<p className="mt-2 text-xs text-zinc-400">Últimos 12 registros aprobados. Consultar la renovación no efectúa ningún cobro.</p></section>
      {error || !s ? <p role="alert" className="rounded-xl border border-zinc-700 p-4">No se pudo consultar tu historial. Intenta nuevamente.</p> : <>
        <section className="space-y-3 rounded-2xl border border-[#D4AF37]/40 bg-[#181818] p-5">
          <p className="text-sm text-zinc-300">{premium ? 'Beneficios reales este mes' : 'Ahorro potencial este mes'}</p>
          <p className="break-words text-3xl font-bold text-[#D4AF37]">{usd(month)}</p>
          {validPrice&&<div role="progressbar" aria-label="Beneficios respecto al precio mensual" aria-valuenow={Math.min(100, Math.max(0, month / price * 100))} className="h-2 overflow-hidden rounded-full bg-zinc-700"><div className="h-full bg-[#D4AF37]" style={{width: Math.min(100, Math.max(0, month / price * 100)) + '%'}}/></div>}
          <p className="text-sm text-zinc-300">{premium ? (!validPrice?'Precio de referencia no disponible.':month >= price ? 'Tus beneficios de este mes alcanzan el precio mensual de Premium.' : 'Te faltan ' + usd(price-month) + ' para alcanzar el precio mensual.') : 'Con Premium podrías obtener estos beneficios en operaciones equivalentes.'}</p>
          {validPrice&&<p className="text-sm">Diferencia frente al precio mensual de referencia: <strong>{usd(month-price)}</strong></p>}
          <p className="text-xs text-zinc-400">Mes calendario de Perú. Comparación con el precio de lista, no con cobros efectivos de tu membresía.</p>
        </section>
        <section className="rounded-2xl border border-zinc-700 bg-[#181818] p-5">
          <h2 className="font-bold text-[#D4AF37]">Beneficios por servicio · este mes</h2>
          {s.services.map(v=><div key={v.code} className="flex flex-wrap justify-between gap-2 border-b border-zinc-800 py-3 text-sm"><span>{v.name}</span><strong>{usd(premium?v.real_month:v.potential_month)}</strong></div>)}
          <p className="mt-3 text-xs text-zinc-400">Solo se incluyen beneficios confirmados y registrados; no cotizaciones.</p>
        </section>
        <section className="space-y-3 rounded-2xl border border-zinc-700 bg-[#181818] p-5">
          <h2 className="font-bold text-[#D4AF37]">Histórico acumulado</h2>
          <p>Beneficios reales: <strong>{usd(s.real_total)}</strong></p>
          <p>Ahorros potenciales: <strong>{usd(s.potential_total)}</strong></p>
          {s.history.length === 0 ? <p className="text-sm text-zinc-400">Todavía no hay beneficios registrados.</p> : s.history.map(h=><div key={h.month} className="border-t border-zinc-800 pt-3 text-sm"><strong>{h.month}</strong><p>Real: {usd(h.real_usd)} · Potencial: {usd(h.potential_usd)}</p></div>)}
          <p className="text-xs text-zinc-400">Los beneficios no son saldo FP ni dinero retirable.</p>
        </section>
        <a href="/cliente/remesas" className="flex min-h-12 items-center justify-center rounded-xl bg-[#D4AF37] px-4 text-center font-bold text-black">Comparar tasas de remesas</a>
      </>}
    </div>
  </main>
}
