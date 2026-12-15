
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { History, Plus, Search } from 'lucide-react'

const COMPANY_ID =
  '4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'

const PATH = '/empresa/remesas/historial'

const PAGE_SIZE = 30

const pendingStatuses = [
  'pending_payment',
  'payment_verified',
  'processing',
]

const tabs = [
  {
    value: 'pending',
    label: 'Pendientes',
    color: 'text-blue-400',
  },
  {
    value: 'completed',
    label: 'Completadas',
    color: 'text-green-400',
  },
  {
    value: 'cancelled',
     label: 'Canceladas / Anuladas',
    color: 'text-red-400',
  },
  {
    value: 'all',
    label: 'Todas',
    color: 'text-[#D4AF37]',
  },
]

const statusLabels: Record<string, string> = {
  pending_payment: 'Pendiente de pago',
  payment_verified: 'Por enviar',
  processing: 'Procesando',
  completed: 'Completada',
  cancelled: 'Cancelada',
}

const countries: Record<string, string> = {
  PE: 'Peru',
  VE: 'Venezuela',
  CO: 'Colombia',
  CL: 'Chile',
  AR: 'Argentina',
  US: 'Estados Unidos',
  EU: 'Europa',
  MX: 'Mexico',
  CR: 'Costa Rica',
  EC: 'Ecuador',
  PA: 'Panama',
  ZZ: 'Internacional',
}

const currencies = [
  'PEN', 'USD', 'VES', 'CLP', 'COP',
  'EUR', 'MXN', 'CRC', 'ARS', 'USDT',
]

const field =
  'min-w-0 rounded-xl border border-zinc-700 bg-[#101010] p-3 text-sm text-white'

function money(
  value: number | string | null | undefined,
  currency: string
) {

  if (value == null) return '—'

  const digits =
    ['CLP', 'COP'].includes(currency) ? 0 : 2

  return `${Number(value).toLocaleString(
    'es-PE',
    {
      minimumFractionDigits: digits,
      maximumFractionDigits: currency === 'USDT'
        ? 8 : digits,
    }
  )} ${currency}`

}

function routeName(
  country: string,
  currency: string,
  method?: string
) {

  if (method?.toLowerCase() === 'paypal') {
    return 'PayPal'
  }

  if (method?.toLowerCase() === 'zelle') {
    return 'Zelle'
  }

  if (currency === 'USDT') {
    return 'USDT'
  }

  return countries[country] ?? country
}

function statusColor(status: string) {

  if (status === 'completed') {
    return 'text-green-400'
  }

  if (status === 'cancelled') {
    return 'text-red-400'
  }

  if (status === 'pending_payment') {
    return 'text-amber-400'
  }

  return 'text-blue-400'

}

async function requireAdmin() {

  const supabase = await createClient()

  if (!supabase) {
    throw new Error('Servicio no disponible')
  }

  const { data: { user }, error: userError } =
    await supabase.auth.getUser()

  if (!user || userError) redirect('/login')

  const { data, error } = await supabase.rpc(
    'fivip_can_manage_company', { p_company_id: COMPANY_ID }
  )

  if (error || data !== true) redirect('/login')

  return supabase
}


