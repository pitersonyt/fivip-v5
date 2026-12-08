
import { redirect } from 'next/navigation'
import Link from 'next/link'

import {
  Wallet,
  ShieldCheck,
  CheckCircle2,
  CreditCard,
  CircleOff,
} from 'lucide-react'

import { createClient } from '@/lib/supabase/server'

import {
  PaymentMethodToggle,
  type PaymentMethodItem,
} from '@/components/pagos/payment-method-toggle'

export default async function MetodosPagoPage() {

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

  const {
    data: isAdmin,
    error: roleError,
  } = await supabase.rpc('fivip_is_super_admin')

  if (roleError || typeof isAdmin !== 'boolean') {
    throw new Error(
      'No se pudieron verificar los permisos.'
    )
  }

  if (isAdmin !== true) {
    redirect('/cliente')
  }

  const { data, error } = await supabase
    .from('payment_methods')
    .select(
      'id, country_code, currency, method_name, active'
    )
    .order('country_code')
    .order('method_name')

  if (error || !data) {
    throw new Error(
      'No se pudieron consultar los metodos de pago.'
    )
  }

  const methods: PaymentMethodItem[] = data

  const activeCount = methods.filter(
    (method) => method.active
  ).length

  const inactiveCount = methods.length - activeCount

  return (
    <div className="flex flex-col gap-6">

      <header className="flex items-start justify-between gap-4">

        <div>
          <p className="text-sm text-muted-foreground">
            FIVIP PRO V6 / SUPER ADMIN
          </p>

          <h1 className="mt-1 text-3xl font-bold">
            Metodos de pago
          </h1>

          <p className="mt-2 text-sm text-muted-foreground">
            Administra los medios de pago disponibles
            para las operaciones de FIVIP.
          </p>
        </div>

        <ShieldCheck className="h-9 w-9 shrink-0 text-[#D4AF37]" />

      </header>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">

        <div className="rounded-xl border bg-card p-5">

          <Wallet className="mb-3 h-7 w-7 text-[#D4AF37]" />

          <p className="text-sm text-muted-foreground">
            Metodos registrados
          </p>

          <p className="mt-2 text-3xl font-bold">
            {methods.length}
          </p>

        </div>

        <div className="rounded-xl border bg-card p-5">

          <CheckCircle2 className="mb-3 h-7 w-7 text-green-600" />

          <p className="text-sm text-muted-foreground">
            Habilitados
          </p>

          <p className="mt-2 text-3xl font-bold">
            {activeCount}
          </p>

        </div>

        <div className="rounded-xl border bg-card p-5">

          <CircleOff className="mb-3 h-7 w-7 text-muted-foreground" />

          <p className="text-sm text-muted-foreground">
            Deshabilitados
          </p>

          <p className="mt-2 text-3xl font-bold">
            {inactiveCount}
          </p>

        </div>

      </section>

      <div className="rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/10 p-4">

        <div className="flex items-start gap-3">

          <CreditCard className="mt-1 h-5 w-5 shrink-0 text-[#D4AF37]" />

          <div>
            <h2 className="font-semibold">
              Configuracion de pagos manuales
            </h2>

            <p className="mt-2 text-sm text-muted-foreground">
              Los metodos habilitados estaran disponibles
              en el formulario administrativo de Premium.
              Verifica siempre la recepcion del dinero
              antes de aprobar una membresia.
            </p>

            <p className="mt-2 text-sm text-muted-foreground">
              Habilitar un metodo no activa el
              procesamiento automatico de pagos.
            </p>
          </div>

        </div>

      </div>

      <section className="flex flex-col gap-4">

        <div className="flex flex-wrap items-center justify-between gap-3">

          <h2 className="text-xl font-semibold">
            Metodos disponibles
          </h2>

          <Link
            href="/clientes"
            className="rounded-lg border px-4 py-2 text-sm font-medium"
          >
            Gestionar clientes
          </Link>

        </div>

        {methods.length === 0 && (
          <div className="rounded-xl border p-5 text-sm">
            No hay metodos de pago registrados.
          </div>
        )}

        <div className="grid gap-4 xl:grid-cols-2">

          {methods.map((method) => (
            <PaymentMethodToggle
              key={method.id}
              method={method}
            />
          ))}

        </div>

      </section>

    </div>
  )
}
