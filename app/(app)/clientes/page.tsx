
import { redirect } from 'next/navigation'
import { Users, Crown, ShieldCheck, UserCircle } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'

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

  const {
    data: profiles,
    count,
    error: profilesError,
  } = await supabase
    .from('customer_profiles')
    .select('id, full_name', { count: 'exact' })
    .order('id')
    .limit(50)

  if (profilesError || !profiles) {
    throw new Error('No se pudieron consultar los clientes.')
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
            FIVIP PRO V6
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

      <section className="grid gap-4 sm:grid-cols-2">

        <div className="rounded-xl border bg-card p-5">
          <Users className="mb-3 h-7 w-7 text-[#D4AF37]" />

          <p className="text-sm text-muted-foreground">
            Usuarios registrados
          </p>

          <p className="mt-2 text-3xl font-bold">
            {count ?? 'No disponible'}
          </p>
        </div>

        <div className="rounded-xl border bg-card p-5">
          <Crown className="mb-3 h-7 w-7 text-[#D4AF37]" />

          <p className="text-sm text-muted-foreground">
            Planes disponibles
          </p>

          <p className="mt-2 text-xl font-bold">
            Standard / Premium
          </p>
        </div>

      </section>

      <section className="rounded-xl border bg-card">

        <div className="border-b p-5">
          <h2 className="text-lg font-semibold">
            Clientes registrados
          </h2>

          <p className="text-xs text-muted-foreground">
            Mostrando hasta 50 clientes.
          </p>
        </div>

        {profiles.length === 0 && (
          <p className="p-6 text-sm text-muted-foreground">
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

          return (
            <div
              key={profile.id}
              className="flex flex-col gap-4 border-b p-5 last:border-b-0 sm:flex-row sm:items-center sm:justify-between"
            >

              <div className="flex items-start gap-3">

                <UserCircle className="h-10 w-10 shrink-0 text-[#D4AF37]" />

                <div>
                  <p className="font-semibold">
                    {profile.full_name || 'Cliente FIVIP'}
                  </p>

                  <p className="break-all text-xs text-muted-foreground">
                    ID: {profile.id}
                  </p>

                  <p className="mt-2 text-xs text-muted-foreground">
                    Vencimiento registrado: {
                      membership?.expires_at
                        ? new Date(
                            membership.expires_at
                          ).toLocaleDateString('es-PE', {
                            timeZone: 'America/Lima',
                          })
                        : 'Sin vencimiento'
                    }
                  </p>
                </div>

              </div>

              <div>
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

            </div>
          )
        })}

      </section>

      <div className="rounded-xl border border-dashed p-5">
        <h3 className="font-semibold">
          Operaciones administrativas
        </h3>

        <p className="mt-2 text-sm text-muted-foreground">
          Proximamente: activar Premium, renovar membresias,
          gestionar FP de prueba y consultar pagos.
        </p>
      </div>

    </div>
  )
}
