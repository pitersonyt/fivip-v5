import CompanyOverview from '@/components/company-overview'
import RemittanceAnalytics from '@/components/remittance-analytics'
import NotificationBell from '@/components/notification-bell'
import { redirect } from 'next/navigation'
import {
  Building2,
  ArrowLeftRight,
  Package,
  Tv,
  Trophy,
  Coins,
  Landmark,
  Wallet,
  Receipt,
  Users,
  Contact,
  TrendingUp,
  CreditCard,
  ShieldCheck,
  Clock,
} from 'lucide-react'

import { BrandLogo } from '@/components/brand-logo'
import { createClient } from '@/lib/supabase/server'
import { SecureSignOut } from '@/components/secure-sign-out'

type CompanyAccess = {
  company_id: string
  commercial_name: string
  company_type: string
  company_role: string
  company_status: string
  subscription_expires_at: string | null
  can_operate: boolean
}

const modules = [
  { name: 'Remesas', icon: ArrowLeftRight },
  { name: 'Encomiendas', icon: Package },
  { name: 'Entretenimiento', icon: Tv },
  { name: 'GANA GLOBAL', icon: Trophy },
  { name: 'Tasas de cambio', icon: Coins },
  { name: 'Cuentas bancarias', icon: Landmark },
  { name: 'Deudas', icon: Wallet },
  { name: 'Gastos', icon: Receipt },
  { name: 'Clientes', icon: Users },
  { name: 'Agentes', icon: Contact },
  { name: 'Comisiones de agentes', icon: Coins },
  { name: 'Rentabilidad', icon: TrendingUp },
  { name: 'Mi suscripcion', icon: CreditCard },
]

