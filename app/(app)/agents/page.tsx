
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { SubmitButton } from '@/components/ui/submit-button'
import { Users, UserPlus, ShieldCheck } from 'lucide-react'

export const metadata: Metadata = {
  title: 'Agentes',
}

async function requireAdmin() {

  const supabase = await createClient()

  if (!supabase) {
    throw new Error('Servicio no disponible')
  }

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const { data, error } =
    await supabase.rpc('fivip_is_super_admin')

  if (error || data !== true) {
    redirect('/login')
  }

  return supabase
}

async function authorizeAgent(form: FormData) {
  'use server'

  const supabase = await requireAdmin()

  const email = String(
    form.get('email') ?? ''
  ).trim().toLowerCase()

  const name = String(
    form.get('display_name') ?? ''
  ).trim()

  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    name.length < 3 ||
    name.length > 120
  ) {
    redirect('/agents?resultado=invalido')
  }

  const { data, error } = await supabase.rpc(
    'fivip_authorize_agent',
    {
      p_email: email,
      p_display_name: name,
    }
  )

  if (error || !data) {

    console.error(
      'Error autorizando agente',
      error?.message
    )

    const message = error?.message ?? ''

    if (message.includes('verificar su correo')) {
      redirect('/agents?resultado=no_registrado')
    }

    if (message.includes('ya esta registrado')) {
      redirect('/agents?resultado=duplicado')
    }

    if (message.includes('cuenta empresarial')) {
      redirect('/agents?resultado=empresarial')
    }

    redirect('/agents?resultado=error')
  }

  redirect('/agents?resultado=creado')
}

async function changeStatus(
  agentId: string,
  form: FormData
) {
  'use server'

  const supabase = await requireAdmin()

  const status = String(
    form.get('status') ?? ''
  )

  if (!['active', 'suspended', 'blocked'].includes(status)) {
    redirect('/agents?resultado=invalido')
  }

  const { data, error } = await supabase.rpc(
    'fivip_set_agent_status',
    {
      p_agent_id: agentId,
      p_status: status,
    }
  )

  if (error || !data) {
    redirect('/agents?resultado=error')
  }

  redirect('/agents?resultado=actualizado')
}

