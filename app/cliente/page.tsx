export const dynamic = 'force-dynamic'
import { redirect } from 'next/navigation'
import {orderedRates,rateKey,rateLabel,formatRate,type CustomerRate} from '@/lib/customer-rates'
import {
  ArrowLeftRight,
  Package,
  Tv,
  Gamepad2,
  Crown,
  Headset,
  Wallet,
  UserCircle,
  Download,
} from 'lucide-react'

import { createClient } from '@/lib/supabase/server'
import { BrandLogo } from '@/components/brand-logo'
import { isCustomer } from '@/lib/customer-access'
import { MobileNav } from '@/components/cliente/mobile-nav'
import { ClientPointsHistory } from '@/components/cliente/points-history'
import { CustomerProfileForm } from '@/components/cliente/profile-form'
import CustomerNotices from '@/components/cliente/customer-notices'
import {SecureSignOut} from '@/components/secure-sign-out'
const services = [
  { name: 'Remesas', icon: ArrowLeftRight },
  { name: 'Encomiendas', icon: Package },
  { name: 'FAZZIL TV', icon: Tv },
  { name: 'FIVIP STORE', icon: Package },
  { name: 'Juegos', icon: Gamepad2 },
  { name: 'Membresías', icon: Crown },
  { name: 'Soporte', icon: Headset },
]

