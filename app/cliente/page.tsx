export const dynamic = 'force-dynamic'
import { redirect } from 'next/navigation'
import {
  ArrowLeftRight,
  Package,
  Tv,
  Gamepad2,
  Crown,
  Headset,
  Wallet,
  UserCircle,
} from 'lucide-react'

import { createClient } from '@/lib/supabase/server'
import { BrandLogo } from '@/components/brand-logo'
import { isCustomer } from '@/lib/customer-access'
import { MobileNav } from '@/components/cliente/mobile-nav'
import { ClientPointsHistory } from '@/components/cliente/points-history'
import { CustomerProfileForm } from '@/components/cliente/profile-form'
import CustomerReceiptAlerts from '@/components/cliente/receipt-alerts'
import CustomerNotices from '@/components/cliente/customer-notices'
import {SecureSignOut} from '@/components/secure-sign-out'
const services = [
  { name: 'Remesas', icon: ArrowLeftRight },
  { name: 'Encomiendas', icon: Package },
  { name: 'FAZZIL TV', icon: Tv },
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

 const [profile, membership, balance, membershipDetails] = await Promise.all([
    supabase
      .from('customer_profiles')
     .select('full_name, country, whatsapp')
      .eq('id', user.id)
      .maybeSingle(),

    supabase.rpc('fivip_effective_plan'),

    supabase.rpc('fivip_get_test_balance'),
supabase
  .from('customer_memberships')
  .select('expires_at')
  .eq('user_id', user.id)
  .maybeSingle(),
  ])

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

  return (
    <div
      id="inicio"
      className="fivip-responsive fivip-installed-screen min-h-dvh bg-[#101010] text-white"
    >
      <main className="fivip-client-content mx-auto max-w-5xl px-3 pt-4 pb-28 sm:px-4 md:px-6 md:pb-8">

        <header className="mb-5 flex flex-wrap items-center justify-between gap-3 sm:mb-8">
          <BrandLogo />

          <a href="#cuenta" aria-label="Mi cuenta">
            <UserCircle className="h-8 w-8 text-[#D4AF37]" />
          </a>
        </header>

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

        <section className="mb-5 rounded-xl border border-[#D4AF37]/50 bg-[#292216] p-4"><p className="text-sm font-bold text-[#D4AF37]">STANDARD vs. PREMIUM</p><div className="mt-3 grid grid-cols-2 gap-2 text-sm"><div className="rounded-lg bg-[#181818] p-3"><p className="font-bold">Standard</p><p className="text-zinc-300">Sin mensualidad</p></div><div className="rounded-lg border border-[#D4AF37]/50 bg-[#181818] p-3"><p className="font-bold text-[#D4AF37]">Premium</p><p className="text-zinc-300">US$10 / mes</p></div></div><p className="mt-3 text-sm text-zinc-300">{premium?'Consulta cuánto ahorras en cada envío.':'Descubre cuánto podrías ahorrar en cada envío.'}</p><a href="/cliente/remesas" className="mt-3 flex min-h-11 items-center justify-center rounded-lg bg-[#D4AF37] px-3 text-center text-sm font-bold text-black">Comparar ahorro en moneda local y USD →</a></section>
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

        </section>
<CustomerNotices userId={user.id}/><CustomerReceiptAlerts userId={user.id}/>
<ClientPointsHistory />
        <section id="servicios" className="scroll-mt-6">

          <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">Nuestros servicios</h2><a href="/cliente/tasas" className="rounded-lg border border-[#D4AF37]/50 px-3 py-2 text-sm font-bold text-[#D4AF37]">Tasas del día →</a><a href="/cliente/solicitudes" className="rounded-lg border border-[#D4AF37]/50 px-3 py-2 text-sm font-bold text-[#D4AF37]">Mis solicitudes →</a></div>

          <div className="fivip-module-grid grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-3">

            {services.map(({ name, icon: Icon }) => name === 'Membresías' ? (
              <a key={name} href="/cliente/membresia" className="flex min-h-32 flex-col items-center justify-center gap-3 rounded-2xl border border-[#D4AF37]/50 bg-[#292216] p-3 sm:p-4 md:min-h-36">
                <Icon className="h-8 w-8 text-[#D4AF37]" />
                <span className="text-center text-sm font-semibold">{name}</span>
                <span className="text-xs text-[#D4AF37]">Mis beneficios →</span>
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
        <footer
          id="cuenta"
          className="mt-10 scroll-mt-6 border-t border-zinc-800 pt-6"
        >

          <h2 className="mb-4 text-lg font-semibold">
            Mi cuenta
          </h2>

          <div className="mb-5 rounded-xl border border-zinc-800 bg-[#202020] p-4">

            <p className="font-semibold">{name}</p>

            <p className="mt-1 break-all text-sm text-zinc-400">
              {user.email}
            </p>

            <p className="mt-2 text-sm text-[#D4AF37]">
              Membresía {plan}
            </p>

          </div>
<div className="mb-6">
  <CustomerProfileForm
    fullName={profile.data?.full_name}
    country={profile.data?.country}
    whatsapp={profile.data?.whatsapp}
  />
</div>
          <SecureSignOut><button type="submit" className="mx-auto flex min-h-11 items-center gap-2 rounded-xl border border-zinc-700 px-5 py-3 text-sm text-zinc-300">Cerrar sesión / cambiar cuenta</button></SecureSignOut>

          <p className="mt-6 text-center text-xs text-zinc-500">
            FIVIP PRO V6 - SUPER APP
          </p>

        </footer>

      </main>

      <MobileNav />

    </div>
  )
}