export default async function EmpresaPage({searchParams}:{searchParams:Promise<{tab?:string;periodo?:string;desde?:string;hasta?:string}>}) {
  const supabase = await createClient()

  if (!supabase) {
    throw new Error('Supabase no configurado.')
  }

  const { data: { user }, error: userError } =
    await supabase.auth.getUser()

  if (!user || userError) {
    redirect('/login')
  }

  const { data, error } = await supabase.rpc(
    'fivip_my_company_access'
  )

  if (error) {
    throw new Error(
      'No se pudieron verificar los permisos empresariales.'
    )
  }

  const companies = (data ?? []) as CompanyAccess[]


  const { data: isAdmin, error: adminError } =
    await supabase.rpc('fivip_is_super_admin')

  const canReturnToAdmin =
    !adminError && isAdmin === true

  const principal=await supabase.rpc('fivip_can_manage_company',{p_company_id:'4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'})
  if(!principal.error&&principal.data===true)return <CompanyOverview query={await searchParams} isSuperAdmin={canReturnToAdmin} name={companies.find(c=>c.company_id==='4b3e0add-49d9-4657-9952-2ba6c3ee3c7a')?.commercial_name??'FIVIP PRO'}/>
  if(companies.length===0)redirect('/cliente')
  return (
    <main className="fivip-responsive min-h-dvh bg-[#101010] text-white">

      <header className="border-b border-[#D4AF37]/20 bg-[#181818]">

        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-3 py-3 sm:gap-4 sm:px-4 sm:py-5">

          <BrandLogo />
          <NotificationBell />
          {canReturnToAdmin && (
            <a
              href="/dashboard"
              className="rounded-lg bg-[#D4AF37] px-4 py-2 text-sm font-bold text-black hover:bg-[#E5C458]"
            >
              Volver a SUPER ADMIN
            </a>
          )}
          <SecureSignOut>
            <button
              type="submit"
              className="rounded-lg border border-zinc-700 px-4 py-2 text-sm"
            >
              Cerrar sesion
            </button>
          </SecureSignOut>

        </div>

      </header>

      <div className="mx-auto max-w-6xl space-y-4 px-3 py-4 sm:space-y-6 sm:px-4 sm:py-8">

        <section>
          <p className="text-sm font-semibold tracking-wider text-[#D4AF37]">
            PANEL EMPRESARIAL
          </p>

          <h1 className="mt-2 text-3xl font-bold">
            Bienvenido a tu empresa
          </h1>

          <p className="mt-2 break-all text-sm text-zinc-400">
            {user.email}
          </p>
        </section>

        {companies.map((company) => (

          <section
            key={company.company_id}
            className="space-y-6 rounded-2xl border border-[#D4AF37]/30 bg-[#181818] p-3 sm:p-7"
          >

            <div className="flex flex-wrap items-center gap-4">

              <Building2 className="h-12 w-12 text-[#D4AF37]" />

              <div>
                <h2 className="text-2xl font-bold">
                  {company.commercial_name}
                </h2>

                <p className="mt-1 text-sm text-zinc-400">
                  {company.company_role === 'owner'
                    ? 'Propietario'
                    : company.company_role === 'admin'
                      ? 'Administrador'
                      : 'Operador'}
                </p>
              </div>

            </div>

            <div className="rounded-xl border border-zinc-700 bg-[#202020] p-4">

              <p className={`flex items-center gap-2 font-semibold ${
                company.can_operate
                  ? 'text-green-400'
                  : 'text-amber-400'
              }`}>

                <ShieldCheck className="h-5 w-5" />

                {company.can_operate
                  ? 'Acceso empresarial vigente'
                  : 'Operaciones restringidas'}

              </p>

              <p className="mt-2 text-sm text-zinc-400">
                {company.company_type === 'principal'
                  ? 'Empresa principal - Sin mensualidad'
                  : 'Plan empresarial - US$30 mensuales'}
              </p>

              {company.subscription_expires_at && (

                <p className="mt-2 text-sm text-zinc-400">
                  Vencimiento: {
                    new Intl.DateTimeFormat('es-PE', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                      timeZone: 'America/Lima',
                    }).format(
                      new Date(company.subscription_expires_at)
                    )
                  }
                </p>

              )}

            </div>

            {!company.can_operate && (

              <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-300">
                Tu empresa no tiene acceso operativo vigente.
                Contacta con la administracion de FIVIP.
              </p>

            )}

            {company.company_id==='4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'&&company.can_operate&&['owner','admin'].includes(company.company_role)&&<RemittanceAnalytics compact/>}
            <div className="fivip-module-grid grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4">

              {modules.map((module) => {

                const Icon = module.icon
                if (module.name === 'Remesas' && company.company_id === '4b3e0add-49d9-4657-9952-2ba6c3ee3c7a' && company.can_operate && ['owner','admin'].includes(company.company_role)) {
                  return <a key={module.name} href="/empresa/remesas" className="rounded-xl border border-[#D4AF37]/50 bg-[#202020] p-4 text-center"><Icon className="mx-auto mb-3 h-8 w-8 text-[#D4AF37]"/><p className="text-sm font-semibold">Remesas</p><p className="mt-3 text-xs text-green-400">Panel operativo</p></a>
                }
                if (module.name === 'Comisiones de agentes' && company.company_id === '4b3e0add-49d9-4657-9952-2ba6c3ee3c7a' && company.can_operate && ['owner','admin'].includes(company.company_role)) {
                  return <a key={module.name} href="/empresa/comisiones" className="rounded-xl border border-[#D4AF37]/50 bg-[#202020] p-4 text-center"><Coins className="mx-auto mb-3 h-8 w-8 text-[#D4AF37]"/><p className="text-sm font-semibold">Comisiones de agentes</p><p className="mt-3 text-xs text-green-400">Binance Pay</p></a>
                }
                if (module.name === 'Agentes' && company.company_id === '4b3e0add-49d9-4657-9952-2ba6c3ee3c7a' && company.can_operate && ['owner','admin'].includes(company.company_role)) {
                  return <a key={module.name} href="/empresa/billeteras" className="rounded-xl border border-[#D4AF37]/50 bg-[#202020] p-4 text-center"><Wallet className="mx-auto mb-3 h-8 w-8 text-[#D4AF37]"/><p className="text-sm font-semibold">Recepciones de agentes</p><p className="mt-3 text-xs text-green-400">Disponible</p></a>
                }

if (module.name === 'Deudas' && company.company_id === '4b3e0add-49d9-4657-9952-2ba6c3ee3c7a' && company.can_operate && ['owner','admin'].includes(company.company_role)) {
  return <a key={module.name} href="/empresa/deudas" className="rounded-xl border border-[#D4AF37]/50 bg-[#202020] p-4 text-center transition-all hover:bg-[#292929]"><Icon className="mx-auto mb-3 h-8 w-8 text-[#D4AF37]"/><p className="text-sm font-semibold">Deudas generales</p><p className="mt-3 text-xs text-green-400">Disponible</p></a>
}
if (module.name === 'Gastos' && company.company_id === '4b3e0add-49d9-4657-9952-2ba6c3ee3c7a' && company.can_operate && ['owner','admin'].includes(company.company_role)) {
  return <a key={module.name} href="/empresa/gastos" className="rounded-xl border border-[#D4AF37]/50 bg-[#202020] p-4 text-center transition-all hover:bg-[#292929]"><Icon className="mx-auto mb-3 h-8 w-8 text-[#D4AF37]"/><p className="text-sm font-semibold">Gastos operativos</p><p className="mt-3 text-xs text-green-400">Disponible</p></a>
}
if (module.name === 'Rentabilidad' && company.company_id === '4b3e0add-49d9-4657-9952-2ba6c3ee3c7a' && company.can_operate && ['owner','admin'].includes(company.company_role)) {
  return <a key={module.name} href="/empresa/finanzas" className="rounded-xl border border-[#D4AF37]/50 bg-[#202020] p-4 text-center transition-all hover:bg-[#292929]"><Icon className="mx-auto mb-3 h-8 w-8 text-[#D4AF37]"/><p className="text-sm font-semibold">Finanzas y rentabilidad</p><p className="mt-3 text-xs text-green-400">Disponible</p></a>
}
if (module.name === 'Tasas de cambio') {
  return (
    <a
      key={module.name}
      href={`/empresa/tasas/${company.company_id}`}
      className="rounded-xl border border-[#D4AF37]/50 bg-[#202020] p-4 text-center transition-all hover:border-[#D4AF37] hover:bg-[#292929] active:scale-95"
    >
      <Icon className="mx-auto mb-3 h-8 w-8 text-[#D4AF37]" />

      <p className="text-sm font-semibold">
        {module.name}
      </p>

      <p className="mt-3 text-xs font-semibold text-green-400">
        {company.can_operate
          ? 'Disponible'
          : 'Solo lectura'}
      </p>
    </a>
  )
}
                return (

                  <div
                    key={module.name}
                    className="rounded-xl border border-zinc-800 bg-[#202020] p-4 text-center"
                  >

                    <Icon className="mx-auto mb-3 h-8 w-8 text-[#D4AF37]" />

                    <p className="text-sm font-semibold">
                      {module.name}
                    </p>

                    <p className="mt-3 flex items-center justify-center gap-1 text-xs text-zinc-400">
                      <Clock className="h-3 w-3" />
                      En desarrollo
                    </p>

                  </div>

                )

              })}

            </div>

          </section>

        ))}

        <footer className="py-4 text-center text-xs text-[#D4AF37]">
          FIVIP PRO V6 - SISTEMA EMPRESARIAL
        </footer>

      </div>

    </main>
  )
}
