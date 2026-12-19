
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { SubmitButton } from '@/components/ui/submit-button'
import RatePosters from '@/components/rate-posters'
type Access = {
  company_id: string
  commercial_name: string
  company_role: string
  can_operate: boolean
}
type PublishedRate = {
  route_id: string
  country_code: string
  currency_code: string
  payment_channel: string
  standard_rate: number | string
  premium_rate: number | string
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



async function updateAllRates(
  id: string,
  form: FormData
) {
  'use server'

  const { supabase, canManage } =
    await requireCompany(id)

  const path = `/empresa/tasas/${id}`

  if (!canManage) {
    redirect(`${path}?resultado=permiso`)
  }

  const ids = form
    .getAll('route_id')
    .map(String)

  if (!ids.length || ids.length !== new Set(ids).size) {
    redirect(`${path}?resultado=invalido`)
  }

  const rates = ids.map((routeId) => {

    const marginValue = form.get(`margin_${routeId}`)
    const manualValue = form.get(`manual_${routeId}`)
    const roundingValue = form.get(`rounding_${routeId}`)

    if (
      marginValue === null ||
      manualValue === null ||
      roundingValue === null
    ) {
      redirect(`${path}?resultado=invalido`)
    }

    const marginRaw = String(marginValue).trim()
    const manualRaw = String(manualValue).trim()

    return {
      id: routeId,

      standard_margin_pct:
        marginRaw === ''
          ? null
          : decimal(marginRaw),

      rounding_step:
        decimal(roundingValue),

      manual_standard_rate:
        manualRaw === ''
          ? null
          : decimal(manualRaw),
    }
  })

  const invalid = rates.some((rate) =>

    (
      rate.standard_margin_pct !== null &&
      (
        !Number.isFinite(rate.standard_margin_pct) ||
        rate.standard_margin_pct < 0 ||
        rate.standard_margin_pct > 99.9999
      )
    )

    || !Number.isFinite(rate.rounding_step)

    || rate.rounding_step <= 0

    || (
      rate.manual_standard_rate !== null &&
      (
        !Number.isFinite(rate.manual_standard_rate) ||
        rate.manual_standard_rate <= 0
      )
    )
  )

  if (invalid) {
    redirect(`${path}?resultado=invalido`)
  }

  const { data, error } = await supabase.rpc(
    'fivip_save_all_fx_rates',
    {
      p_company_id: id,
      p_rates: rates,
    }
  )

  if (error || Number(data) !== rates.length) {
    console.error('Error guardando tasas', error?.message)
    redirect(`${path}?resultado=error`)
  }

  redirect(`${path}?resultado=guardado`)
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



async function updateColombiaProviderMarkup(id: string, form: FormData) {
  'use server'
  const { supabase, canManage } = await requireCompany(id)
  const path = `/empresa/tasas/${id}`
  if (!canManage) redirect(`${path}?resultado=permiso`)
  const pct = decimal(form.get('binance_markup_pct'))
  if (!Number.isFinite(pct) || pct < 0 || pct > 100 || Math.round(pct*10000)/10000 !== pct) redirect(`${path}?resultado=invalido`)
  const {data,error} = await supabase.from('fivip_fx_routes').update({binance_markup_pct:pct})
    .eq('company_id',id).eq('country_code','CO').eq('currency_code','COP').eq('payment_channel','general').eq('active',true).select('id')
  redirect(`${path}?resultado=${error||data?.length!==1?'error':'guardado'}`)
}

async function publishRates(id: string) {
  'use server'

  const { supabase, canManage } =
    await requireCompany(id)

  const path = `/empresa/tasas/${id}`

  if (!canManage) {
    redirect(`${path}?resultado=permiso`)
  }

  const { data, error } = await supabase.rpc(
    'fivip_publish_fx_rates',
    {
      p_company_id: id,
    }
  )

  if (error || !data) {
    console.error('Error publicando tasas', error?.message)
    redirect(`${path}?resultado=publicacion_error`)
  }

  redirect(`${path}?resultado=publicado`)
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
.from('fivip_fx_effective_rates')
      .select('*')
      .eq('company_id', id)
      .order('country_code')

  const {data:colombiaProvider,error:colombiaProviderError} = await supabase.from('fivip_fx_routes')
    .select('id,binance_markup_pct,binance_raw_reference')
    .eq('company_id',id).eq('country_code','CO').eq('currency_code','COP')
    .eq('payment_channel','general').eq('active',true).maybeSingle()

  if (settingsError || routesError || colombiaProviderError) {
    throw new Error('No se pudieron cargar las tasas')
  }
const { data: publicationData, error: publicationError } =
  canManage
    ? await supabase
        .from('fivip_fx_publications')
        .select('id, published_at, rates')
        .eq('company_id', id)
        .order('published_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(10)
    : { data: [], error: null }

if (publicationError) {
  throw new Error('No se pudo cargar el historial')
}

const publications = publicationData ?? []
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
    publicado: 'Tasas del dia publicadas correctamente.',
publicacion_error: 'No se pudieron publicar las tasas. Revisa que todas sean validas.',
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
        (resultado === 'guardado' || resultado === 'publicado')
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
      PayPal y USDT conservan su configuración independiente. El ajuste de Colombia se aplica automáticamente al consultar Binance.
    </p>
  </section>
)}
       

{canManage && colombiaProvider && (
  <section className="rounded-2xl border border-[#D4AF37]/30 bg-[#181818] p-4 sm:p-5">
    <h2 className="text-base font-bold text-[#D4AF37]">Ajuste del proveedor de Colombia</h2>
    <p className="mt-1 text-sm text-zinc-300">Se suma a la referencia de Binance al actualizar las tasas. No cambia los márgenes comerciales. Configura 0% cuando recuperes tu cuenta.</p>
    <form action={updateColombiaProviderMarkup.bind(null,id)} className="mt-3 flex flex-wrap items-end gap-3">
      <label className="grid gap-1 text-sm font-semibold">Recargo sobre Binance (%)
        <input name="binance_markup_pct" type="number" min="0" max="100" step="0.0001" required defaultValue={colombiaProvider.binance_markup_pct} className="w-32 rounded-xl border border-zinc-700 bg-[#101010] px-3 py-2 text-white"/>
      </label>
      <SubmitButton label="Guardar ajuste" pendingLabel="Guardando..." className="min-h-11 rounded-xl bg-[#D4AF37] px-4 font-bold text-black"/>
    </form>
    {colombiaProvider.binance_raw_reference!=null&&<p className="mt-2 text-xs text-zinc-400">Última referencia Binance sin ajuste: {format(colombiaProvider.binance_raw_reference)} COP/USDT.</p>}
    <p className="mt-2 text-xs text-zinc-400">El nuevo porcentaje se aplica en la siguiente actualización de Binance.</p>
  </section>
)}
{!!routes?.length && (
  <section className="rounded-2xl border border-zinc-800 bg-[#181818] p-4">

    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl font-bold text-[#D4AF37]">
        Control de tasas comerciales
      </h2>

      <div className="rounded-xl bg-[#242424] px-4 py-2">
        <p className="text-xs text-zinc-400">
          Comision general de agentes
        </p>
        <p className="text-xl font-bold text-green-400">
          {format(settings?.agent_commission_pct ?? null)}%
        </p>
      </div>
    </div>

    <form action={updateAllRates.bind(null, id)}>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[850px] text-sm">

          <thead className="bg-[#242424] text-zinc-400">
            <tr>
              <th className="p-3 text-left">Moneda</th>
              <th className="p-3">Referencia</th>
              <th className="p-3">Margen STD %</th>
              <th className="p-3">Redondeo</th>
              <th className="p-3">Standard</th>
              <th className="p-3">Premium</th>
              <th className="p-3">Ajuste manual STD</th>
            </tr>
          </thead>

          <tbody>
            {[...routes].sort((a, b) => {
              const order = [
                'PE', 'CL', 'US', 'EU',
                'MX', 'CR', 'paypal', 'EC',
                'AR', 'PA', 'CO', 'USDT',
              ]

              const key = (r: typeof a) =>
                r.payment_channel === 'paypal'
                  ? 'paypal'
                  : r.currency_code === 'USDT'
                    ? 'USDT'
                    : r.country_code

              const rank = (r: typeof a) => {
                const index = order.indexOf(key(r))
                return index < 0 ? 999 : index
              }

              return rank(a) - rank(b)

            }).map((route) => {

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

              const fixed =
                route.payment_channel === 'paypal' ||
                route.currency_code === 'USDT'

              const cell =
                'border-b border-zinc-800 p-3 text-center'

              const field =
                'w-24 rounded-lg border border-zinc-700 bg-[#101010] p-2 text-center text-white'

              return (
                <tr key={route.id} className="hover:bg-[#202020]">

                  <td className="border-b border-zinc-800 p-3 font-bold">
                    <input
                      type="hidden"
                      name="route_id"
                      value={route.id}
                    />
                    {name}
                  </td>

                  <td className={cell}>
                    <p className="font-bold">
                      {format(route.reference_per_usdt)}
                    </p>

                    <p className="text-xs text-zinc-400">
                      {fixed
                        ? 'Fija'
                        : route.reference_source === 'binance_p2p'
                          ? (route.id===colombiaProvider?.id&&Number(colombiaProvider.binance_markup_pct)>0 ? 'Binance + '+format(colombiaProvider.binance_markup_pct)+'%' : 'Binance')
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
                  </td>

                  <td className={cell}>
                    <input
                      name={`margin_${route.id}`}
                      type="number"
                      min="0"
                      max="99.9999"
                      step="0.0001"
                      defaultValue={route.standard_margin_pct ?? ''}
                      disabled={!canManage}
                      aria-label={`Margen ${name}`}
                      className={field}
                    />

                    <p className="mt-1 text-xs text-zinc-500">
                      PREM: {format(route.premium_margin_pct)}%
                      {route.manual_standard_rate !== null
                        ? ' (margen configurado)'
                        : ''}
                    </p>
                  </td>

                  <td className={cell}>
                    <input
                      name={`rounding_${route.id}`}
                      type="number"
                      min="0.00000001"
                      step="0.00000001"
                      defaultValue={route.rounding_step}
                      disabled={!canManage}
                      required
                      aria-label={`Redondeo ${name}`}
                      className={field}
                    />
                  </td>

                  <td className={`${cell} text-lg font-bold`}>
                    {format(route.standard_rate)}
                  </td>

                  <td className={`${cell} text-lg font-bold text-[#D4AF37]`}>
                    {format(route.premium_rate)}
                  </td>

                  <td className={cell}>
                    <input
                      name={`manual_${route.id}`}
                      type="number"
                      min="0.00000001"
                      step="0.00000001"
                      defaultValue={route.manual_standard_rate ?? ''}
                      placeholder="Auto"
                      disabled={!canManage}
                      aria-label={`Tasa manual ${name}`}
                      className={`${field} border-[#D4AF37]/50`}
                    />

                    <p className={`mt-1 text-xs ${
                      route.manual_standard_rate !== null
                        ? 'text-amber-400'
                        : 'text-green-400'
                    }`}>
                      {route.manual_standard_rate !== null
                        ? 'Manual'
                        : 'Automatico'}
                    </p>
                  </td>

                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <p className="mt-4 text-xs text-zinc-400">
        Escribe una tasa manual STANDARD si deseas
        ajustar el precio comercial. Deja el campo
        vacio para volver al calculo automatico.
        Los cambios se aplican al guardar.
      </p>

      <p className="mt-2 text-sm text-green-400">
        Los agentes utilizan la tasa STANDARD.
        Su comision se calcula sobre el monto enviado.
      </p>

      {canManage && (
        <div className="mt-5">
          <SubmitButton
            label="GUARDAR TODAS LAS TASAS"
            pendingLabel="Guardando y recalculando..."
            className={buttonClass}
          />
        </div>
      )}

    </form>


    <p className="mt-3 text-center text-xs text-amber-400">
      Los cambios guardados no modifican las tasas
      publicadas hasta realizar una nueva publicacion.
    </p>

  </section>
)}

{canManage && !!routes?.length && (
  <section className="space-y-5 rounded-2xl border border-[#D4AF37]/40 bg-[#181818] p-5">

    <h2 className="text-xl font-bold text-[#D4AF37]">
      Publicacion de tasas del dia
    </h2>

    <div className="rounded-xl bg-[#242424] p-4">

      <p className="text-sm text-zinc-400">
        Ultima publicacion
      </p>

      <p className={`mt-2 text-xl font-bold ${
        publications.length
          ? 'text-green-400'
          : 'text-amber-400'
      }`}>
        {publications.length
          ? new Date(publications[0].published_at)
              .toLocaleString('es-PE', {
                timeZone: 'America/Lima',
              })
          : 'Pendiente de publicar'}
      </p>

    </div>

    <form action={publishRates.bind(null, id)}>
      <SubmitButton
        label="PUBLICAR TASAS DEL DIA"
        pendingLabel="Publicando tasas..."
        className={buttonClass}
      />
    </form>

    <p className="text-center text-xs text-zinc-400">
      Guarda primero todos los cambios.
      La publicacion utiliza las tasas guardadas
      y conserva una copia en el historial.
    </p>
{id === '4b3e0add-49d9-4657-9952-2ba6c3ee3c7a' &&
  publications.length > 0 && (
    <RatePosters
      key={publications[0].id}
      publishedAt={publications[0].published_at}
      rates={publications[0].rates as PublishedRate[]}
    />
)}
    <div className="border-t border-zinc-700 pt-4">

      <h3 className="mb-4 font-bold">
        Historial de publicaciones
      </h3>

      {!publications.length && (
        <p className="text-sm text-zinc-400">
          Todavia no hay publicaciones.
        </p>
      )}

      <div className="space-y-3">
        {publications.map((publication, index) => (

          <details
            key={publication.id}
            className="rounded-xl border border-zinc-700 bg-[#202020] p-4"
          >

            <summary className="cursor-pointer font-semibold">

              {new Date(publication.published_at)
                .toLocaleString('es-PE', {
                  timeZone: 'America/Lima',
                })}

              {index === 0 && (
                <span className="ml-3 text-xs text-green-400">
                  Ultima publicacion
                </span>
              )}

            </summary>

            <div className="mt-4 overflow-x-auto">

              <table className="w-full text-sm">

                <thead className="text-zinc-400">
                  <tr>
                    <th className="p-2 text-left">
                      Moneda
                    </th>
                    <th className="p-2">Standard</th>
                    <th className="p-2">Premium</th>
                  </tr>
                </thead>

                <tbody>
                  {(publication.rates as PublishedRate[])
                    .map((rate) => (

                    <tr
                      key={rate.route_id}
                      className="border-b border-zinc-700"
                    >

                      <td className="p-2">
                        {rate.payment_channel === 'paypal'
                          ? 'PayPal'
                          : `${rate.country_code} - ${rate.currency_code}`}
                      </td>

                      <td className="p-2 text-center font-bold">
                        {format(rate.standard_rate)}
                      </td>

                      <td className="p-2 text-center font-bold text-[#D4AF37]">
                        {format(rate.premium_rate)}
                      </td>

                    </tr>
                  ))}
                </tbody>

              </table>

            </div>

          </details>
        ))}
      </div>

      <p className="mt-3 text-xs text-zinc-500">
        Se muestran las 10 publicaciones mas recientes.
      </p>

    </div>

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
