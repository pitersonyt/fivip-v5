import NotificationBell from '@/components/notification-bell'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { SecureSignOut } from '@/components/secure-sign-out'
import { BrandLogo } from '@/components/brand-logo'
import {
  Send,
  Wallet,
  ArrowLeftRight,
  History,
  Image,
  Banknote,
  UserCircle,
  LogOut,
  LockKeyhole,
} from 'lucide-react'

const modules = [
  { name: 'Nueva remesa', icon: Send },
  { name: 'Tasas Standard', icon: ArrowLeftRight },
  { name: 'Mi billetera', icon: Wallet },
  { name: 'Historial de remesas', icon: History },
  { name: 'Imagen de tasas', icon: Image },
  { name: 'Retirar comisiones', icon: Banknote },
  { name: 'Mi perfil', icon: UserCircle },
]

export default async function AgentPage() {

  const supabase = await createClient()

  if (!supabase) {
    throw new Error('Servicio no disponible')
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (!user || userError) {
    redirect('/login')
  }

  const { data, error } =
    await supabase.rpc('fivip_my_agent_access')

  if (error) {
    throw new Error('No se pudieron verificar los permisos')
  }

  const agent = data?.[0]

  if (!agent) {
    redirect('/login')
  }

  const active = agent.agent_status === 'active'

  return (
    <main className="fivip-responsive fivip-installed-screen min-h-dvh bg-[#101010] text-white">

      <div className="mx-auto max-w-5xl space-y-4 px-3 py-4 sm:space-y-6 sm:px-4 sm:py-6">

        <header className="flex flex-wrap items-center justify-between gap-3">

          <BrandLogo />
          <NotificationBell agent/>

          <SecureSignOut>
            <button
              type="submit"
              className="flex items-center gap-2 rounded-xl border border-zinc-700 px-3 py-2 text-sm"
            >
              <LogOut className="h-4 w-4" />
              Salir
            </button>
          </SecureSignOut>

        </header>

        <section className="rounded-2xl border border-[#D4AF37]/40 bg-[#181818] p-5">

          <p className="flex items-center gap-2 text-sm font-bold text-[#D4AF37]">
            <LockKeyhole className="h-4 w-4" />
            PANEL PRIVADO DE AGENTES
          </p>

          <h1 className="mt-3 text-2xl font-bold">
            Hola, {agent.display_name}
          </h1>

          <p className="mt-2 text-sm text-zinc-400">
            {user.email}
          </p>

          <p className={`mt-3 font-semibold ${
            active ? 'text-green-400' : 'text-red-400'
          }`}>
            {active
              ? 'Cuenta activa'
              : 'Cuenta sin acceso operativo'}
          </p>

        </section>

        {!active ? (

          <section className="rounded-xl border border-red-700 bg-[#181818] p-5">

            <h2 className="font-bold text-red-400">
              Acceso restringido
            </h2>

            <p className="mt-2 text-sm text-zinc-400">
              Comunicate con la administracion de FIVIP
              para verificar el estado de tu cuenta.
            </p>

          </section>

        ) : (

          <>

            <section className="fivip-metric-grid grid grid-cols-2 gap-3">

              <div className="rounded-xl border border-zinc-800 bg-[#181818] p-4">

                <p className="text-sm text-zinc-400">
                  Tu comision
                </p>

                <p className="mt-2 break-words text-2xl font-bold sm:text-3xl text-green-400">
                  {agent.commission_pct == null
                    ? 'Pendiente'
                    : `${Number(agent.commission_pct)}%`}
                </p>

              </div>

              <div className="rounded-xl border border-zinc-800 bg-[#181818] p-4">

                <p className="text-sm text-zinc-400">
                  Tasa de remesas
                </p>

                <p className="mt-2 text-xl font-bold text-[#D4AF37]">
                  STANDARD
                </p>

              </div>

            </section>

            <section className="rounded-2xl border border-[#D4AF37]/40 bg-[#181818] p-5">

              <div className="flex items-center gap-3">
                <Wallet className="h-6 w-6 text-[#D4AF37]" />
                <h2 className="font-bold">
                  Mi billetera
                </h2>
              </div>

              <a href="/agente/billetera" className="fivip-touch-link mt-4 inline-block rounded-lg bg-[#D4AF37] px-4 py-2 font-bold text-black">Ver mi billetera</a>

              <p className="mt-2 text-sm text-zinc-400">
                Aqui podras consultar tus comisiones,
                saldos y movimientos.
              </p>

            </section>

            <section className="grid gap-3 sm:grid-cols-2">

           
{modules.map((module) => {

  const href =
    module.name === 'Mi billetera'
      ? '/agente/billetera'
      : module.name === 'Nueva remesa'
      ? '/agente/remesas'
      : module.name === 'Historial de remesas'
        ? '/agente/remesas#historial'
        : module.name === 'Tasas Standard'
          ? '/agente/tasas'
          : module.name === 'Imagen de tasas'
            ? '/agente/tasas#imagen'
            : null

  const content = (
    <>
      <module.icon className="h-6 w-6 text-[#D4AF37]" />

      <div>
        <p className="font-semibold">
          {module.name}
        </p>

        <p className={`text-xs ${
          href ? 'text-green-400' : 'text-zinc-500'
        }`}>
          {href ? 'Disponible' : 'Proximamente'}
        </p>
      </div>
    </>
  )

  const cardClass =
    'flex items-center gap-4 rounded-xl border border-zinc-800 bg-[#181818] p-4'

  return href ? (

    <a
      key={module.name}
      href={href}
      className={`${cardClass} hover:border-[#D4AF37]`}
    >
      {content}
    </a>

  ) : (

    <div key={module.name} className={cardClass}>
      {content}
    </div>

  )
})}


            </section>

          </>

        )}

        <footer className="text-center text-xs text-[#D4AF37]">
          FIVIP PRO V6 - AGENTES
        </footer>

      </div>

    </main>
  )
}
