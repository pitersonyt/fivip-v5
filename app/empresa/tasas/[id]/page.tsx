
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { SubmitButton } from '@/components/ui/submit-button'

type Access = {
  company_id: string
  commercial_name: string
  company_role: string
  can_operate: boolean
}

async function requireCompany(id: string) {
  const supabase = await createClient()

  if (!supabase) {
    throw new Error('Supabase no configurado')
  }

  const { data: { user } } =
    await supabase.auth.getUser()

  if (!user) redirect('/login')

  const { data, error } = await supabase.rpc(
    'fivip_my_company_access'
  )

  if (error) {
    throw new Error('Error al verificar permisos')
  }

  const company = ((data ?? []) as Access[]).find(
    (item) => item.company_id === id
  )

  if (!company) redirect('/empresa')

  const canManage =
    company.can_operate &&
    ['owner', 'admin'].includes(company.company_role)

  return { supabase, company, canManage }
}

function decimal(value: FormDataEntryValue | null) {
  const raw = String(value ?? '').trim().replace(',', '.')

  if (!/^\d{1,12}(\.\d{1,8})?$/.test(raw)) {
    return NaN
  }

  return Number(raw)
}

function format(value: number | string | null) {
  if (value === null || value === undefined) return 'Pendiente'

  return Number(value).toLocaleString('es-PE', {
    maximumFractionDigits: 8,
  })
}

async function updatePurchase(id: string, form: FormData) {
  'use server'

  const { supabase, canManage } =
    await requireCompany(id)

  const path = `/empresa/tasas/${id}`

  if (!canManage) redirect(`${path}?resultado=permiso`)

  const value = decimal(form.get('ves_per_usdt'))

  if (!Number.isFinite(value) || value <= 0) {
    redirect(`${path}?resultado=invalido`)
  }

  const { data, error } = await supabase
    .from('fivip_fx_settings')
    .update({
      ves_per_usdt: value,
      updated_at: new Date().toISOString(),
    })
    .eq('company_id', id)
    .select('company_id')
    .maybeSingle()

  redirect(
    `${path}?resultado=${error || !data ? 'error' : 'guardado'}`
  )
}


async function updateRoute(
  id: string,
  routeId: string,
  form: FormData
) {
  'use server'

  const { supabase, canManage } =
    await requireCompany(id)

  const path = `/empresa/tasas/${id}`

  if (!canManage) redirect(`${path}?resultado=permiso`)

  const marginRaw = String(form.get('margin') ?? '').trim()
  const agentRaw = String(form.get('agent_margin') ?? '').trim()
  const referenceRaw = String(form.get('reference') ?? '').trim()

  const margin = marginRaw === ''
    ? null
    : decimal(marginRaw)

  const agent = agentRaw === ''
    ? null
    : decimal(agentRaw)

  const reference = referenceRaw === ''
    ? null
    : decimal(referenceRaw)

  const rounding = decimal(form.get('rounding'))

  if (
    (margin !== null &&
      (!Number.isFinite(margin) || margin < 0 || margin > 99.9999)) ||
    (agent !== null &&
      (!Number.isFinite(agent) || agent < 0 || agent > 99.9999)) ||
    (reference !== null &&
      (!Number.isFinite(reference) || reference <= 0)) ||
    !Number.isFinite(rounding) ||
    rounding <= 0
  ) {
    redirect(`${path}?resultado=invalido`)
  }

  const { data: current, error: readError } =
    await supabase
      .from('fivip_fx_routes')
      .select('currency_code, payment_channel, reference_per_usdt')
      .eq('company_id', id)
      .eq('id', routeId)
      .eq('active', true)
      .maybeSingle()

  if (readError || !current) {
    redirect(`${path}?resultado=error`)
  }

  const fixed =
    current.payment_channel === 'paypal' ||
    current.currency_code === 'USDT'

  const changes = {
    standard_margin_pct: margin,
    agent_margin_pct: agent,
    rounding_step: rounding,

    ...(fixed
      ? Number(current.reference_per_usdt) !== 1
        ? {
            reference_per_usdt: 1,
            reference_source: 'manual',
            reference_at: new Date().toISOString(),
          }
        : {}
      : reference !== null
        ? {
            reference_per_usdt: reference,
            reference_source: 'manual',
            reference_at: new Date().toISOString(),
          }
        : {}),
  }

  const { data, error } = await supabase
    .from('fivip_fx_routes')
    .update(changes)
    .eq('company_id', id)
    .eq('id', routeId)
    .eq('active', true)
    .select('id')
    .maybeSingle()

  redirect(
    `${path}?resultado=${error || !data ? 'error' : 'guardado'}`
  )
}




