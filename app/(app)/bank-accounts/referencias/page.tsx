
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { SubmitButton } from '@/components/ui/submit-button'
import { ArrowLeft, ArrowLeftRight, LockKeyhole } from 'lucide-react'

const COMPANY_ID =
  '4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'

const PATH = '/bank-accounts/referencias'

const countries: Record<string, string> = {
  PE: '🇵🇪 Peru',
  CL: '🇨🇱 Chile',
  VE: '🇻🇪 Venezuela',
  CO: '🇨🇴 Colombia',
  US: '🇺🇸 Estados Unidos',
  EU: '🇪🇺 Europa',
  AR: '🇦🇷 Argentina',
  MX: '🇲🇽 Mexico',
  CR: '🇨🇷 Costa Rica',
  EC: '🇪🇨 Ecuador',
  PA: '🇵🇦 Panama',
  ZZ: 'Internacional',
}

type PublishedRate = {
  country_code: string
  currency_code: string
  payment_channel: string
  reference_per_usdt: number | string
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

async function saveReferences(
  channelId: string,
  form: FormData
) {
  'use server'

  const supabase = await requireAdmin()

  function read(name: string) {

    const raw = String(
      form.get(name) ?? ''
    ).trim()

    if (!raw) return null

    const value = Number(raw)

    if (
      !/^\d+(\.\d{1,8})?$/.test(raw) ||
      !Number.isFinite(value) ||
      value < 0.00000001 ||
      value > 100000000000
    ) {
      redirect(`${PATH}?resultado=invalido`)
    }

    return value
  }

  const receive = read('receive_reference')
  const send = read('send_reference')

  const { data, error } = await supabase.rpc(
    'fivip_save_channel_references',
    {
      p_channel_id: channelId,
      p_receive_reference: receive,
      p_send_reference: send,
    }
  )

  if (error || !data) {
    redirect(`${PATH}?resultado=error`)
  }

  redirect(`${PATH}?resultado=guardado`)
}


async function saveChannelStatus(
  channelId: string,
  form: FormData
) {
  'use server'

  const supabase = await requireAdmin()

  const { data, error } = await supabase.rpc(
    'fivip_set_channel_status',
    {
      p_channel_id: channelId,

      p_receive_enabled:
        form.get('receive_enabled') === 'on',

      p_send_enabled:
        form.get('send_enabled') === 'on',
    }
  )

  if (error || !data) {

    const message = error?.message ?? ''

    if (message.includes('referencia de recepcion')) {
      redirect(`${PATH}?resultado=falta_referencia`)
    }

    if (message.includes('costo de envio')) {
      redirect(`${PATH}?resultado=falta_costo`)
    }

    if (message.includes('cuenta activa para recibir')) {
      redirect(`${PATH}?resultado=falta_cuenta_recibir`)
    }

    if (message.includes('cuenta activa para enviar')) {
      redirect(`${PATH}?resultado=falta_cuenta_enviar`)
    }

    redirect(`${PATH}?resultado=error`)
  }

  redirect(`${PATH}?resultado=guardado`)
}

const field =
  'w-full rounded-xl border border-zinc-700 bg-[#101010] px-3 py-3 text-white'


export default async function ReferencesPage({
  searchParams,
}: {
  searchParams: Promise<{ resultado?: string }>
}) {

  const { resultado } = await searchParams

  const supabase = await requireAdmin()

  const [channelsResult, publicationResult] =
    await Promise.all([

      supabase
        .from('fivip_remittance_channels')
        .select('*')
        .eq('company_id', COMPANY_ID)
        .order('country_code'),

      supabase
        .from('fivip_fx_publications')
        .select('published_at,ves_per_usdt,rates')
        .eq('company_id', COMPANY_ID)
        .order('published_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(1)
        .maybeSingle(),

    ])

  if (
    channelsResult.error ||
    publicationResult.error
  ) {
    throw new Error('No se pudieron cargar las referencias')
  }

  const channels = channelsResult.data ?? []

  const publication = publicationResult.data

  const rates =
    (publication?.rates ?? []) as PublishedRate[]


const messages: Record<string, string> = {

  guardado:
    'Configuracion guardada correctamente.',

  invalido:
    'Revisa los valores ingresados.',

  falta_referencia:
    'Primero configura la referencia de recepcion.',

  falta_costo:
    'Primero configura el costo de envio.',

  falta_cuenta_recibir:
    'Necesitas una cuenta bancaria activa para recibir dinero.',

  falta_cuenta_enviar:
    'Necesitas una cuenta bancaria activa para enviar dinero.',

  error:
    'No se pudo guardar. Revisa la configuracion.',

}

    guardado: 'Referencias guardadas correctamente.',
    invalido: 'Revisa los valores ingresados.',
    error: 'No se pudo guardar. Revisa las referencias y el estado del canal.',
  }

  return (

    <div className="space-y-6">

      <header className="flex flex-wrap items-center justify-between gap-4">

        <div>

          <p className="flex items-center gap-2 text-xs font-bold text-[#D4AF37]">

            <LockKeyhole className="h-4 w-4" />

            EXCLUSIVO SUPER ADMIN

          </p>

          <h1 className="mt-2 text-2xl font-bold">

            Referencias internacionales

          </h1>

          <p className="mt-2 text-sm text-zinc-400">

            Configura el costo de cada moneda por USDT.

          </p>

        </div>

        <a
          href="/bank-accounts"
          className="flex items-center gap-2 rounded-xl border border-zinc-700 px-4 py-3 text-sm"
        >

          <ArrowLeft className="h-4 w-4" />

          Volver a cuentas

        </a>

      </header>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">

        <div className="rounded-xl border border-zinc-800 bg-[#181818] p-4">

          <p className="text-xs text-zinc-400">
            Canales disponibles
          </p>

          <p className="mt-2 text-3xl font-bold text-[#D4AF37]">
            {channels.length}
          </p>

        </div>

        <div className="rounded-xl border border-zinc-800 bg-[#181818] p-4">

          <p className="text-xs text-zinc-400">
            Referencia VES / USDT
          </p>

          <p className="mt-2 text-3xl font-bold text-[#D4AF37]">
            {publication?.ves_per_usdt ?? 'Pendiente'}
          </p>

        </div>

        <div className="rounded-xl border border-zinc-800 bg-[#181818] p-4">

          <p className="text-xs text-zinc-400">
            Ultima publicacion
          </p>

          <p className="mt-2 text-sm font-bold">

            {publication
              ? new Date(publication.published_at)
                  .toLocaleString('es-PE', {
                    timeZone: 'America/Lima',
                  })
              : 'Sin publicacion'}

          </p>

        </div>

      </section>

      {resultado && messages[resultado] && (

        <div role="status"
          className={`rounded-xl border p-4 ${
            resultado === 'guardado'
              ? 'border-green-700 text-green-400'
              : 'border-red-700 text-red-400'
          }`}
        >

          {messages[resultado]}

        </div>

      )}

      <section className="rounded-xl border border-[#D4AF37]/30 bg-[#181818] p-4 text-sm text-zinc-300">

        Todas las referencias representan unidades
        de moneda por 1 USDT.

        Los costos de recepcion y envio pueden ser
        diferentes.

        Estos valores son internos y no se muestran
        a los agentes.

      </section>

      <div className="grid gap-4 lg:grid-cols-2">

        {channels.map(channel => {

          const isVES =
            channel.reference_source === 'published_ves'

          const isManual =
            channel.reference_source === 'manual'

          const published = rates.find(rate =>

            rate.country_code === channel.country_code

            && rate.currency_code === channel.currency_code

            && rate.payment_channel === channel.channel_code

          )

          const reference = isVES

            ? publication?.ves_per_usdt

            : published?.reference_per_usdt

          const name =

            channel.channel_code === 'zelle'
              ? '🇺🇸 Estados Unidos - Zelle'

              : channel.channel_code === 'paypal'
                ? 'PayPal'

                : `${
                    countries[channel.country_code]
                      ?? channel.country_code
                  } - ${channel.currency_code}`

          return (

            <article
              key={channel.id}
              className="space-y-4 rounded-2xl border border-zinc-800 bg-[#181818] p-5"
            >

              <div className="flex items-center gap-3">

                <ArrowLeftRight className="h-6 w-6 text-[#D4AF37]" />

                <h2 className="font-bold">
                  {name}
                </h2>

              </div>

              <div className="rounded-xl bg-[#242424] p-4">

                <p className="text-xs text-zinc-400">

                  {isManual
                    ? 'Referencia manual independiente'
                    : 'Referencia de la ultima publicacion'}

                </p>

                <p className="mt-2 text-2xl font-bold text-[#D4AF37]">

                  {reference ?? 'Sin referencia'}

                </p>

                <p className="text-xs text-zinc-400">
                  {channel.currency_code} por USDT
                </p>

              </div>

              {isVES ? (

                <div className="space-y-3">

                  <p className="text-sm text-zinc-400">

                    La referencia de bolivares se
                    administra desde tasas de cambio.

                  </p>

                  <a
                    href={`/empresa/tasas/${COMPANY_ID}`}
                    className="block rounded-xl border border-[#D4AF37]/50 p-3 text-center font-bold text-[#D4AF37]"
                  >

                    IR A TASAS DE CAMBIO

                  </a>

                </div>

              ) : (

                <form
                  action={saveReferences.bind(
                    null,
                    channel.id
                  )}
                  className="space-y-4"
                >

                  <label className="block space-y-2">

                    <span className="text-sm">
                      Referencia al recibir dinero
                    </span>

                    <input
                      name="receive_reference"
                      type="number"
                      min="0.00000001"
                      max="100000000000"
                      step="0.00000001"
                      defaultValue={
                        channel.receive_reference_per_usdt ?? ''
                      }
                      placeholder={
                        isManual
                          ? 'Configurar referencia'
                          : `Publicada: ${reference ?? 'Pendiente'}`
                      }
                      className={field}
                    />

                  </label>

                  <label className="block space-y-2">

                    <span className="text-sm">
                      Referencia al enviar dinero
                    </span>

                    <input
                      name="send_reference"
                      type="number"
                      min="0.00000001"
                      max="100000000000"
                      step="0.00000001"
                      defaultValue={
                        channel.send_reference_per_usdt ?? ''
                      }
                      placeholder="Configurar costo confirmado"
                      className={field}
                    />

                  </label>

                  <p className="text-xs text-zinc-400">

                    {isManual

                      ? 'Este canal necesita referencias propias.'

                      : 'Si dejas la recepcion vacia, se usa la referencia publicada. Confirma el costo de envio antes de habilitar el canal.'}

                  </p>

                  <SubmitButton

                    label="GUARDAR REFERENCIAS"

                    pendingLabel="Guardando..."

                    className="w-full rounded-xl bg-[#D4AF37] p-3 text-sm font-bold text-black"

                  />

                </form>

              )}

   
<form
  action={saveChannelStatus.bind(
    null,
    channel.id
  )}
  className="space-y-3 border-t border-zinc-800 pt-4"
>

  <p className="text-sm font-bold text-[#D4AF37]">
    Disponibilidad del canal
  </p>

  <label className="flex cursor-pointer items-center gap-3 rounded-xl bg-[#242424] p-3">

    <input
      type="checkbox"
      name="receive_enabled"
      defaultChecked={channel.receive_enabled}
      className="h-4 w-4 accent-[#D4AF37]"
    />

    <span className="flex-1 text-sm">
      Recibir dinero
    </span>

    <span className={`text-xs ${
      channel.receive_enabled
        ? 'text-green-400'
        : 'text-zinc-500'
    }`}>

      {channel.receive_enabled
        ? 'Habilitado'
        : 'Deshabilitado'}

    </span>

  </label>

  <label className="flex cursor-pointer items-center gap-3 rounded-xl bg-[#242424] p-3">

    <input
      type="checkbox"
      name="send_enabled"
      defaultChecked={channel.send_enabled}
      className="h-4 w-4 accent-[#D4AF37]"
    />

    <span className="flex-1 text-sm">
      Enviar dinero
    </span>

    <span className={`text-xs ${
      channel.send_enabled
        ? 'text-green-400'
        : 'text-zinc-500'
    }`}>

      {channel.send_enabled
        ? 'Habilitado'
        : 'Deshabilitado'}

    </span>

  </label>

  <SubmitButton
    label="GUARDAR DISPONIBILIDAD"
    pendingLabel="Actualizando canal..."
    className="w-full rounded-xl border border-[#D4AF37]/50 p-3 text-sm font-bold text-[#D4AF37]"
  />

</form>


            </article>

          )

        })}

      </div>

    </div>

  )
}