export default async function RemittanceHistory({
  searchParams,
}: {
  searchParams: Promise<{
    estado?: string
    buscar?: string
    fecha?: string
    agente?: string
    moneda?: string
    pagina?: string
  }>
}) {

  const params = await searchParams

  const supabase = await requireAdmin()

  const selected = tabs.some(
    t => t.value === params.estado
  )
    ? params.estado!
    : 'pending'

  const search =
    typeof params.buscar === 'string'
      ? params.buscar.trim()
          .slice(0, 100)
          .replace(/[^\p{L}\p{N}\s@.+-]/gu, ' ')
          .trim()
      : ''

  const dateInput =
    typeof params.fecha === 'string'
      ? params.fecha
      : ''

  const validDate =
    /^\d{4}-\d{2}-\d{2}$/.test(dateInput) &&
    Number.isFinite(Date.parse(
      `${dateInput}T00:00:00-05:00`
    ))

  const date = validDate ? dateInput : ''

  const currency =
    currencies.includes(params.moneda ?? '')
      ? params.moneda!
      : ''

  const agentResult = await supabase
    .from('fivip_agents')
    .select('id,display_name')
    .eq('company_id', COMPANY_ID)
    .order('display_name')

  if (agentResult.error) {
    throw new Error('No se pudieron cargar los agentes')
  }

  const agents = agentResult.data ?? []

  const agent =
    params.agente === 'direct'
      ? 'direct'
      : agents.some(a => a.id === params.agente)
        ? params.agente!
        : ''

  const agentNames = new Map(
    agents.map(a => [a.id, a.display_name])
  )

  const rawPage = Number(params.pagina ?? 1)

  const page =
    Number.isSafeInteger(rawPage) && rawPage > 0
      ? Math.min(rawPage, 100000)
      : 1

  function url(
    changes: Record<string, string> = {}
  ) {

    const p = new URLSearchParams({

      estado: selected,

      buscar: search,

      fecha: date,

      agente: agent,

      moneda: currency,

      pagina: String(page),

      ...changes,

    })

    for (const [key, value] of [...p.entries()]) {
      if (!value) p.delete(key)
    }

    return `${PATH}?${p.toString()}`

  }


  // CONSULTAR HISTORIAL

  let query = supabase

    .from('fivip_remittances')

    .select('*', { count: 'exact' })

    .eq('company_id', COMPANY_ID)


  if (selected === 'pending') {

    query = query.in('status', pendingStatuses)

  } else if (selected !== 'all') {

    query = query.eq('status', selected)

  }


  if (date) {

    const start = new Date(
      `${date}T00:00:00-05:00`
    )

    const end = new Date(
      start.getTime() + 86400000
    )

    query = query

      .gte('created_at', start.toISOString())

      .lt('created_at', end.toISOString())

  }


  if (currency) {

    query = query.eq('currency_code', currency)

  }


  if (agent === 'direct') {

    query = query.is('agent_id', null)

  } else if (agent) {

    query = query.eq('agent_id', agent)

  }


  if (search) {

    const conditions = [

      `beneficiary_details.ilike."*${search}*"`,

      `beneficiary_name.ilike."*${search}*"`,

      `payment_reference.ilike."*${search}*"`,

      `payout_reference.ilike."*${search}*"`,

    ]

    if (

      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
        .test(search)

    ) {

      conditions.push(`id.eq.${search}`)

    }


    const matchingAgents = agents.filter(a =>

      a.display_name.toLowerCase()
        .includes(search.toLowerCase())

    )

    if (matchingAgents.length) {

      conditions.push(

        `agent_id.in.(${
          matchingAgents.map(a => a.id).join(',')
        })`

      )

    }

    query = query.or(conditions.join(','))

  }


  // PENDIENTES ANTIGUAS PRIMERO

  query = query

    .order('created_at', {
      ascending: selected === 'pending',
    })

    .order('id', {
      ascending: selected === 'pending',
    })

    .range(

      (page - 1) * PAGE_SIZE,

      page * PAGE_SIZE - 1

    )


  const [history, counts] = await Promise.all([

    query,

    Promise.all(

      tabs.map(async tab => {

        let q = supabase

          .from('fivip_remittances')

          .select('id', {
            count: 'exact',
            head: true,
          })

          .eq('company_id', COMPANY_ID)

        if (tab.value === 'pending') {

          q = q.in('status', pendingStatuses)

        } else if (tab.value !== 'all') {

          q = q.eq('status', tab.value)

        }

        const result = await q

        if (result.error) {
          throw new Error('Error consultando totales')
        }

        return {
          ...tab,
          count: result.count ?? 0,
        }

      })

    ),

  ])


  if (history.error) {

    throw new Error('No se pudo consultar el historial')

  }

  const remittances = history.data ?? []

  const total = history.count ?? 0

  const pages = Math.max(
    1, Math.ceil(total / PAGE_SIZE)
  )

  if (page > pages) {

    redirect(url({ pagina: String(pages) }))

  }


  return (

    <div className="space-y-4">

      <header className="flex flex-wrap items-center justify-between gap-3">

        <h1 className="flex items-center gap-2 text-xl font-bold">

          <History className="h-6 w-6 text-[#D4AF37]" />

          Historial de remesas

        </h1>

        <a
          href="/empresa/remesas/nueva"
          className="flex items-center gap-2 rounded-xl bg-[#D4AF37] px-4 py-3 text-sm font-bold text-black"
        >

          <Plus className="h-4 w-4" />

          NUEVA REMESA

        </a>

      </header>


      {/* CONTADORES GENERALES */}

      <section className="grid grid-cols-2 gap-2 sm:grid-cols-4">

        {counts.map(tab => (

          <a
            key={tab.value}
            href={url({
              estado: tab.value,
              pagina: '1',
            })}
            className={`rounded-xl border bg-[#181818] p-3 ${
              selected === tab.value
                ? 'border-[#D4AF37]'
                : 'border-zinc-800'
            }`}
          >

            <p className={`text-xs ${tab.color}`}>
              {tab.label}
            </p>

            <p className={`mt-1 text-2xl font-bold ${tab.color}`}>
              {tab.count}
            </p>

          </a>

        ))}

      </section>

      <p className="text-xs text-zinc-500">
        Contadores generales de todas las fechas.
      </p>


      {/* BUSCADOR Y FILTROS */}

      <form
        action={PATH}
        method="GET"
        className="space-y-3 rounded-xl border border-zinc-800 bg-[#181818] p-3"
      >

        <input
          type="hidden"
          name="estado"
          value={selected}
        />

        <div className="flex gap-2">

          <input
            name="buscar"
            defaultValue={search}
            placeholder="Beneficiario, agente, referencia o ID..."
            aria-label="Buscar remesa"
            maxLength={100}
            className={`${field} flex-1`}
          />

          <button
            type="submit"
            className="rounded-xl bg-[#D4AF37] px-4 font-bold text-black"
            aria-label="Buscar"
          >
            <Search className="h-5 w-5" />
          </button>

        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">

          <input
            type="date"
            name="fecha"
            aria-label="Fecha de operacion"
            defaultValue={date}
            className={field}
          />

          <select
            name="agente"
            defaultValue={agent}
            aria-label="Filtrar agente"
            className={field}
          >

            <option value="">
              Todos los agentes
            </option>

            <option value="direct">
              Venta directa FIVIP
            </option>

            {agents.map(a => (

              <option key={a.id} value={a.id}>
                {a.display_name}
              </option>

            ))}

          </select>

          <select
            name="moneda"
            defaultValue={currency}
            aria-label="Moneda recibida"
            className={field}
          >

            <option value="">
              Todas las monedas
            </option>

            {currencies.map(c => (

              <option key={c} value={c}>
                {c}
              </option>

            ))}

          </select>

        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">

          <p className="text-xs text-zinc-400">
            {date ? `Fecha: ${date}` : 'Todas las fechas'}
          </p>

          <div className="flex gap-2">

            <a
              href={`${PATH}?estado=${selected}`}
              className="rounded-lg border border-zinc-700 px-3 py-2 text-xs text-zinc-400"
            >
              LIMPIAR
            </a>

            <button
              type="submit"
              className="rounded-lg border border-[#D4AF37]/50 px-3 py-2 text-xs font-bold text-[#D4AF37]"
            >
              FILTRAR
            </button>

          </div>

        </div>

      </form>


      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">

        <span>
          {total} operaciones encontradas
        </span>

        <span>
          Pagina {page} de {pages}
        </span>

      </div>


      {/* LISTADO COMPACTO */}

      <div className="fivip-history-scroll overflow-x-auto rounded-xl border border-zinc-800">

        <table className="fivip-history-table w-full min-w-[850px] text-left text-sm">

          <thead className="bg-[#242424] text-xs text-zinc-400">

            <tr>

              <th className="p-3">FECHA / ORIGEN</th>

              <th className="p-3">AGENTE</th>

              <th className="p-3">RECIBIDO</th>

              <th className="p-3">ENVIAR</th>

              <th className="p-3">ESTADO</th>

              <th className="p-3">ACCIONES</th>

            </tr>

          </thead>

          <tbody>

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

              const agentName = r.agent_id

                ? agentNames.get(r.agent_id)
                  ?? 'Agente asignado'

                : 'Directo FIVIP'

              const readyToSend = [

                'payment_verified',

                'processing',

              ].includes(r.status)


              return (

                <tr
                  key={r.id}
                  className="border-t border-zinc-800 bg-[#181818] align-top hover:bg-[#202020]"
                >

                  <td data-label="Fecha / origen" className="p-3">

                    <p className="font-bold text-[#D4AF37]">

                      {routeName(
                        r.country_code,
                        r.currency_code,
                        receive.method_name
                      )}

                      {' → '}

                      {routeName(
                        r.destination_country_code ?? 'VE',
                        destinationCurrency,
                        send.method_name
                      )}

                    </p>

                    <p className="mt-1 text-xs text-zinc-400">

                      {new Date(r.created_at)
                        .toLocaleString('es-PE', {

                          timeZone: 'America/Lima',

                          day: '2-digit',

                          month: '2-digit',

                          year: '2-digit',

                          hour: '2-digit',

                          minute: '2-digit',

                        })}

                    </p>

                  </td>

                  <td data-label="Agente" className="p-3 text-xs">

                    {agentName}

                  </td>

                
                  <td data-label="Recibido" className="whitespace-nowrap p-3 font-bold">

                    {money(

                                        r.voided_at || r.refunded_at

                        ? 0

                        : r.verified_deposit_amount
                          ?? r.expected_deposit,

                      r.currency_code

                    )}

                                 {r.voided_at || r.refunded_at ? (

                      <p className="mt-1 text-xs font-normal text-red-400">

                                           {r.refunded_at
                          ? 'Devuelto al cliente'
                          : 'Revertido'}

                      </p>

                    ) : r.status === 'pending_payment' && (

                      <p className="mt-1 text-xs font-normal text-amber-400">

                        Por recibir

                      </p>

                    )}

                  </td>

                  <td data-label="Enviar" className={`whitespace-nowrap p-3 font-bold ${
                    r.status === 'cancelled'
                      ? 'text-zinc-500'
                      : 'text-green-400'
                  }`}>

                    {r.status === 'cancelled'

                      ? 'No enviado'

                      : money(
                          destinationAmount,
                          destinationCurrency
                        )

                    }

                  </td>


                  <td data-label="Estado" className="p-3">

                    <span className={`text-xs font-bold ${
                      statusColor(r.status)
                    }`}>

                                         {r.refunded_at
                        ? 'Devuelta'
                        : r.voided_at
                          ? 'Anulada'
                          : statusLabels[r.status] ?? r.status}

                    </span>

                  </td>


                  <td data-label="Acciones" className="space-y-2 p-3">

                    <a
                      href={`${PATH}/gestion/${r.id}`}
                      className={`block rounded-lg px-3 py-2 text-center text-xs font-bold ${
                        readyToSend

                          ? 'bg-[#D4AF37] text-black'

                          : 'border border-zinc-700 text-[#D4AF37]'
                      }`}
                    >

                      {readyToSend
                        ? 'ENVIAR'
                        : 'GESTIONAR'}

                    </a>


                  
                    <details className="text-xs">

                      <summary className="cursor-pointer text-center font-bold text-zinc-400">

                        ⋮ Acciones

                      </summary>

                      <div className="mt-2 space-y-2">

                        {r.registration_version === 2 &&
                          r.status === 'payment_verified' &&
                          Number(r.requested_balance_amount) === 0 && (

                          <a
                            href={`${PATH}/gestion/${r.id}?editar=1#editar`}
                            className="block rounded-lg border border-[#D4AF37]/50 p-2 text-center font-bold text-[#D4AF37]"
                          >

                            ✎ Editar remesa

                          </a>

                        )}

                        {r.registration_version === 2 &&
                          r.status === 'payment_verified' &&
                          !r.voided_at &&
                          Number(r.requested_balance_amount) === 0 && (

                          <a

                            href={`${PATH}/gestion/${r.id}#anular`}

                            className="block rounded-lg border border-red-900 p-2 text-center font-bold text-red-400"

                          >

                            Anular registro incorrecto

                          </a>

                        )}

                        {r.registration_version === 2 &&
                          r.status === 'payment_verified' &&
                          !r.voided_at &&
                          !r.refunded_at &&
                          Number(r.requested_balance_amount) === 0 && (

                          <a

                            href={`${PATH}/gestion/${r.id}#devolver`}

                            className="block rounded-lg border border-amber-800 p-2 text-center font-bold text-amber-400"

                          >

                            Cancelar y devolver

                          </a>

                        )}

                        {r.status === 'completed' &&
                          r.registration_version === 2 &&
                          r.completed_at && (

                          <a
                            href={`${PATH}/comprobante/${r.id}`}
                            className="block rounded-lg border border-green-700 p-2 text-center font-bold text-green-400"
                          >

                            Comprobante de envio

                          </a>

                        )}

                        <a
                          href={`${PATH}/gestion/${r.id}`}
                          className="block rounded-lg border border-zinc-700 p-2 text-center text-zinc-300"
                        >

                          Ver gestion completa

                        </a>

                      </div>


                      <div className="mt-3 w-64 space-y-3 rounded-xl border border-zinc-700 bg-[#101010] p-3">

                        <p className="break-all text-zinc-500">
                          ID: {r.id}
                        </p>

                        <p className="font-bold text-[#D4AF37]">
                          Beneficiario
                        </p>

                        <p className="whitespace-pre-wrap break-words">
                          {r.beneficiary_details
                            ?? r.beneficiary_name
                            ?? 'Sin datos'}
                        </p>

                        <p>
                          Recibimos en: {
                            receive.account_label ?? '—'
                          }
                        </p>

                        <p>
                          Enviamos desde: {
                            send.account_label ?? '—'
                          }
                        </p>

                        <p>
                          Metodo: {
                            r.destination_method ?? '—'
                          }
                        </p>

                        <p>
                          Importe bruto: {
                            money(
                              r.gross_amount,
                              r.currency_code
                            )
                          }
                        </p>

                        <p>
                          Tasa comercial: {
                            q.manual_rate
                              ?? r.quoted_rate
                              ?? r.applied_rate
                              ?? '—'
                          }
                        </p>

                        <p>
                          Tasa publicada: {
                            q.published_rate ?? '—'
                          }
                        </p>

                      
                        {r.status !== 'cancelled' ? (

                          <>

                            <p className="font-bold text-green-400">

                              Ganancia estimada: {
                                money(
                                  q.net_profit,
                                  r.currency_code
                                )
                              }

                              {q.net_profit_pct != null &&
                                ` (${Number(q.net_profit_pct).toFixed(2)}%)`}

                            </p>

                            <p className="font-bold text-[#D4AF37]">

                              Comision agente: {
                                money(
                                  r.agent_commission_amount,
                                  r.currency_code
                                )
                              }

                            </p>

                          </>

                        ) : (

                          <div className="space-y-2 text-red-400">

                            <p className="font-bold">

                              OPERACION SIN GANANCIA NI COMISION POR LIQUIDAR

                            </p>
                            {r.refunded_at && (

                              <p className="break-words">

                                Importe devuelto: {
                                  money(
                                    r.refunded_amount,
                                    r.currency_code
                                  )
                                }

                                {' - Referencia: '}

                                {r.refund_reference ?? 'Sin referencia'}

                              </p>

                            )}
                            {r.voided_at && (

                              <p className="break-words">

                                Motivo de anulacion: {r.void_reason}

                              </p>

                            )}

                          </div>

                        )}

                        <p>
                          Modalidad: {
                            r.payment_mode === 'net'
                              ? 'Pago neto'
                              : 'Pago completo'
                          }
                        </p>

                        <p>
                          Costo estimado: {
                            money(
                              q.estimated_cost,
                              r.currency_code
                            )
                          }
                        </p>

                        <p>
                          Gasto bancario estimado: {
                            money(
                              q.bank_fee_destination,
                              destinationCurrency
                            )
                          }
                        </p>

                        {r.status === 'completed' && (

                          <p>
                            Gasto bancario real: {
                              money(
                                r.actual_bank_fee_destination,
                                destinationCurrency
                              )
                            }
                          </p>

                        )}

                        <p className="break-words">
                          Ref. recepcion: {
                            r.payment_reference ?? 'Sin referencia'
                          }
                        </p>

                        <p className="break-words">
                          Ref. envio: {
                            r.payout_reference ?? 'Sin referencia'
                          }
                        </p>

                      </div>

                    </details>

                  </td>

                </tr>

              )

            })}

          </tbody>

        </table>

        {!remittances.length && (

          <div className="p-8 text-center text-sm text-zinc-400">

            No hay operaciones para estos filtros.

          </div>

        )}

      </div>


      {/* PAGINACION */}

      <div className="flex items-center justify-between gap-3">

        {page > 1 ? (

          <a
            href={url({
              pagina: String(page - 1),
            })}
            className="rounded-xl border border-zinc-700 px-4 py-3 text-sm font-bold text-[#D4AF37]"
          >

            ← ANTERIOR

          </a>

        ) : <span />}

        <p className="text-xs text-zinc-400">

          {total > 0

            ? `${(page - 1) * PAGE_SIZE + 1} - ${
                Math.min(page * PAGE_SIZE, total)
              } de ${total}`

            : '0 operaciones'}

        </p>

        {page < pages ? (

          <a
            href={url({
              pagina: String(page + 1),
            })}
            className="rounded-xl border border-zinc-700 px-4 py-3 text-sm font-bold text-[#D4AF37]"
          >

            SIGUIENTE →

          </a>

        ) : <span />}

      </div>

    </div>

  )

}