async function updateBinance(
  id: string,
  routeId: string | null
) {
  'use server'

  const { supabase, canManage } =
    await requireCompany(id)

  const path = `/empresa/tasas/${id}`

  if (!canManage) {
    redirect(`${path}?resultado=permiso`)
  }

  const supported = [
    'PEN', 'CLP', 'COP', 'CRC',
    'ARS', 'MXN', 'EUR', 'USD',
  ]

  let query = supabase
    .from('fivip_fx_routes')
    .select('id, currency_code')
    .eq('company_id', id)
    .eq('active', true)
    .eq('payment_channel', 'general')
    .in('currency_code', supported)

  if (routeId) {
    query = query.eq('id', routeId)
  }

  const { data: routes, error: routesError } =
    await query

  if (routesError || !routes?.length) {
    redirect(`${path}?resultado=error`)
  }

  const currencies = Array.from(
    new Set(routes.map((route) => route.currency_code))
  )

  const results = await Promise.all(
    currencies.map(async (currency) => {
      try {
        const url = new URL(
          'https://www.binance.com/bapi/c2c/v1/public/c2c/agent/quote-price'
        )

        url.searchParams.set('fiat', currency)
        url.searchParams.set('asset', 'USDT')
        url.searchParams.set('tradeType', 'BUY')

        const response = await fetch(url.toString(), {
          method: 'GET',
          cache: 'no-store',
          headers: {
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(8000),
        })

        if (!response.ok) return false

        const result = await response.json()

        if (
          result.success !== true ||
          result.code !== '000000' ||
          result.data?.fiat !== currency ||
          result.data?.asset !== 'USDT'
        ) {
          return false
        }

        const price = Number(result.data.price)

        if (!Number.isFinite(price) || price <= 0) {
          return false
        }

        const ids = routes
          .filter((route) => route.currency_code === currency)
          .map((route) => route.id)

        const { data, error } = await supabase
          .from('fivip_fx_routes')
          .update({
            reference_per_usdt: price,
            reference_source: 'binance_p2p',
            reference_at: new Date().toISOString(),
          })
          .eq('company_id', id)
          .eq('active', true)
          .eq('payment_channel', 'general')
          .eq('currency_code', currency)
          .in('id', ids)
          .select('id')

        return !error && data?.length === ids.length

      } catch {
        return false
      }
    })
  )

  const successful = results.filter(Boolean).length

  const status =
    successful === currencies.length
      ? 'guardado'
      : successful > 0
        ? 'binance_parcial'
        : 'binance_error'

  redirect(`${path}?resultado=${status}`)
}




export default async function RatesPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ resultado?: string }>
}) {
  const { id } = await params
  const { resultado } = await searchParams

  const { supabase, company, canManage } =
    await requireCompany(id)

  const { data: settings, error: settingsError } =
    await supabase
      .from('fivip_fx_settings')
      .select('*')
      .eq('company_id', id)
      .maybeSingle()

  const { data: routes, error: routesError } =
    await supabase
      .from('fivip_fx_calculated_rates')
      .select('*')
      .eq('company_id', id)
      .order('country_code')

  if (settingsError || routesError) {
    throw new Error('No se pudieron cargar las tasas')
  }

  const inputClass =
    'mt-2 w-full rounded-xl border border-zinc-700 bg-[#101010] px-4 py-3 text-white'

  const buttonClass =
    'w-full rounded-xl bg-[#D4AF37] px-4 py-3 font-bold text-black'

  const messages: Record<string, string> = {
    guardado: 'Configuracion guardada correctamente.',
    error: 'No se pudo guardar la configuracion.',
    invalido: 'Revisa los valores ingresados.',
    permiso: 'No tienes permisos operativos vigentes.',
    binance_error: 'Binance no disponible. Se conserva la referencia anterior.',
    binance_parcial: 'Actualizacion parcial. Algunas referencias no pudieron actualizarse. Revisa las fechas de cada moneda.',
  }

  return (
    <main className="min-h-dvh bg-[#101010] text-white">
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8">

        <a href="/empresa"
          className="text-sm font-bold text-[#D4AF37]">
          ← Volver al panel empresarial
        </a>

        <header>
          <p className="text-sm text-[#D4AF37]">
            {company.commercial_name}
          </p>
          <h1 className="mt-2 text-3xl font-bold">
            Tasas de cambio
          </h1>
          <p className="mt-2 text-sm text-zinc-400">
            Control cambiario y calculo de tasas comerciales
          </p>
        </header>

        {resultado && messages[resultado] && (
          <div className={`rounded-xl border p-4 ${
            resultado === 'guardado'
              ? 'border-green-600 text-green-400'
              : 'border-red-600 text-red-400'
          }`}>
            {messages[resultado]}
          </div>
        )}

        {!canManage && (
          <p className="rounded-xl border border-amber-600 p-4 text-amber-400">
            Acceso de solo lectura.
          </p>
        )}

        <section className="rounded-2xl border border-[#D4AF37]/30 bg-[#181818] p-5">

          <h2 className="text-lg font-bold">
            Compra de bolivares
          </h2>

          <p className="my-3 text-4xl font-bold text-[#D4AF37]">
            {format(settings?.ves_per_usdt ?? null)}
          </p>

          <p className="mb-4 text-sm text-zinc-400">
            Bolivares por cada USDT
          </p>

          {settings && canManage && (
            <form
              action={updatePurchase.bind(null, id)}
              className="space-y-3"
            >
              <input
                name="ves_per_usdt"
                type="number"
                step="0.00000001"
                min="0.00000001"
                required
                defaultValue={settings.ves_per_usdt ?? ''}
                className={inputClass}
                aria-label="Compra de bolivares por USDT"
              />

              <SubmitButton
                label="Actualizar compra"
                pendingLabel="Actualizando..."
                className={buttonClass}
              />
            </form>
          )}

          {!settings && (
            <p className="text-sm text-amber-400">
              Configuracion inicial pendiente.
            </p>
          )}
        </section>
{canManage && (routes ?? []).length > 0 && (
  <section className="rounded-2xl border border-[#D4AF37]/30 bg-[#181818] p-5">
    <form action={updateBinance.bind(null, id, null)}>
      <SubmitButton
        label="ACTUALIZAR TODAS DESDE BINANCE"
        pendingLabel="Consultando todas las monedas..."
        className={buttonClass}
      />
    </form>

    <p className="mt-3 text-center text-xs text-zinc-400">
      Actualiza las referencias disponibles de Binance P2P.
      PayPal y USDT conservan su configuracion independiente.
    </p>
  </section>
)}
       
{(routes ?? []).length > 0 && (
  <section className="rounded-2xl border border-zinc-800 bg-[#181818] p-3 sm:p-5">

    <h2 className="mb-4 text-xl font-bold text-[#D4AF37]">
      Control de tasas comerciales
    </h2>

    <div className="overflow-x-auto">
      <table className="w-full min-w-[1100px] text-sm">

        <thead className="bg-[#242424] text-zinc-400">
          <tr>
            <th className="p-3 text-left">Moneda</th>
            <th className="p-3">Referencia</th>
            <th className="p-3">% STD</th>
            <th className="p-3">% PREM</th>
            <th className="p-3">% Agente</th>
            <th className="p-3">Redondeo</th>
            <th className="p-3">Standard</th>
            <th className="p-3">Premium</th>
            <th className="p-3">Agente</th>
            <th className="p-3">Accion</th>
          </tr>
        </thead>

        <tbody>
          {[...routes].sort((a, b) => {
            const order = [
              'PE', 'CL', 'US', 'EU', 'MX', 'CR',
              'paypal', 'EC', 'AR', 'PA', 'CO', 'USDT'
            ]

            const key = (r: typeof a) =>
              r.payment_channel === 'paypal'
                ? 'paypal'
                : r.currency_code === 'USDT'
                  ? 'USDT'
                  : r.country_code

            return order.indexOf(key(a)) - order.indexOf(key(b))
          }).map((route) => {

            const formId = `rate-${route.id}`

            const fixed =
              route.payment_channel === 'paypal' ||
              route.currency_code === 'USDT'

            const names: Record<string, string> = {
              PE: '🇵🇪 PEN',
              CL: '🇨🇱 CLP',
              US: '🇺🇸 USD',
              EU: '🇪🇺 EUR',
              MX: '🇲🇽 MXN',
              CR: '🇨🇷 CRC',
              EC: '🇪🇨 Ecuador',
              AR: '🇦🇷 ARS',
              PA: '🇵🇦 Panama',
              CO: '🇨🇴 COP',
            }

            const name =
              route.payment_channel === 'paypal'
                ? 'PayPal'
                : route.currency_code === 'USDT'
                  ? 'USDT'
                  : names[route.country_code] ??
                    route.currency_code

            const cell =
              'border-b border-zinc-800 p-3 text-center'

            const field =
              'w-24 rounded-lg border border-zinc-700 bg-[#101010] p-2 text-center text-white'

            return (
              <tr key={route.id} className="hover:bg-[#202020]">

                <td className="border-b border-zinc-800 p-3 font-bold">
                  {name}
                </td>

                <td className={cell}>
                  <p className="font-semibold">
                    {format(route.reference_per_usdt)}
                  </p>

                  <p className="mt-1 text-xs text-zinc-400">
                    {fixed ? 'Fija' :
                      route.reference_source === 'binance_p2p'
                        ? 'Binance'
                        : 'Manual'}
                  </p>

                  {!fixed && route.reference_at && (
                    <p className="text-[10px] text-zinc-500">
                      {new Date(route.reference_at).toLocaleString(
                        'es-PE',
                        { timeZone: 'America/Lima' }
                      )}
                    </p>
                  )}

                  {canManage && !fixed && (
                    <input
                      form={formId}
                      name="reference"
                      type="number"
                      min="0.00000001"
                      step="0.00000001"
                      placeholder="Ajuste manual"
                      aria-label={`Referencia manual ${name}`}
                      className={`${field} mt-2`}
                    />
                  )}
                </td>

                <td className={cell}>
                  {canManage ? (
                    <input
                      form={formId}
                      name="margin"
                      type="number"
                      min="0"
                      max="99.9999"
                      step="0.0001"
                      defaultValue={route.standard_margin_pct ?? ''}
                      aria-label={`Margen Standard ${name}`}
                      className={field}
                    />
                  ) : format(route.standard_margin_pct)}
                </td>

                <td className={`${cell} text-[#D4AF37]`}>
                  {format(route.premium_margin_pct)}
                </td>

                <td className={cell}>
                  {canManage ? (
                    <input
                      form={formId}
                      name="agent_margin"
                      type="number"
                      min="0"
                      max="99.9999"
                      step="0.0001"
                      defaultValue={route.agent_margin_pct ?? ''}
                      placeholder="Pendiente"
                      aria-label={`Margen agente ${name}`}
                      className={field}
                    />
                  ) : format(route.agent_margin_pct)}
                </td>

                <td className={cell}>
                  {canManage ? (
                    <input
                      form={formId}
                      name="rounding"
                      type="number"
                      min="0.00000001"
                      step="0.00000001"
                      required
                      defaultValue={route.rounding_step}
                      aria-label={`Redondeo ${name}`}
                      className={field}
                    />
                  ) : format(route.rounding_step)}
                </td>

                <td className={`${cell} font-bold`}>
                  {format(route.standard_rate)}
                </td>

                <td className={`${cell} font-bold text-[#D4AF37]`}>
                  {format(route.premium_rate)}
                </td>

                <td className={`${cell} font-bold text-green-400`}>
                  {format(route.agent_rate)}
                </td>

                <td className={cell}>
                  {canManage ? (
                    <form
                      id={formId}
                      action={updateRoute.bind(null, id, route.id)}
                    >
                      <SubmitButton
                        label="Guardar"
                        pendingLabel="Guardando..."
                        className="rounded-lg bg-[#D4AF37] px-3 py-2 font-bold text-black"
                      />
                    </form>
                  ) : 'Solo lectura'}
                </td>

              </tr>
            )
          })}
        </tbody>
      </table>
    </div>

    <p className="mt-4 text-xs text-zinc-400">
      Deja el ajuste manual vacio para conservar la
      referencia actual de Binance.
    </p>

    <p className="mt-2 text-sm text-amber-400">
      Tasas calculadas. Aun no publicadas.
    </p>

  </section>
)}


        {!routes?.length && (
          <p className="rounded-xl border border-zinc-700 p-5">
            Todavia no hay monedas configuradas.
          </p>
        )}

        <footer className="text-center text-xs text-[#D4AF37]">
          FIVIP PRO V6 - CONTROL CAMBIARIO
        </footer>
      </div>
    </main>
  )
}
