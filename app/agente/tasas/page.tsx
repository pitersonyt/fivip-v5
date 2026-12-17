
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { BrandLogo } from '@/components/brand-logo'
import RatePosters from '@/components/rate-posters'
import AgentRemittanceForm from '@/components/agent-remittance-form'
import { ArrowLeft, LockKeyhole } from 'lucide-react'

const currencies = [
  ['PE:PEN:general', '🇵🇪 PEN'],
  ['CL:CLP:general', '🇨🇱 CLP'],
  ['US:USD:general', '🇺🇸 USD'],
  ['EU:EUR:general', '🇪🇺 EUR'],
  ['MX:MXN:general', '🇲🇽 MXN'],
  ['CR:CRC:general', '🇨🇷 CRC'],
  ['ZZ:USD:paypal', 'PayPal'],
  ['EC:USD:general', '🇪🇨 ECUADOR'],
  ['AR:ARS:general', '🇦🇷 ARS'],
  ['PA:USD:general', '🇵🇦 PANAMA'],
  ['CO:COP:general', '🇨🇴 COP'],
  ['ZZ:USDT:general', 'USDT'],
]

type Rate = {
  publication_id: string
  published_at: string
  country_code: string
  currency_code: string
  payment_channel: string
  standard_rate: number | string
}

export default async function AgentRatesPage() {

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

  const { data: access, error: accessError } =
    await supabase.rpc('fivip_my_agent_access')

  if (accessError) {
    throw new Error('No se pudieron verificar los permisos')
  }

  const agent = access?.[0]

  if (!agent || agent.agent_status !== 'active') {
    redirect('/agente')
  }

  const { data, error } = await supabase.rpc(
    'fivip_agent_published_rates'
  )

  if (error) {
    throw new Error('No se pudieron cargar las tasas')
  }

  const {data:channels,error:channelsError}=await supabase.rpc('fivip_agent_international_channels')
  if(channelsError)throw Error('No se pudieron cargar las rutas internacionales')
  const rates = (data ?? []) as Rate[]

  const publication = rates[0]

  const byCurrency = new Map(
    rates.map(rate => [
      `${rate.country_code}:${rate.currency_code}:${rate.payment_channel}`,
      rate,
    ])
  )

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

        <section className="rounded-xl border border-[#D4AF37]/40 bg-[#181818] p-5">

          <p className="flex items-center gap-2 text-sm text-[#D4AF37]">
            <LockKeyhole className="h-4 w-4" />
            ACCESO PRIVADO DE AGENTES
          </p>

          <h1 className="mt-3 text-2xl font-bold">
            Tasas del dia
          </h1>

          <p className="mt-2 text-sm text-zinc-400">

            {publication
              ? new Date(publication.published_at)
                  .toLocaleString('es-PE', {
                    timeZone: 'America/Lima',
                  })
              : 'Pendiente de publicacion'}

          </p>

          <div className="mt-4 flex items-center justify-between rounded-xl bg-[#242424] p-4">

            <div>
              <p className="text-xs text-zinc-400">
                Tu modalidad
              </p>
              <p className="font-bold text-[#D4AF37]">
                STANDARD
              </p>
            </div>

            <div className="text-right">
              <p className="text-xs text-zinc-400">
                Tu comision
              </p>
              <p className="text-2xl font-bold text-green-400">
                {agent.commission_pct == null
                  ? 'Pendiente'
                  : `${Number(agent.commission_pct)}%`}
              </p>
            </div>

          </div>

        </section>

        <section className="rounded-xl border border-[#D4AF37]/40 bg-[#181818] p-4"><AgentRemittanceForm channels={channels??[]} quoteOnly/></section>
        <h2 className="font-bold text-[#D4AF37]">Tasas publicadas hacia Venezuela</h2>
        {!publication ? (

          <p className="rounded-xl border border-zinc-800 p-5 text-zinc-400">
            Todavia no hay tasas disponibles.
          </p>

        ) : (

          <>

            <section className="grid grid-cols-2 gap-3">

              {currencies.map(([key, label]) => {

                const rate = byCurrency.get(key)

                return (

                  <div key={key}
                    className="rounded-xl border border-zinc-800 bg-[#181818] p-4">

                    <p className="text-sm text-zinc-400">
                      {label}
                    </p>

                    <p className="mt-2 text-2xl font-bold text-[#D4AF37]">

                      {rate
                        ? Number(rate.standard_rate)
                            .toFixed(8)
                            .replace(/\.?0+$/, '')
                        : 'No disponible'}

                    </p>

                    <p className="text-xs text-zinc-500">
                      Bolivares por unidad
                    </p>

                  </div>

                )
              })}

            </section>

            <div id="imagen"
              className="rounded-xl border border-zinc-800 bg-[#181818] p-4">

              <RatePosters
                key={publication.publication_id}
                publishedAt={publication.published_at}
                rates={rates}
                agentOnly
              />

            </div>

          </>

        )}

        <footer className="text-center text-xs text-[#D4AF37]">
          FIVIP PRO V6 - AGENTES
        </footer>

      </div>

    </main>
  )
}
