
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { ArrowLeft, Plus, History } from 'lucide-react'

const COMPANY_ID =
  '4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'

const PATH = '/remittances/historial'

const statuses = [
  {
    value: 'all',
    label: 'Todas',
    color: 'text-white',
  },
  {
    value: 'pending_payment',
    label: 'Pendiente de pago',
    color: 'text-amber-400',
  },
  {
    value: 'payment_verified',
     label: 'Pendiente de envio',
    color: 'text-blue-400',
  },
  {
    value: 'processing',
    label: 'Procesando',
    color: 'text-purple-400',
  },
  {
    value: 'completed',
    label: 'Completada',
    color: 'text-green-400',
  },
  {
    value: 'cancelled',
    label: 'Cancelada',
    color: 'text-red-400',
  },
]

function money(
  value: number | string | null | undefined,
  currency: string
) {

  if (value == null) return 'No disponible'

  const digits = ['CLP', 'COP'].includes(currency)
    ? 0 : 2

  return `${Number(value).toLocaleString('es-PE', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })} ${currency}`
}

async function requireAdmin() {

  const supabase = await createClient()

  if (!supabase) {
    throw new Error('Servicio no disponible')
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (!user || userError) redirect('/login')

  const { data, error } = await supabase.rpc(
    'fivip_is_super_admin'
  )

  if (error || data !== true) {
    redirect('/login')
  }

  return supabase
}

export default async function RemittanceHistory({
  searchParams,
}: {
  searchParams: Promise<{ estado?: string }>
}) {

  const params = await searchParams

  const selected = statuses.some(
    s => s.value === params.estado
  )
    ? params.estado!
    : 'all'

  const supabase = await requireAdmin()

  let query = supabase

    .from('fivip_remittances')

    .select(`
      id,
      agent_id,
      registration_version,
      country_code,
      currency_code,
      destination_country_code,
      destination_currency_code,
      gross_amount,
      expected_deposit,
      destination_amount,
      amount_ves,
      applied_rate,
      quoted_rate,
      rate_type,
      payment_mode,
      agent_commission_amount,
      receive_account_snapshot,
      send_account_snapshot,
      beneficiary_name,
      beneficiary_details,
      destination_method,
      quote_snapshot,
      payment_reference,
      status,
      created_at
    `)

    .eq('company_id', COMPANY_ID)

    .order('created_at', { ascending: false })

    .limit(100)

  if (selected !== 'all') {
    query = query.eq('status', selected)
  }

  const [history, agentsResult, counts] =
    await Promise.all([

      query,

      supabase
        .from('fivip_agents')
        .select('id,display_name')
        .eq('company_id', COMPANY_ID),

      Promise.all(
        statuses.map(async s => {

          let countQuery = supabase
            .from('fivip_remittances')
            .select('id', {
              count: 'exact',
              head: true,
            })
            .eq('company_id', COMPANY_ID)

          if (s.value !== 'all') {
            countQuery = countQuery.eq(
              'status', s.value
            )
          }

          const result = await countQuery

          if (result.error) {
            throw new Error(
              'No se pudieron cargar los totales'
            )
          }

          return {
            ...s,
            count: result.count ?? 0,
          }

        })
      ),

    ])

  if (history.error || agentsResult.error) {
    throw new Error(
      'No se pudo consultar el historial'
    )
  }

  const remittances = history.data ?? []

  const agents = new Map(
    (agentsResult.data ?? []).map(a => [
      a.id,
      a.display_name,
    ])
  )

  return (

    <div className="space-y-6">

      <header className="flex flex-wrap items-center justify-between gap-4">

        <div>

          <p className="text-xs font-bold tracking-widest text-[#D4AF37]">
            FIVIP PRO V6 - OPERACIONES
          </p>

          <h1 className="mt-2 flex items-center gap-3 text-2xl font-bold">

            <History className="h-7 w-7 text-[#D4AF37]" />

            Historial de remesas

          </h1>

          <p className="mt-2 text-sm text-zinc-400">
            Control administrativo de operaciones
            internacionales.
          </p>

        </div>

        <a
          href="/remittances"
          className="flex items-center gap-2 rounded-xl bg-[#D4AF37] px-4 py-3 text-sm font-bold text-black"
        >

          <Plus className="h-5 w-5" />

          NUEVA REMESA

        </a>

      </header>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">

        {counts.map(item => (

          <a
            key={item.value}
            href={`${PATH}?estado=${item.value}`}
            className={`rounded-xl border bg-[#181818] p-4 ${
              selected === item.value
                ? 'border-[#D4AF37]'
                : 'border-zinc-800'
            }`}
          >

            <p className={`text-xs ${item.color}`}>
              {item.label}
            </p>

            <p className={`mt-2 text-3xl font-bold ${item.color}`}>
              {item.count}
            </p>

          </a>

        ))}

      </section>

      <p className="text-xs text-zinc-400">
        Mostrando hasta las 100 operaciones
        mas recientes del estado seleccionado.
      </p>

      {!remittances.length && (

        <div className="rounded-2xl border border-zinc-800 bg-[#181818] p-10 text-center">

          <History className="mx-auto h-12 w-12 text-zinc-600" />

          <h2 className="mt-4 text-lg font-bold">
            No hay remesas registradas
          </h2>

          <p className="mt-2 text-sm text-zinc-400">
            Las operaciones apareceran aqui
            cuando sean registradas.
          </p>

        </div>

      )}

      <div className="grid gap-4 xl:grid-cols-2">

        {remittances.map(r => {

          const q = r.quote_snapshot ?? {}

          const receive =
            r.receive_account_snapshot ?? {}

          const send =
            r.send_account_snapshot ?? {}

          const destinationCurrency =
            r.destination_currency_code ?? 'VES'

          const destinationAmount =
            r.destination_amount ?? r.amount_ves

          const status = statuses.find(
            s => s.value === r.status
          )

          const agentName = r.agent_id

            ? agents.get(r.agent_id)
              ?? 'Agente asignado'

            : 'Venta directa FIVIP'

          return (

            <article
              key={r.id}
              className="space-y-4 rounded-2xl border border-zinc-800 bg-[#181818] p-5"
            >

              <div className="flex flex-wrap items-start justify-between gap-3">

                <div>

                  <h2 className="font-bold text-[#D4AF37]">
                    {r.country_code} - {r.currency_code}
                    {' → '}
                    {r.destination_country_code ?? 'VE'}
                    {' - '}
                    {destinationCurrency}
                  </h2>

                  <p className="mt-1 text-xs text-zinc-400">
                    {agentName}
                  </p>

                  <p className="mt-1 text-xs text-zinc-500">

                    {new Date(r.created_at)
                      .toLocaleString('es-PE', {
                        timeZone: 'America/Lima',
                      })}

                  </p>

                </div>

                <span className={`rounded-lg bg-[#242424] px-3 py-2 text-xs font-bold ${
                  status?.color ?? 'text-zinc-400'
                }`}>

                  {status?.label ?? r.status}

                </span>

              </div>

              <div className="grid grid-cols-2 gap-3">

                <div className="rounded-xl bg-[#242424] p-4">

                  <p className="text-xs text-zinc-400">
                    Cliente envia
                  </p>

                  <p className="mt-2 break-words text-xl font-bold">
                    {money(
                      r.gross_amount,
                      r.currency_code
                    )}
                  </p>

                  <p className="mt-2 text-xs text-zinc-400">
                    {receive.method_name ?? 'Sin cuenta'}
                    {' '}
                    {receive.account_label ?? ''}
                  </p>

                </div>

                <div className="rounded-xl bg-[#242424] p-4">

                  <p className="text-xs text-zinc-400">
                    Beneficiario recibe
                  </p>

                  <p className="mt-2 break-words text-xl font-bold text-green-400">
                    {money(
                      destinationAmount,
                      destinationCurrency
                    )}
                  </p>

                  <p className="mt-2 text-xs text-zinc-400">
                    {send.method_name ?? 'Sin cuenta'}
                    {' '}
                    {send.account_label ?? ''}
                  </p>

                </div>

              </div>

              <div className="rounded-xl border border-[#D4AF37]/30 p-4">

                <p className="text-xs text-zinc-400">
                  Deposito requerido
                </p>

                <p className="mt-1 text-2xl font-bold text-[#D4AF37]">

                  {money(
                    r.expected_deposit,
                    r.currency_code
                  )}

                </p>

              </div>

              <div className="grid grid-cols-2 gap-3">

                <div>

                  <p className="text-xs text-zinc-400">
                    Ganancia estimada FIVIP
                  </p>

                  <p className="mt-1 font-bold text-green-400">

                    {money(
                      q.net_profit,
                      r.currency_code
                    )}

                  </p>

                  {q.net_profit_pct != null && (

                    <p className="text-xs text-zinc-400">

                      {Number(q.net_profit_pct)
                        .toFixed(2)}%

                    </p>

                  )}

                </div>

                <div>

                  <p className="text-xs text-zinc-400">
                    Comision agente
                  </p>

                  <p className="mt-1 font-bold text-[#D4AF37]">

                    {money(
                      r.agent_commission_amount,
                      r.currency_code
                    )}

                  </p>

                  <p className="text-xs text-zinc-400">
                    {r.payment_mode === 'net'
                      ? 'Descontada del deposito'
                      : 'Pago completo'}
                  </p>

                </div>

              </div>

              <details className="rounded-xl border border-zinc-700 p-4">

                <summary className="cursor-pointer text-sm font-bold text-[#D4AF37]">
                  VER DATOS DE LA OPERACION
                </summary>

                <div className="mt-4 space-y-3 text-sm">

                  <p className="break-all text-xs">
                    ID: {r.id}
                  </p>

          
                  {q.published_rate != null && (
                    <p>
                      Tasa publicada: {q.published_rate}
                    </p>
                  )}

                  <p className="font-bold text-[#D4AF37]">
                    Tasa comercial: {
                      q.manual_rate
                      ?? r.quoted_rate
                      ?? r.applied_rate
                      ?? 'No disponible'
                    }
                  </p>

                  {q.manual_rate_applied && (
                    <p className="text-xs text-amber-400">
                      Tasa personalizada por SUPER ADMIN
                    </p>
                  )}

                  {q.manual_below_target_approved && (
                    <p className="text-xs text-amber-400">
                      Margen inferior autorizado
                    </p>
                  )}


                  <p>
                    Metodo: {
                      r.destination_method
                      ?? 'No disponible'
                    }
                  </p>

                  <div className="rounded-xl bg-[#101010] p-3">

                    <p className="mb-2 font-bold">
                      Beneficiario
                    </p>

                    <p className="whitespace-pre-wrap break-words">

                      {r.beneficiary_details
                        ?? r.beneficiary_name
                        ?? 'Sin datos'}

                    </p>

                  </div>

                  <p>
                    Referencia de pago: {
                      r.payment_reference
                      ?? 'Pendiente'
                    }
                  </p>

                  <p className="text-zinc-400">
                    Costo estimado: {
                      money(
                        q.estimated_cost,
                        r.currency_code
                      )
                    }
                  </p>

                  <p className="text-zinc-400">
                    Gastos bancarios: {
                      money(
                        q.bank_fee_origin,
                        r.currency_code
                      )
                    }
                  </p>

                </div>

              </details>

          
              <a
                href={`/remittances/historial/gestion/${r.id}`}
                className="block w-full rounded-xl bg-[#D4AF37] p-3 text-center text-sm font-bold text-black"
              >
                           {['payment_verified', 'processing'].includes(r.status)
                  ? 'GESTIONAR ENVIO'
                  : 'GESTIONAR OPERACION'}
              </a>

            </article>


          )

        })}

      </div>

      <a
        href="/remittances"
        className="inline-flex items-center gap-2 text-sm text-[#D4AF37]"
      >

        <ArrowLeft className="h-4 w-4" />

        Volver a nueva remesa

      </a>

    </div>

  )
}
