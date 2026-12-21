import { redirect } from 'next/navigation'
import {
  Users,
  Crown,
  UserCircle,
  Search,
  MapPin,
  Phone,
  Wallet,
} from 'lucide-react'

import { createClient } from '@/lib/supabase/server'
import { PremiumForm } from '@/components/clientes/premium-form'
import { FivipPointsForm } from '@/components/clientes/fivip-points-form'
import {
  FivipPointsHistory,
  type FivipPointMovement,
} from '@/components/clientes/fivip-points-history'

export default async function ClientesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>
}) {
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

  const params = await searchParams
  const rawQuery = Array.isArray(params.q) ? params.q[0] : params.q
  // Limitar caracteres para construir filtros PostgREST seguros.
  const query = (rawQuery ?? '')
    .slice(0, 100)
    .replace(/[^\p{L}\p{M}\p{N}\s+.'-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  let profilesQuery = supabase
    .from('customer_profiles')
    .select('id, full_name, country, whatsapp', { count: 'exact' })

  if (query) {
    const pattern = `"%${query}%"`
    const filters = [
      `full_name.ilike.${pattern}`,
      `country.ilike.${pattern}`,
      `whatsapp.ilike.${pattern}`,
    ]
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(query)) {
      filters.push(`id.eq.${query}`)
    }
    profilesQuery = profilesQuery.or(filters.join(','))
  }

  const [
    profilesResult,
    totalProfilesResult,
    methodsResult,
    premiumResult,
  ] = await Promise.all([
    profilesQuery.order('full_name').order('id').limit(50),

    supabase
      .from('customer_profiles')
      .select('id', { count: 'exact', head: true }),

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

  const fpResult = ids.length
    ? await supabase
        .from('fp_test_movements')
        .select(
          'user_id, movement_type, points, reference, description, created_at',
          { count: 'exact' }
        )
        .in('user_id', ids)
        .order('created_at', { ascending: false })
        .order('reference')
        .limit(1000)
    : { data: [], error: null, count: 0 }

  const fpReady =
    !fpResult.error &&
    fpResult.data !== null &&
    fpResult.count === fpResult.data.length &&
    fpResult.data.every((movement) =>
      (movement.movement_type === 'TEST_CREDIT' ||
        movement.movement_type === 'TEST_DEBIT') &&
      Number.isSafeInteger(Number(movement.points)) &&
      Number(movement.points) > 0
    )

  const fpByUser = new Map<string, FivipPointMovement[]>()

  if (fpReady) {
    for (const movement of fpResult.data ?? []) {
      const movements = fpByUser.get(movement.user_id) ?? []
      movements.push({
        movement_type: movement.movement_type,
        points: Number(movement.points),
        reference: movement.reference,
        description: movement.description,
        created_at: movement.created_at,
      })
      fpByUser.set(movement.user_id, movements)
    }
  }

  const memberships = new Map(
    (membershipResult.data ?? []).map((membership) => [
      membership.user_id,
      membership,
    ] as const)
  )

  return (
    <div className="flex flex-col gap-6">

      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">
            FIVIP PRO V6 / SUPER ADMIN
          </p>

          <h1 className="text-3xl font-bold">
            Gestión de clientes
          </h1>

          <p className="mt-2 text-sm text-muted-foreground">
            Administra usuarios y membresías.
          </p>
        </div>

        <div className="flex flex-wrap gap-2"><a href="/clientes/puntos" className="inline-flex items-center gap-2 rounded-lg border border-[#D4AF37]/50 px-3 py-2 text-sm font-semibold text-[#D4AF37]"><Wallet size={18}/> Solicitudes FP</a><a href="/clientes/membresias" className="inline-flex items-center gap-2 rounded-lg border border-[#D4AF37]/50 px-3 py-2 text-sm font-semibold text-[#D4AF37]"><Crown size={18}/> Vencimientos Premium</a></div>
      </header>

      <section className="grid gap-4 sm:grid-cols-3">

        <div className="rounded-xl border bg-card p-5">
          <Users className="mb-3 h-7 w-7 text-[#D4AF37]" />

          <p className="text-sm text-muted-foreground">
            Usuarios registrados
          </p>

          <p className="mt-2 text-3xl font-bold">
            {totalProfilesResult.error ? 'No disponible' : (totalProfilesResult.count ?? 'No disponible')}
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
            Métodos de pago activos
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
            Mostrando {profiles.length} de {profilesResult.count ?? 'un total no disponible'} {query ? 'coincidencias' : 'clientes'}.
            {profilesResult.count != null && profilesResult.count > 50 && ' Refina la búsqueda para ver otros resultados.'}
          </p>
        </div>

        <form action="/clientes" method="get" className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-4">
          <label htmlFor="customer-search" className="sr-only">Buscar clientes</label>
          <div className="relative min-w-0 flex-1 basis-56">
            <Search aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              id="customer-search"
              name="q"
              type="search"
              defaultValue={query}
              maxLength={100}
              placeholder="Nombre, país, WhatsApp o ID completo"
              className="w-full rounded-lg border bg-background py-2.5 pl-9 pr-3 text-sm"
            />
          </div>
          <button type="submit" className="rounded-lg bg-[#D4AF37] px-4 py-2.5 text-sm font-semibold text-black">
            Buscar
          </button>
          {query && (
            <a href="/clientes" className="rounded-lg border px-4 py-2.5 text-sm">Limpiar</a>
          )}
        </form>

        {profiles.length === 0 && (
          <p className="rounded-xl border p-5 text-sm">
            {query ? 'No se encontraron clientes con esos datos.' : 'No hay clientes registrados.'}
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
            : 'Sin membresía'

          const customerName =
            profile.full_name || 'Cliente FIVIP'

          const movements = fpByUser.get(profile.id) ?? []
          const balance = movements.reduce(
            (total, movement) => total +
              (movement.movement_type === 'TEST_CREDIT'
                ? movement.points
                : -movement.points),
            0
          )

          const validBalance = fpReady && Number.isSafeInteger(balance) && balance >= 0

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

              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <div className="min-w-0 rounded-xl border bg-muted/30 p-3">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <MapPin className="h-4 w-4 shrink-0 text-[#D4AF37]" />
                    País de residencia
                  </div>
                  <p className="mt-2 break-words text-sm font-semibold">{profile.country?.trim() || 'No registrado'}</p>
                </div>
                <div className="min-w-0 rounded-xl border bg-muted/30 p-3">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Phone className="h-4 w-4 shrink-0 text-[#D4AF37]" />
                    WhatsApp
                  </div>
                  <p className="mt-2 break-all text-sm font-semibold">{profile.whatsapp?.trim() || 'No registrado'}</p>
                </div>
                <div className="min-w-0 rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/5 p-3">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Wallet className="h-4 w-4 shrink-0 text-[#D4AF37]" />
                    FIVIP POINTS de prueba
                  </div>
                  <p className="mt-2 text-lg font-bold text-[#D4AF37]">{validBalance ? `${balance} FP` : 'No disponible'}</p>
                  <p className="text-xs text-muted-foreground">Sin valor monetario</p>
                </div>
              </div>

              <details className="mt-5">

                <summary className="cursor-pointer rounded-xl border border-[#D4AF37]/40 px-4 py-3 text-sm font-semibold text-[#D4AF37]">
                  Gestionar membresía Premium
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

              <details className="mt-4">
                <summary className="cursor-pointer rounded-xl border border-[#D4AF37]/40 px-4 py-3 text-sm font-semibold text-[#D4AF37]">
                  Gestionar FIVIP POINTS
                </summary>

                {!validBalance ? (
                  <p role="alert" className="mt-4 rounded-lg border p-4 text-sm text-red-600">
                    No se pudo consultar un saldo completo y valido de FP.
                    Los ajustes estan temporalmente deshabilitados.
                  </p>
                ) : (
                  <div className="mt-4 grid gap-4 xl:grid-cols-2">
                    <FivipPointsForm
                      userId={profile.id}
                      customerName={customerName}
                      balance={balance}
                    />
                    <FivipPointsHistory
                      movements={movements}
                      balance={balance}
                    />
                  </div>
                )}
              </details>

            </article>
          )
        })}

      </section>

    </div>
  )
}