export default async function AgentsPage({
  searchParams,
}: {
  searchParams: Promise<{
    resultado?: string
  }>
}) {

  const { resultado } = await searchParams

  const supabase = await requireAdmin()

  const companyId =
    '4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'

  const { data, error } = await supabase
    .from('fivip_agents')
    .select('id, display_name, status, created_at')
    .eq('company_id', companyId)
    .order('created_at', {
      ascending: false,
    })

  const { data: settings, error: settingsError } =
    await supabase
      .from('fivip_fx_settings')
      .select('agent_commission_pct')
      .eq('company_id', companyId)
      .maybeSingle()

  if (error || settingsError) {
    throw new Error('No se pudieron cargar los agentes')
  }

  const agents = data ?? []

  const active = agents.filter(
    a => a.status === 'active'
  ).length

  const suspended = agents.filter(
    a => a.status === 'suspended'
  ).length

  const blocked = agents.filter(
    a => a.status === 'blocked'
  ).length

  const messages: Record<string, string> = {
    creado: 'Agente autorizado correctamente.',
    actualizado: 'Estado del agente actualizado.',
    invalido: 'Revisa los datos ingresados.',
    no_registrado: 'El agente debe registrarse y verificar su correo.',
    duplicado: 'Este usuario ya esta registrado como agente.',
    empresarial: 'Este usuario pertenece a una cuenta empresarial.',
    error: 'No se pudo completar la operacion.',
  }

  const success =
    resultado === 'creado' ||
    resultado === 'actualizado'

  const inputClass =
    'w-full rounded-xl border border-zinc-700 bg-[#101010] px-4 py-3 text-white'

  const buttonClass =
    'rounded-xl bg-[#D4AF37] px-4 py-3 font-bold text-black'

  return (

    <div className="space-y-6 rounded-2xl bg-[#101010] p-4 text-white sm:p-6">

      <header>

        <p className="text-sm font-bold text-[#D4AF37]">
          FIVIP PRO V6
        </p>

        <h1 className="mt-2 flex items-center gap-3 text-2xl font-bold">
          <Users className="text-[#D4AF37]" />
          Administracion de agentes
        </h1>

        <p className="mt-2 text-sm text-zinc-400">
          Gestion de cuentas privadas de agentes de remesas.
        </p>

      </header>

      {resultado && messages[resultado] && (

        <div className={`rounded-xl border p-4 ${
          success
            ? 'border-green-700 text-green-400'
            : 'border-red-700 text-red-400'
        }`}>
          {messages[resultado]}
        </div>

      )}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">

        {[
          { label: 'Total agentes', value: agents.length },
          { label: 'Activos', value: active },
          { label: 'Suspendidos', value: suspended },
          { label: 'Bloqueados', value: blocked },
        ].map(item => (

          <div
            key={item.label}
            className="rounded-xl border border-zinc-800 bg-[#181818] p-4"
          >

            <p className="text-sm text-zinc-400">
              {item.label}
            </p>

            <p className="mt-2 text-3xl font-bold text-[#D4AF37]">
              {item.value}
            </p>

          </div>

        ))}

      </section>

      <section className="space-y-5 rounded-2xl border border-[#D4AF37]/40 bg-[#181818] p-5">

        <h2 className="flex items-center gap-2 text-xl font-bold text-[#D4AF37]">
          <UserPlus className="h-5 w-5" />
          Autorizar nuevo agente
        </h2>

        <p className="text-sm text-zinc-400">
          El agente debe registrarse previamente
          y confirmar su correo electronico.
        </p>

        <form
          action={authorizeAgent}
          className="space-y-4"
        >

          <div className="grid gap-4 sm:grid-cols-2">

            <label className="space-y-2 text-sm">

              <span>Nombre completo</span>

              <input
                name="display_name"
                minLength={3}
                maxLength={120}
                required
                placeholder="Nombre del agente"
                className={inputClass}
              />

            </label>

            <label className="space-y-2 text-sm">

              <span>Correo registrado</span>

              <input
                name="email"
                type="email"
                required
                placeholder="correo@ejemplo.com"
                className={inputClass}
              />

            </label>

          </div>

          <div className="flex items-center justify-between rounded-xl bg-[#242424] p-4">

            <div>

              <p className="text-sm text-zinc-400">
                Comision general
              </p>

              <p className="mt-1 text-2xl font-bold text-green-400">
                {settings?.agent_commission_pct == null
                  ? 'Pendiente'
                  : `${Number(settings.agent_commission_pct)}%`}
              </p>

            </div>

            <ShieldCheck className="text-[#D4AF37]" />

          </div>

          <SubmitButton
            label="AUTORIZAR AGENTE"
            pendingLabel="Autorizando agente..."
            className={`${buttonClass} w-full`}
          />

        </form>

      </section>

      <section className="rounded-2xl border border-zinc-800 bg-[#181818] p-5">

        <h2 className="mb-5 text-xl font-bold text-[#D4AF37]">
          Agentes registrados
        </h2>

        {!agents.length ? (

          <p className="py-8 text-center text-sm text-zinc-400">
            Todavia no hay agentes registrados.
          </p>

        ) : (

          <div className="space-y-3">

            {agents.map(agent => (

              <div
                key={agent.id}
                className="space-y-4 rounded-xl border border-zinc-700 bg-[#202020] p-4"
              >

                <div className="flex flex-wrap items-center justify-between gap-3">

                  <div>

                    <p className="font-bold">
                      {agent.display_name}
                    </p>

                    <p className="mt-1 text-xs text-zinc-400">
                      Registrado: {
                        new Date(agent.created_at)
                          .toLocaleDateString('es-PE', {
                            timeZone: 'America/Lima',
                          })
                      }
                    </p>

                  </div>

                  <span className={`rounded-lg px-3 py-1 text-sm font-bold ${
                    agent.status === 'active'
                      ? 'bg-green-900/40 text-green-400'
                      : agent.status === 'suspended'
                        ? 'bg-amber-900/40 text-amber-400'
                        : 'bg-red-900/40 text-red-400'
                  }`}>

                    {agent.status === 'active'
                      ? 'ACTIVO'
                      : agent.status === 'suspended'
                        ? 'SUSPENDIDO'
                        : 'BLOQUEADO'}

                  </span>

                </div>

                <form
                  action={changeStatus.bind(null, agent.id)}
                  className="flex flex-wrap gap-3"
                >

                  <select
                    name="status"
                    defaultValue={agent.status}
                    aria-label={`Estado de ${agent.display_name}`}
                    className="min-w-36 flex-1 rounded-xl border border-zinc-700 bg-[#101010] px-3 py-2"
                  >

                    <option value="active">
                      Activo
                    </option>

                    <option value="suspended">
                      Suspendido
                    </option>

                    <option value="blocked">
                      Bloqueado
                    </option>

                  </select>

                  <SubmitButton
                    label="Guardar estado"
                    pendingLabel="Guardando..."
                    className={buttonClass}
                  />

                </form>

              </div>

            ))}

          </div>

        )}

      </section>

      <footer className="text-center text-xs text-[#D4AF37]">
        FIVIP PRO V6 - CONTROL DE AGENTES
      </footer>

    </div>

  )
}
