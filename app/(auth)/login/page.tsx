import type { Metadata } from 'next'
import Link from 'next/link'

import {
  ShieldCheck,
  ArrowLeftRight,
  Package,
  Tv,
  Gamepad2,
  Crown,
  Wallet,
  UserCircle,
  UserPlus,
  Download,
} from 'lucide-react'

import { BrandLogo } from '@/components/brand-logo'
import {safeFazzilLink} from '@/lib/fazzil-links'
import {safeShipmentPaymentLink} from '@/lib/shipment-payment-links'
import { LoginForm } from '@/components/auth/login-form'
import { isSupabaseConfigured } from '@/lib/supabase/config'

export const metadata: Metadata = {
  title: 'Iniciar sesión',
}

const services = [
  { name: 'Remesas', icon: ArrowLeftRight },
  { name: 'Encomiendas', icon: Package },
  { name: 'FAZZIL TV', icon: Tv },
  { name: 'Juegos', icon: Gamepad2 },
  { name: 'Membresías', icon: Crown },
  { name: 'FIVIP POINTS', icon: Wallet },
]

export default async function LoginPage({searchParams}:{searchParams:Promise<{next?:string}>}) {
  const params=await searchParams
  const next=(typeof params.next==='string'&&/^\/tienda\/[a-z0-9][a-z0-9-]{2,39}$/.test(params.next)?params.next:null)??safeShipmentPaymentLink(params.next)??safeFazzilLink(params.next)
  return (
    <main className="fivip-responsive fivip-installed-screen min-h-dvh bg-[#101010] text-white">

      <div className="mx-auto grid min-h-dvh max-w-7xl lg:grid-cols-2">

        <aside className="hidden flex-col justify-between border-r border-[#D4AF37]/20 bg-gradient-to-br from-[#181818] to-[#101010] p-12 lg:flex">

          <BrandLogo />

          <div className="space-y-8">

            <div>

              <p className="mb-4 text-sm font-semibold tracking-[0.25em] text-[#D4AF37]">
                FIVIP PRO SUPER APP
              </p>

              <h2 className="text-4xl font-bold leading-tight xl:text-5xl">
                Todo lo que necesitas,
                <span className="block text-[#D4AF37]">
                  en un solo lugar.
                </span>
              </h2>

              <p className="mt-5 text-base leading-relaxed text-zinc-400">
                Conectando personas, servicios y
                oportunidades en una sola plataforma.
              </p>

            </div>

            <div className="grid grid-cols-3 gap-3">

              {services.map((service) => {
                const Icon = service.icon

                return (
                  <div
                    key={service.name}
                    className="rounded-xl border border-zinc-800 bg-[#202020] px-3 py-6 text-center"
                  >

                    <Icon className="mx-auto mb-3 h-7 w-7 text-[#D4AF37]" />

                    <p className="text-xs font-medium text-zinc-200">
                      {service.name}
                    </p>

                  </div>
                )
              })}

            </div>

          </div>

          <div className="space-y-3">

            <p className="flex items-center gap-2 text-xs text-zinc-400">
              <ShieldCheck className="h-4 w-4 text-[#D4AF37]" />
              Acceso protegido
            </p>

            <p className="text-xs font-semibold text-[#D4AF37]">
              CORPORATIVO FIVIP SAC
            </p>

          </div>

        </aside>

        <section className="flex flex-col items-center justify-center px-3 py-5 sm:px-8 sm:py-10">

          <div className="w-full max-w-md">

            <div className="mb-4 flex justify-center sm:mb-7 lg:hidden">
              <BrandLogo />
            </div>

            <div className="rounded-2xl border border-[#D4AF37]/30 bg-[#181818] p-4 shadow-xl sm:p-9">

              <div className="mb-7 text-center">

                <UserCircle className="mx-auto mb-4 h-14 w-14 text-[#D4AF37]" />

                <h1 className="text-2xl font-bold">
                  Bienvenido a FIVIP PRO
                </h1>

                <p className="mt-3 text-sm text-zinc-400">
                  Una sola aplicación para clientes, agentes y administración. Inicia sesión con tu cuenta.
                </p>

              </div>

              <div className="
                [&_label]:text-[#D4AF37]
                [&_input]:h-12
                [&_input]:rounded-xl
                [&_input]:border-zinc-700
                [&_input]:bg-[#202020]
                [&_input]:text-white
                [&_input]:placeholder:text-zinc-500
                [&_input]:focus-visible:border-[#D4AF37]
                [&_input]:focus-visible:ring-[#D4AF37]/20
                [&_button]:h-12
                [&_button]:rounded-xl
                [&_button]:bg-[#D4AF37]
                [&_button]:font-bold
                [&_button]:text-[#101010]
                [&_button:hover]:bg-[#E5C458]
                [&_[role=alert]]:text-red-300
                [&_[role=status]]:text-zinc-200
              ">

                <LoginForm
                  configured={isSupabaseConfigured()} next={next??undefined}
                />

              </div>

              <div className="mt-5 text-center">

                <Link
                  href="/recuperar"
                  className="text-sm font-semibold text-[#D4AF37] hover:underline"
                >
                  ¿Olvidaste tu contraseña?
                </Link>

              </div>

              <div className="mt-6 border-t border-zinc-800 pt-6 text-center">

                <p className="mb-4 text-sm text-zinc-400">
                  ¿Todavía no tienes una cuenta?
                </p>

                <Link
                  href="/registro"
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#D4AF37] px-4 py-3.5 text-sm font-bold text-[#D4AF37] transition-colors hover:bg-[#D4AF37]/10"
                >

                  <UserPlus className="h-5 w-5" />

                  Crear mi cuenta gratis

                </Link>

                <p className="mt-4 text-xs text-[#D4AF37]">
                  Registro gratuito · Membresía STANDARD
                </p>

              </div>

            </div>

            <Link href="/instalar" className="mt-4 flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[#D4AF37]/50 px-3 py-2 text-sm font-bold text-[#D4AF37]"><Download size={19}/> Instalar FIVIP PRO y activar avisos</Link>
            <footer className="mt-7 space-y-2 text-center">

              <p className="flex items-center justify-center gap-2 text-xs text-zinc-400">
                <ShieldCheck className="h-4 w-4 text-[#D4AF37]" />
                Acceso protegido
              </p>

              <p className="pt-3 text-xs font-semibold text-[#D4AF37]">
                CORPORATIVO FIVIP SAC
              </p>

              <p className="text-xs text-zinc-500">
                Conectando personas, servicios y oportunidades.
              </p>

              <p className="pt-2 text-[10px] text-zinc-600">
                FIVIP PRO V6 - SUPER APP
              </p>

            </footer>

          </div>

        </section>

      </div>

    </main>
  )
}
