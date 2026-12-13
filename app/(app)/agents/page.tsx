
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
    q?: string
  }>
}) {
  const { resultado, q } = await searchParams
  const supabase = await requireAdmin()

  const companyId =
    '4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'

  const { data, error } = await supabase
    .from('fivip_agents')
    .select('id, display_name, status, created_at')
    .eq('company_id', companyId)
    .order('created_at', { ascending: false })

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
  const query = typeof q === 'string' ? q.trim() : ''

  const filtered = agents.filter(agent =>
    agent.display_name.toLowerCase()
      .includes(query.toLowerCase())
  )

  const stats = [
    {
      label: 'Total agentes',
      value: agents.length,
      color: 'text-[#D4AF37]',
    },
    {
      label: 'Activos',
      value: agents.filter(a => a.status === 'active').length,
      color: 'text-green-400',
    },
    {
      label: 'Suspendidos',
      value: agents.filter(a => a.status === 'suspended').length,
      color: 'text-amber-400',
    },
    {
      label: 'Bloqueados',
      value: agents.filter(a => a.status === 'blocked').length,
      color: 'text-red-400',
    },
  ]

  const messages: Record<string, string> = {
    creado: 'Agente autorizado correctamente.',
    actualizado: 'Estado actualizado.',
    invalido: 'Revisa los datos ingresados.',
    no_registrado: 'El agente debe registrarse y verificar su correo.',
    duplicado: 'Este usuario ya es agente.',
    empresarial: 'Este usuario pertenece a una cuenta empresarial.',
    error: 'No se pudo completar la operacion.',
  }

  const success =
    resultado === 'creado' ||
    resultado === 'actualizado'

  const field =
    'w-full rounded-lg border border-zinc-700 bg-[#101010] px-3 py-2.5 text-white'

  const button =
    'rounded-lg bg-[#D4AF37] px-4 py-2.5 font-bold text-black'

  return (
    <div className="space-y-6">

      <header>
        <h1 className="text-2xl font-bold">
          Administracion de agentes
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          Gestiona tu red de agentes comerciales.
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
        {stats.map(item => (
          <div key={item.label}
            className="rounded-xl border border-zinc-800 bg-[#181818] p-4">
            <Users className={`mb-3 h-5 w-5 ${item.color}`} />
            <p className="text-sm text-zinc-400">
              {item.label}
            </p>
            <p className={`mt-1 text-3xl font-bold ${item.color}`}>
              {item.value}
            </p>
          </div>
        ))}
      </section>

      <section className="space-y-4 rounded-xl border border-zinc-800 bg-[#181818] p-4 sm:p-5">

        <details open={resultado && !success ? true : undefined}>
          <summary className="cursor-pointer list-none">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold">
                  Directorio de agentes
                </h2>
                <p className="mt-1 text-sm text-zinc-400">
                  Comision general:
                  <span className="ml-1 font-bold text-green-400">
                    {settings?.agent_commission_pct == null
                      ? 'Pendiente'
                      : `${Number(settings.agent_commission_pct)}%`}
                  </span>
                </p>
              </div>
              <span className={`${button} inline-flex items-center gap-2`}>
                <UserPlus className="h-4 w-4" />
                Nuevo agente
              </span>
            </div>
          </summary>

          <form action={authorizeAgent}
            className="mt-4 space-y-4 rounded-xl border border-[#D4AF37]/30 bg-[#202020] p-4">

            <h3 className="font-bold text-[#D4AF37]">
              Autorizar nuevo agente
            </h3>

            <p className="text-sm text-zinc-400">
              Debe registrarse y verificar su correo previamente.
            </p>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-2 text-sm">
                <span>Nombre completo</span>
                <input name="display_name"
                  minLength={3}
                  maxLength={120}
                  required
                  className={field}
                  placeholder="Nombre del agente" />
              </label>

              <label className="space-y-2 text-sm">
                <span>Correo registrado</span>
                <input name="email"
                  type="email"
                  required
                  className={field}
                  placeholder="correo@ejemplo.com" />
              </label>
            </div>

            <SubmitButton
              label="AUTORIZAR AGENTE"
              pendingLabel="Autorizando..."
              className={button}
            />
          </form>
        </details>

        <form method="get"
          className="flex flex-wrap gap-2 border-t border-zinc-800 pt-4">

          <input
            name="q"
            defaultValue={query}
            aria-label="Buscar agente"
            placeholder="Buscar por nombre..."
            className={`${field} min-w-40 flex-1`}
          />

          <button type="submit" className={button}>
            Buscar
          </button>

          {query && (
            <a href="/agents"
              className="rounded-lg border border-zinc-700 px-4 py-2">
              Limpiar
            </a>
          )}

        </form>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-sm">
            <thead className="bg-[#242424] text-zinc-400">
              <tr>
                <th className="p-3 text-left">Agente</th>
                <th className="p-3 text-left">Registro</th>
                <th className="p-3 text-left">Estado</th>
                <th className="p-3 text-left">Acciones</th>
              </tr>
            </thead>

            <tbody>
              {filtered.map(agent => (
                <tr key={agent.id}
                  className="border-b border-zinc-800">

                  <td className="p-3 font-semibold">
                    {agent.display_name}
                  </td>

                  <td className="p-3 text-zinc-400">
                    {new Date(agent.created_at)
                      .toLocaleDateString('es-PE', {
                        timeZone: 'America/Lima',
                      })}
                  </td>

                  <td className="p-3">
                    <span className={`font-semibold ${
                      agent.status === 'active'
                        ? 'text-green-400'
                        : agent.status === 'suspended'
                          ? 'text-amber-400'
                          : 'text-red-400'
                    }`}>
                      {agent.status === 'active'
                        ? 'Activo'
                        : agent.status === 'suspended'
                          ? 'Suspendido'
                          : 'Bloqueado'}
                    </span>
                  </td>

                  <td className="p-3">
                    <form
                      action={changeStatus.bind(null, agent.id)}
                      className="flex items-center gap-2">

                      <select
                        name="status"
                        defaultValue={agent.status}
                        aria-label={`Estado de ${agent.display_name}`}
                        className="rounded-lg border border-zinc-700 bg-[#101010] px-2 py-2">

                        <option value="active">Activo</option>
                        <option value="suspended">Suspendido</option>
                        <option value="blocked">Bloqueado</option>
                      </select>

                      <SubmitButton
                        label="Guardar"
                        pendingLabel="Guardando..."
                        className={button}
                      />

                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {!filtered.length && (
          <div className="py-12 text-center">
            <Users className="mx-auto mb-3 h-10 w-10 text-zinc-600" />
            <p className="font-semibold">
              {query
                ? 'No se encontraron agentes'
                : 'Todavia no hay agentes registrados'}
            </p>
            <p className="mt-2 text-sm text-zinc-400">
              {query
                ? 'Prueba con otro nombre.'
                : 'Autoriza tu primer agente para comenzar.'}
            </p>
          </div>
        )}

        <p className="text-xs text-zinc-500">
          Mostrando {filtered.length} de {agents.length} agentes.
        </p>

      </section>
    </div>
  )
}