export default async function ClientePage() {
  const supabase = await createClient()

  if (!supabase) {
    throw new Error('Supabase V6 no configurado.')
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (!user || userError || !(await isCustomer(supabase))) {
    redirect('/login')
  }

 const [profile, membership, balance, membershipDetails, benefits, publishedRates] = await Promise.all([
    supabase
      .from('customer_profiles')
     .select('full_name, country, whatsapp, document_country, document_type, document_number, shipping_address')
      .eq('id', user.id)
      .maybeSingle(),

    supabase.rpc('fivip_effective_plan'),

    supabase.rpc('fivip_get_test_balance'),
supabase
  .from('customer_memberships')
  .select('expires_at')
  .eq('user_id', user.id)
  .maybeSingle(),
    supabase.rpc('fivip_customer_benefits_summary'),
    supabase.rpc('fivip_customer_compare_rates'),
  ])

  const rates = publishedRates.error ? [] : orderedRates((publishedRates.data??[]) as CustomerRate[]) as (CustomerRate & {standard_rate?:number|string|null;premium_rate?:number|string|null})[]
  const name = profile.data?.full_name || 'Cliente FIVIP'

  const premium =
    !membership.error && membership.data === 'PREMIUM'

  const plan = membership.error
    ? 'No disponible'
    : premium
      ? 'PREMIUM'
      : membership.data === 'STANDARD'
        ? 'STANDARD'
        : 'No disponible'
const expiresAt = membershipDetails.error
  ? null
  : membershipDetails.data?.expires_at

const expiresTime = expiresAt
  ? Date.parse(expiresAt)
  : NaN

const validExpiry = Number.isFinite(expiresTime)

const expiryDate = validExpiry
  ? new Date(expiresTime).toLocaleDateString('es-PE', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'America/Lima',
    })
  : 'No disponible'

const remainingDays = validExpiry
  ? Math.max(0, Math.ceil(
      (expiresTime - Date.now()) / 86400000
    ))
  : null
  const points =
    balance.error || balance.data == null
      ? 'No disponible'
      : `${balance.data} FP`

  if (!profile.error && (!profile.data?.full_name || !profile.data?.country || !profile.data?.whatsapp || !profile.data?.document_country || !profile.data?.document_type || !profile.data?.document_number)) return <main className="min-h-dvh bg-[#101010] p-4 text-white"><div className="mx-auto max-w-md space-y-4"><BrandLogo/><CustomerProfileForm fullName={profile.data?.full_name} country={profile.data?.country} whatsapp={profile.data?.whatsapp} documentCountry={profile.data?.document_country} documentType={profile.data?.document_type} documentNumber={profile.data?.document_number} shippingAddress={profile.data?.shipping_address}/><SecureSignOut><button type="submit" className="text-sm text-zinc-300">Cerrar sesión</button></SecureSignOut></div></main>
  return (
    <div
      id="inicio"
      className="fivip-responsive fivip-installed-screen min-h-dvh bg-[#101010] text-white"
    >
      <main className="fivip-client-content mx-auto max-w-5xl px-3 pt-4 pb-28 sm:px-4 md:px-6 md:pb-8">

        <header className="mb-5 flex flex-wrap items-center justify-between gap-3 sm:mb-8">
          <BrandLogo />

          <div className="flex items-center gap-2"><CustomerNotices userId={user.id}/><a href="/cliente/cuenta" aria-label="Mi cuenta">
            <UserCircle className="h-8 w-8 text-[#D4AF37]" />
          </a></div>
        </header>

        <a href="/instalar" className="mb-4 flex items-center gap-3 rounded-xl border border-[#D4AF37]/40 bg-[#181818] p-3 text-sm font-semibold text-[#D4AF37]"><Download size={20} className="shrink-0"/><span>Instalar FIVIP PRO y configurar notificaciones</span></a>
        <section className="mb-6">

          <p className="text-sm text-zinc-400">
            Bienvenido a FIVIP PRO
          </p>

          <h1 className="mt-1 text-2xl font-bold">
            Hola, {name}
          </h1>

          <div className="mt-3 flex items-center gap-2 text-[#D4AF37]">
            <Crown className="h-5 w-5" />
            <span>Membresía {plan}</span>
          </div>
{premium && (
  <div className="mt-3 rounded-xl border border-[#D4AF37]/30 bg-[#292216] p-4">
    <p className="text-xs text-zinc-400">
      Vencimiento de membresía
    </p>

    <p className="mt-1 font-semibold text-[#D4AF37]">
      {expiryDate}
    </p>

    <p className="mt-1 text-sm text-zinc-300">
      {remainingDays !== null
        ? `${remainingDays} días restantes`
        : 'Días restantes no disponibles'}
    </p>
  </div>
)}
        </section>

        <section className="mb-5 rounded-2xl border border-[#D4AF37]/50 bg-[#181818] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold text-[#D4AF37]">TASAS DEL DÍA · A BOLÍVARES</h2><span className="text-xs text-zinc-400">{plan}</span></div>
          {rates[0]?.published_at&&<p className="mt-1 text-xs text-zinc-400">Actualizado: {new Date(rates[0].published_at).toLocaleString('es-PE',{timeZone:'America/Lima'})}</p>}
          {rates.length===0?<p className="mt-3 text-sm text-zinc-400">Tasas no disponibles por el momento.</p>:<div className="mt-3"><div className="grid grid-cols-[minmax(0,1fr)_minmax(0,0.65fr)_minmax(0,0.65fr)] gap-2 border-b border-zinc-700 pb-2 text-xs font-bold"><span>Moneda</span><span className="text-right text-zinc-300">STANDARD</span><span className="text-right text-[#D4AF37]">PREMIUM</span></div>{rates.map(r=><div key={rateKey(r)} className="grid grid-cols-[minmax(0,1fr)_minmax(0,0.65fr)_minmax(0,0.65fr)] items-center gap-2 border-b border-zinc-800 py-2"><span className="text-xs text-zinc-300">{rateLabel(r)}</span><strong className="break-words text-right text-sm tabular-nums">{Number(r.standard_rate)>0?formatRate(Number(r.standard_rate)):'—'}</strong><strong className="break-words text-right text-sm tabular-nums text-[#D4AF37]">{Number(r.premium_rate)>0?formatRate(Number(r.premium_rate)):'—'}</strong></div>)}</div>}
          <a href="/cliente/remesas" className="mt-4 flex min-h-11 items-center justify-center rounded-lg bg-[#D4AF37] px-3 font-bold text-black">Calcular envío →</a>
        </section>

        {premium && (
          <section className="mb-5 space-y-3 rounded-xl border border-[#D4AF37]/40 bg-[#181818] p-4">
            <a href="/cliente/membresia" className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm text-zinc-300">Tu ahorro Premium acumulado</span>
              <strong className="text-xl tabular-nums text-[#D4AF37]">{benefits.error || benefits.data?.real_total == null || !Number.isFinite(Number(benefits.data.real_total)) ? 'No disponible' : 'US$ ' + Number(benefits.data.real_total).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} →</strong>
            </a>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="rounded-lg border border-zinc-700 p-3">
                <p className="flex items-center gap-2 text-sm font-bold"><Tv className="h-4 w-4 text-[#D4AF37]"/> FAZZIL TV incluido</p>
                <p className="mt-1 text-xs text-zinc-300">Sin costo adicional con Premium.</p>
                <a href="/cliente/fazzil" className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-[#D4AF37]">Solicitar activación →</a>
              </div>
              <div className="rounded-lg border border-zinc-700 p-3">
                <p className="flex items-center gap-2 text-sm font-bold"><Package className="h-4 w-4 text-[#D4AF37]"/> Encomiendas</p>
                <p className="mt-1 text-xs text-zinc-300">Ahorra US$1 por kg en los primeros 10 kg elegibles, hasta US$10.</p>
                <a href="/cliente/membresia" className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-[#D4AF37]">Ver beneficios →</a>
              </div>
            </div>
            <a href="/cliente/membresia" className="flex min-h-11 items-center justify-center rounded-lg border border-[#D4AF37]/40 px-3 text-sm font-bold text-[#D4AF37]">Todos mis beneficios Premium →</a>
          </section>
        )}

        {plan === 'STANDARD' && (
          <a href="/cliente/membresia" className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-[#D4AF37]/30 bg-[#181818] px-4 py-3">
            <span className="text-sm text-zinc-300">Podrías haber ahorrado con Premium</span>
            <span className="shrink-0 font-bold tabular-nums text-[#D4AF37]">{benefits.error || benefits.data?.potential_total == null || !Number.isFinite(Number(benefits.data.potential_total)) ? 'No disponible' : 'US$ ' + Number(benefits.data.potential_total).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} →</span>
          </a>
        )}

        <section
          id="puntos"
          className="mb-8 scroll-mt-6 rounded-2xl border border-[#D4AF37]/40 bg-[#292216] p-5 md:p-6"
        >

          <div className="flex items-center justify-between">

            <p className="text-sm text-[#D4AF37]">
              FIVIP POINTS
            </p>

            <Wallet className="h-7 w-7 text-[#D4AF37]" />

          </div>

          <p className="mt-3 break-words text-3xl font-bold tabular-nums text-[#D4AF37] sm:text-4xl">
            {points}
          </p>

          <p className="mt-3 text-xs text-zinc-400">
            Puntos de prueba sin valor monetario.
          </p>
          <a href="/cliente/puntos" className="mt-4 flex min-h-11 items-center justify-center rounded-lg border border-[#D4AF37]/50 px-3 text-sm font-bold text-[#D4AF37]">Ver FIVIP Points →</a>

        </section>

<ClientPointsHistory />
        <section id="servicios" className="scroll-mt-6">

          <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">Nuestros servicios</h2><a href="/cliente/tasas" className="rounded-lg border border-[#D4AF37]/50 px-3 py-2 text-sm font-bold text-[#D4AF37]">Tasas del día →</a><a href="/cliente/solicitudes" className="rounded-lg border border-[#D4AF37]/50 px-3 py-2 text-sm font-bold text-[#D4AF37]">Mis solicitudes →</a><a href="/cliente/tienda" className="rounded-lg border border-[#D4AF37]/50 px-3 py-2 text-sm font-bold text-[#D4AF37]">Mis pedidos →</a></div>

          <div className="fivip-module-grid grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-3">

            {services.map(({ name, icon: Icon }) => name === 'FIVIP STORE' ? (
              <a key={name} href="/tienda" className="flex min-h-32 flex-col items-center justify-center gap-3 rounded-2xl border border-[#D4AF37]/50 bg-[#292216] p-3 sm:p-4 md:min-h-36"><Icon className="h-8 w-8 text-[#D4AF37]"/><span className="text-sm font-semibold">{name}</span><span className="text-xs text-[#D4AF37]">Ver tiendas →</span></a>
            ) : name === 'Membresías' ? (
              <a key={name} href="/cliente/membresia" className="flex min-h-32 flex-col items-center justify-center gap-3 rounded-2xl border border-[#D4AF37]/50 bg-[#292216] p-3 sm:p-4 md:min-h-36">
                <Icon className="h-8 w-8 text-[#D4AF37]" />
                <span className="text-center text-sm font-semibold">{name}</span>
                <span className="text-xs text-[#D4AF37]">Mis beneficios →</span>
              </a>
            ) : name === 'FAZZIL TV' ? (
              <a key={name} href="/cliente/fazzil" className="flex min-h-32 flex-col items-center justify-center gap-3 rounded-2xl border border-[#D4AF37]/50 bg-[#292216] p-3 sm:p-4 md:min-h-36">
                <Icon className="h-8 w-8 text-[#D4AF37]" />
                <span className="text-center text-sm font-semibold">{name}</span>
                <span className="text-xs text-[#D4AF37]">Mis suscripciones →</span>
              </a>
            ) : name === 'Encomiendas' ? (
              <a key={name} href="/cliente/encomiendas" className="flex min-h-32 flex-col items-center justify-center gap-3 rounded-2xl border border-[#D4AF37]/50 bg-[#292216] p-3 sm:p-4 md:min-h-36">
                <Icon className="h-8 w-8 text-[#D4AF37]" />
                <span className="text-center text-sm font-semibold">{name}</span>
                <span className="text-xs text-[#D4AF37]">Mis encomiendas →</span>
              </a>
            ) : name === 'Remesas' ? (
              <a key={name} href="/cliente/remesas" className="flex min-h-32 flex-col items-center justify-center gap-3 rounded-2xl border border-[#D4AF37]/50 bg-[#292216] p-3 sm:p-4 md:min-h-36 focus-visible:outline-2 focus-visible:outline-[#D4AF37]">
                <Icon className="h-8 w-8 text-[#D4AF37]" />
                <span className="text-center text-sm font-semibold">{name}</span>
                <span className="text-xs text-[#D4AF37]">Calcular envío →</span>
              </a>
            ) : (
              <div
                key={name}
                className="flex min-h-32 flex-col items-center justify-center gap-3 rounded-2xl border border-zinc-800 bg-[#202020] p-3 sm:p-4 md:min-h-36"
              >

                <Icon className="h-8 w-8 text-[#D4AF37]" />

                <span className="text-center text-sm font-semibold">
                  {name}
                </span>

                <span className="text-xs text-zinc-500">
                  Próximamente
                </span>

              </div>
            ))}

          </div>

        </section>

        <section id="soporte" className="mt-8 scroll-mt-6 rounded-xl border border-zinc-800 bg-[#202020] p-4">
          <h2 className="font-bold text-[#D4AF37]">¿Necesitas ayuda?</h2>
          <p className="mt-2 text-sm text-zinc-300">Consulta nuestros servicios con el equipo FIVIP.</p>
          <a href="https://wa.me/51903471428" target="_blank" rel="noopener noreferrer" className="mt-3 flex min-h-11 items-center justify-center rounded-lg border border-[#D4AF37]/50 px-3 py-2 font-semibold text-[#D4AF37]">Contactar por WhatsApp</a>
        </section>
        <footer id="cuenta" className="mt-10 border-t border-zinc-800 pt-6">
          <a href="/cliente/historial" className="flex items-center justify-between rounded-xl border border-zinc-700 p-4"><span>Historial de mis servicios</span><span className="text-[#D4AF37]">Ver historial →</span></a>
          <a href="/cliente/referidos" className="flex items-center justify-between rounded-xl border border-zinc-700 p-4"><span>Invitar amigos</span><span className="text-[#D4AF37]">Referidos →</span></a>
          <a href="/cliente/cuenta" className="flex items-center justify-between rounded-xl border border-zinc-700 p-4"><span>Mi cuenta</span><span className="text-[#D4AF37]">Ver perfil →</span></a>
          <p className="mt-6 text-center text-xs text-zinc-500">FIVIP PRO V6 - SUPER APP</p>
        </footer>

      </main>

      <MobileNav />

    </div>
  )
}
