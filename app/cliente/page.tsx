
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
  LogOut,
} from 'lucide-react'

import { createClient } from '@/lib/supabase/server'
import { BrandLogo } from '@/components/brand-logo'
import { signOut } from '@/app/actions/auth'

const services = [
  { name: 'Remesas', icon: ArrowLeftRight },
  { name: 'Encomiendas', icon: Package },
  { name: 'FAZZIL TV', icon: Tv },
  { name: 'Juegos', icon: Gamepad2 },
  { name: 'Membresias', icon: Crown },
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

  if (!user || userError) {
    redirect('/login')
  }

  const [profile, membership, balance] = await Promise.all([
    supabase
      .from('customer_profiles')
      .select('full_name')
      .eq('id', user.id)
      .maybeSingle(),

    supabase.rpc('fivip_effective_plan'),

    supabase.rpc('fivip_get_test_balance'),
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

  const points =
    balance.error || balance.data == null
      ? 'No disponible'
      : `${balance.data} FP`

  return (
    <div className="min-h-dvh bg-[#101010] text-white">
      <main className="mx-auto max-w-5xl px-5 py-6">

        <header className="mb-8 flex items-center justify-between">
          <BrandLogo />

          <UserCircle
            className="h-8 w-8 text-[#D4AF37]"
          />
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
            <span>Membresia {plan}</span>
          </div>
        </section>

        <section className="mb-8 rounded-2xl border border-[#D4AF37]/40 bg-[#292216] p-6">

          <div className="flex items-center justify-between">
            <p className="text-sm text-[#D4AF37]">
              FIVIP POINTS
            </p>

            <Wallet className="h-7 w-7 text-[#D4AF37]" />
          </div>

          <p className="mt-3 text-4xl font-bold text-[#D4AF37]">
            {points}
          </p>

          <p className="mt-3 text-xs text-zinc-400">
            Puntos de prueba sin valor monetario.
          </p>

        </section>

        <h2 className="mb-4 text-lg font-semibold">
          Nuestros servicios
        </h2>

        <section className="grid grid-cols-2 gap-3 md:grid-cols-3">

          {services.map(({ name, icon: Icon }) => (
            <div
              key={name}
              className="flex min-h-36 flex-col items-center justify-center gap-3 rounded-2xl border border-zinc-800 bg-[#202020] p-5"
            >
              <Icon className="h-9 w-9 text-[#D4AF37]" />

              <span className="text-center text-sm font-semibold">
                {name}
              </span>

              <span className="text-xs text-zinc-500">
                Proximamente
              </span>
            </div>
          ))}

        </section>

        <footer className="mt-10 border-t border-zinc-800 pt-6">

          <p className="mb-4 text-center text-xs text-zinc-500">
            FIVIP PRO V6 - SUPER APP
          </p>

          <form action={signOut}>
            <button
              type="submit"
              className="mx-auto flex items-center gap-2 rounded-xl border border-zinc-700 px-5 py-3 text-sm text-zinc-300"
            >
              <LogOut className="h-4 w-4" />
              Cerrar sesion
            </button>
          </form>

        </footer>

      </main>
    </div>
  )
}
