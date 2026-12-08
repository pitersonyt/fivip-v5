
import { redirect } from 'next/navigation'
import {
  Users,
  Crown,
  ShieldCheck,
  UserCircle,
} from 'lucide-react'

import { createClient } from '@/lib/supabase/server'
import { PremiumForm } from '@/components/clientes/premium-form'

export default async function ClientesPage() {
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

  const { data: isAdmin, error: roleError } =
    await supabase.rpc('fivip_is_super_admin')

  if (roleError || typeof isAdmin !== 'boolean') {
    throw new Error('No se pudieron verificar los permisos.')
  }

  if (isAdmin !== true) {
    redirect('/cliente')
  }

  const [
    profilesResult,
    methodsResult,
    premiumResult,
  ] = await Promise.all([
    supabase
      .from('customer_profiles')
      .select('id, full_name', { count: 'exact' })
      .order('full_name')
      .order('id')
      .limit(50),

    supabase
      .from('payment_methods')
      .select('id, country_code, currency, method_name')
      .eq('active', true)
      .order('country_code')
      .order('method_name'),

    supabase
      .from('membership_plans')
      .select('monthly_price_usd')
      .eq('code', 'PREMIUM')
      .eq('active', true)
      .single(),
  ])

  if (profilesResult.error || !profilesResult.data) {
    throw new Error('No se pudieron consultar los clientes.')
  }

  if (methodsResult.error) {
    throw new Error('No se pudieron consultar los metodos de pago.')
  }

  if (premiumResult.error || !premiumResult.data) {
    throw new Error('No se pudo consultar el precio Premium.')
  }

  const profiles = profilesResult.data
  const methods = methodsResult.data ?? []

  const monthlyPriceUsd = Number(
    premiumResult.data.monthly_price_usd
  )

  if (
    !Number.isFinite(monthlyPriceUsd) ||
    monthlyPriceUsd <= 0
  ) {
    throw new Error('Precio Premium no valido.')
  }

  const ids = profiles.map((profile) => profile.id)

  const membershipResult = ids.length
    ? await supabase
        .from('customer_memberships')
        .select('user_id, plan_code, status, expires_at')
        .in('user_id', ids)
    : { data: [], error: null }

  if (membershipResult.error) {
    throw new Error('No se pudieron consultar las membresias.')
  }

  const memberships = new Map(
    (membershipResult.data ?? []).map((membership) => [
      membership.user_id,
      membership,
    ] as const)
  )

  return (
    <div className="flex flex-col gap-6">

      <header className="flex items-center justify-between">
        <div>
          <p className="text-sm text-muted-foreground">
            FIVIP PRO V6 / SUPER ADMIN
          </p>

          <h1 className="text-3xl font-bold">
            Gestion de clientes
          </h1>

          <p className="mt-2 text-sm text-muted-foreground">
            Administra usuarios y membresias.
          </p>
        </div>

        <ShieldCheck className="h-9 w-9 text-[#D4AF37]" />
      </header>

      <section className="grid gap-4 sm:grid-cols-3">

        <div className="rounded-xl border bg-card p-5">
          <Users className="mb-3 h-7 w-7 text-[#D4AF37]" />

          <p className="text-sm text-muted-foreground">
            Usuarios registrados
          </p>

          <p className="mt-2 text-3xl font-bold">
            {profilesResult.count ?? 'No disponible'}
          </p>
        </div>

        <div className="rounded-xl border bg-card p-5">
          <Crown className="mb-3 h-7 w-7 text-[#D4AF37]" />

          <p className="text-sm text-muted-foreground">
            Mensualidad Premium
          </p>

          <p className="mt-2 text-3xl font-bold">
            US$ {monthlyPriceUsd.toFixed(2)}
          </p>
        </div>

        <div className="rounded-xl border bg-card p-5">
          <p className="text-sm text-muted-foreground">
            Metodos de pago activos
          </p>

          <p className="mt-2 text-3xl font-bold">
            {methods.length}
          </p>
        </div>

      </section>

      {methods.length === 0 && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm">
          No hay metodos de pago habilitados.
          Por ahora solo estan disponibles las
          activaciones de cortesia.
        </div>
      )}

      <section className="flex flex-col gap-4">

        <div>
          <h2 className="text-xl font-semibold">
            Clientes registrados
          </h2>

          <p className="text-xs text-muted-foreground">
            Mostrando hasta 50 clientes.
          </p>
        </div>

        {profiles.length === 0 && (
          <p className="rounded-xl border p-5 text-sm">
            No hay clientes registrados.
          </p>
        )}

        {profiles.map((profile) => {
          const membership = memberships.get(profile.id)

          const premium =
            membership?.plan_code === 'PREMIUM' &&
            membership?.status === 'ACTIVE' &&
            Boolean(
              membership?.expires_at &&
              Date.parse(membership.expires_at) > Date.now()
            )

          const plan = membership
            ? premium ? 'PREMIUM' : 'STANDARD'
            : 'Sin membresia'

          const customerName =
            profile.full_name || 'Cliente FIVIP'

          return (
            <article
              key={profile.id}
              className="rounded-2xl border bg-card p-5"
            >

              <div className="flex flex-wrap items-start justify-between gap-4">

                <div className="flex items-start gap-3">
                  <UserCircle className="h-10 w-10 shrink-0 text-[#D4AF37]" />

                  <div>
                    <p className="font-semibold">
                      {customerName}
                    </p>

                    <p className="break-all text-xs text-muted-foreground">
                      ID: {profile.id}
                    </p>

                    <p className="mt-2 text-sm text-muted-foreground">
                      Vencimiento registrado:{' '}
                      {membership?.expires_at
                        ? new Date(
                            membership.expires_at
                          ).toLocaleDateString('es-PE', {
                            timeZone: 'America/Lima',
                          })
                        : 'Sin vencimiento'}
                    </p>
                  </div>
                </div>

                <span
                  className={
                    premium
                      ? 'rounded-full bg-[#D4AF37]/20 px-3 py-2 text-xs font-bold text-[#D4AF37]'
                      : 'rounded-full bg-muted px-3 py-2 text-xs font-semibold'
                  }
                >
                  {plan}
                </span>

              </div>

              <details className="mt-5">

                <summary className="cursor-pointer rounded-xl border border-[#D4AF37]/40 px-4 py-3 text-sm font-semibold text-[#D4AF37]">
                  Gestionar membresia Premium
                </summary>

                <div className="mt-4">
                  <PremiumForm
                    userId={profile.id}
                    customerName={customerName}
                    monthlyPriceUsd={monthlyPriceUsd}
                    methods={methods}
                  />
                </div>

              </details>

            </article>
          )
        })}

      </section>

    </div>
  )
}
