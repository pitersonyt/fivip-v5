import NotificationBell from '@/components/notification-bell'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { SecureSignOut } from '@/components/secure-sign-out'
import { BrandLogo } from '@/components/brand-logo'
import {
  Send,
  Package,
  Wallet,
  ArrowLeftRight,
  History,
  Banknote,
  UserCircle,
  LogOut,
  LockKeyhole,
} from 'lucide-react'

const modules = [
  { name: 'Nueva remesa', icon: Send },
  { name: 'Encomiendas', icon: Package },
  { name: 'Tasas', icon: ArrowLeftRight },
  { name: 'Recepciones de dinero', icon: Wallet },
  { name: 'Historial de remesas', icon: History },
  { name: 'Mis comisiones', icon: Banknote },
  { name: 'Mi perfil', icon: UserCircle },
  { name: 'Mi tienda', icon: Package },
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

  const [periods,receipts] = active ? await Promise.all([supabase.rpc('fivip_my_commission_periods'),supabase.from('fivip_agent_receipt_balances').select('currency_code,balance').eq('agent_id',agent.agent_id).eq('company_id',agent.company_id)]) : [{data:[],error:null},{data:[],error:null}]
  const current=(periods.data??[]).find((p:{closed:boolean})=>!p.closed)
  const amount=(value:unknown)=>Number(value??0).toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:8})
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

            <section className="grid gap-3 sm:grid-cols-2">
 <a href="/agente/comisiones" className="rounded-xl border border-[#D4AF37]/50 bg-[#181818] p-5"><p className="text-sm text-[#D4AF37]">Comisiones · quincena actual</p><p className="mt-2 text-2xl font-bold text-green-400">{periods.error?'No disponible':amount(current?.amounts?.USDT)+' USDT'}</p><p className="text-xs text-zinc-400">Liquidación automática quincenal por Binance Pay</p></a>
 <a href="/agente/billetera" className="rounded-xl border border-zinc-700 bg-[#181818] p-5"><p className="text-sm text-[#D4AF37]">Saldo de recepciones</p>{receipts.error?<p>No disponible</p>:['USD','USDT'].map(currency=><p key={currency} className="mt-2 font-bold text-white">{amount((receipts.data??[]).find((r:{currency_code:string})=>r.currency_code===currency)?.balance)} {currency}</p>)}<p className="text-xs text-zinc-400">Zelle y euros · liquidaciones independientes</p></a>
 </section>

            <section className="grid gap-3 sm:grid-cols-2">

           
{modules.map((module) => {

  const href =
    module.name === 'Mi tienda' ? '/agente/tienda' : module.name === 'Encomiendas' ? '/agente/encomiendas' : module.name === 'Recepciones de dinero'
      ? '/agente/billetera'
      : module.name === 'Nueva remesa'
      ? '/agente/remesas'
      : module.name === 'Historial de remesas'
        ? '/agente/remesas#historial'
        : module.name === 'Tasas'
          ? '/agente/tasas'
          : module.name === 'Mis comisiones'
            ? '/agente/comisiones'
            : module.name === 'Mi perfil' ? '/agente/perfil' : null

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
