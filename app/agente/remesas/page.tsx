
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { BrandLogo } from '@/components/brand-logo'
import AgentRemittanceForm from '@/components/agent-remittance-form'
import { ArrowLeft, History } from 'lucide-react'

async function requireAgent() {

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

  const { data, error } = await supabase.rpc(
    'fivip_my_agent_access'
  )

  if (error) {
    throw new Error('No se pudieron verificar los permisos')
  }

  const agent = data?.[0]

  if (!agent || agent.agent_status !== 'active') {
    redirect('/agente')
  }

  return { supabase, agent }
}

function money(value: number | string) {
  return Number(value).toLocaleString('es-PE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

export default async function AgentRemittancesPage({
  searchParams,
}: {
  searchParams: Promise<{ resultado?: string }>
}) {

  const { resultado } = await searchParams
  const { supabase, agent } = await requireAgent()

  const [ratesResult, historyResult] =
    await Promise.all([

      supabase.rpc('fivip_agent_published_rates'),

      supabase.rpc('fivip_agent_remittances'),

    ])

  if (ratesResult.error || historyResult.error) {
    throw new Error('No se pudieron cargar las remesas')
  }

  const rates = ratesResult.data ?? []
  const remittances = historyResult.data ?? []
  const publication = rates[0]

  const messages: Record<string, string> = {
    creado: 'Remesa registrada correctamente. Pendiente de verificar pago.',
    invalido: 'Revisa los datos ingresados.',
    tasa: 'Las tasas cambiaron. Revisa la nueva cotizacion.',
    error: 'No se pudo registrar la remesa.',
  }

  const statuses: Record<string, string> = {
    pending_payment: 'Pendiente de pago',
    payment_verified: 'Pago verificado',
    processing: 'Procesando',
    completed: 'Completada',
    cancelled: 'Cancelada',
  }

  return (

    <main className="fivip-responsive fivip-installed-screen min-h-dvh bg-[#101010] text-white">

      <div className="mx-auto max-w-4xl space-y-6 px-4 py-6">

        <header className="flex items-center justify-between">

          <BrandLogo />

          <a href="/agente"
            className="flex items-center gap-2 rounded-lg border border-zinc-700 px-3 py-2 text-sm">

            <ArrowLeft className="h-4 w-4" />
            Volver

          </a>

        </header>

        <section className="rounded-2xl border border-[#D4AF37]/40 bg-[#181818] p-5">

          <h1 className="text-2xl font-bold text-[#D4AF37]">
            Nueva remesa
          </h1>

          <p className="mt-2 text-sm text-zinc-400">
            {agent.display_name} - STANDARD
          </p>

          <p className="mt-2 text-xs text-amber-400">
            Modulo en pruebas. No realizar pagos reales.
          </p>

        </section>

        {resultado && messages[resultado] && (

          <div role="status"
            className={`rounded-xl border p-4 ${
              resultado === 'creado'
                ? 'border-green-700 text-green-400'
                : 'border-red-700 text-red-400'
            }`}>

            {messages[resultado]}

          </div>

        )}

        <section className="rounded-2xl border border-zinc-800 bg-[#181818] p-5">

          {publication && agent.commission_pct != null ? (

            <AgentRemittanceForm
              rates={rates}
              commissionPct={Number(agent.commission_pct)}
            />

          ) : (

            <p className="text-zinc-400">
              No hay una cotizacion disponible.
            </p>

          )}

        </section>

        <section id="historial"
          className="space-y-4 rounded-2xl border border-zinc-800 bg-[#181818] p-5">

          <h2 className="flex items-center gap-2 text-xl font-bold text-[#D4AF37]">
            <History className="h-5 w-5" />
            Mis remesas
          </h2>

          {!remittances.length && (

            <p className="py-6 text-center text-zinc-400">
              Todavia no tienes remesas registradas.
            </p>

          )}

          {remittances.map(r => (

            <article id={'remesa-'+r.remittance_id} key={r.remittance_id}
              className="space-y-3 rounded-xl border border-zinc-700 bg-[#202020] p-4">

              <div className="flex flex-wrap items-center justify-between gap-2">

                <p className="font-bold">
                  {r.beneficiary_name}
                </p>

                <span className={
                  r.status === 'completed'
                    ? 'text-sm text-green-400'
                    : 'text-sm text-zinc-300'
                }>
                  {statuses[r.status] ?? r.status}
                </span>

              </div>

              <p className="text-xs text-zinc-400">
                Registrada por: {r.registered_by}
                {' | '}
                {new Date(r.created_at).toLocaleString(
                  'es-PE',
                  { timeZone: 'America/Lima' }
                )}
              </p>

              <div className="grid grid-cols-2 gap-3 text-sm">

                <div>
                  <p className="text-zinc-400">Monto enviado</p>
                  <p className="font-bold">
                    {money(r.gross_amount)} {r.currency_code}
                  </p>
                </div>

                <div>
                  <p className="text-zinc-400">Bolivares</p>
                  <p className="font-bold">
                    Bs. {money(r.amount_ves)}
                  </p>
                </div>

                <div>
                  <p className="text-zinc-400">Comision calculada</p>
                  <p className="font-bold text-green-400">
                    {money(r.commission_amount)} {r.currency_code}
                  </p>
                </div>

                <div>
                  <p className="text-zinc-400">Deposito requerido</p>
                  <p className="font-bold text-[#D4AF37]">
                    {money(r.expected_deposit)} {r.currency_code}
                  </p>
                </div>

              </div>

              <p className="text-xs text-zinc-400">
                {r.payment_mode === 'full'
                  ? 'Comisión para acumular al completar'
                  : 'Comision descontada del deposito'}
              </p>

            </article>

          ))}

          <p className="text-xs text-zinc-500">
            Ultimas 100 operaciones.
          </p>

        </section>

      </div>

    </main>

  )
}
