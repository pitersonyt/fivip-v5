'use client'

import { useEffect, useState } from 'react'

type Rate = {
  country_code: string
  currency_code: string
  payment_channel: string
  standard_rate: number | string
}

type Props = {
  publishedAt: string
  rates: Rate[]
}

type Posters = { fivip: string; agentes: string; date: string }

const columns = [
  ['PE:PEN:general', 'US:USD:general', 'MX:MXN:general',
    'ZZ:USD:paypal', 'AR:ARS:general', 'CO:COP:general'],
  ['CL:CLP:general', 'EU:EUR:general', 'CR:CRC:general',
    'EC:USD:general', 'PA:USD:general', 'ZZ:USDT:general'],
]

function getValues(rates: Rate[]) {
  if (!Array.isArray(rates) || rates.length !== 12) {
    throw new Error('La publicacion debe contener las 12 monedas.')
  }
  const values = new Map<string, string>()
  for (const rate of rates) {
    const key = `${rate.country_code}:${rate.currency_code}:${rate.payment_channel}`
    const value = Number(rate.standard_rate)
    if (values.has(key) || !Number.isFinite(value) || value <= 0) {
      throw new Error('Hay una tasa publicada duplicada o invalida.')
    }
    values.set(key, value.toFixed(8).replace(/\.?0+$/, ''))
  }
  return columns.map(column => column.map(key => {
    const value = values.get(key)
    if (!value) throw new Error('Falta una moneda en la publicacion.')
    return value
  }))
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error(`No se pudo cargar ${src}`))
    image.src = src
  })
}

function centered(ctx: CanvasRenderingContext2D, text: string,
  x: number, y: number, size: number, color: string, width: number,
  weight = 900) {
  ctx.save()
  ctx.fillStyle = color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  const font = (n: number) => `${weight} ${n}px "Arial Black", Arial, sans-serif`
  ctx.font = font(size)
  while (ctx.measureText(text).width > width && size > 12) {
    ctx.font = font(--size)
  }
  const m = ctx.measureText(text)
  const baseline = y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2
  ctx.fillText(text, x, baseline, width)
  ctx.restore()
}

async function renderPoster(kind: 'fivip' | 'agentes', values: string[][], date: string) {
  const gold = kind === 'fivip'
  const image = await loadImage(`/${kind}-tasas-base.png`)
  const height = gold ? 1536 : 1535
  if (image.naturalWidth !== 1024 || image.naturalHeight !== height) {
    throw new Error('Las dimensiones de la plantilla no coinciden.')
  }
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('El navegador no permite generar la imagen.')
  ctx.drawImage(image, 0, 0)

  const ys = gold ? [521, 628, 739, 852, 965, 1078]
    : [500, 617, 736, 854, 974, 1094]
  const xs = gold ? [403, 886] : [399, 895]
  for (let col = 0; col < 2; col++) {
    for (let row = 0; row < 6; row++) {
      centered(ctx, values[col][row], xs[col], ys[row], 57,
        gold ? '#101010' : '#FFFFFF', gold ? 166 : 175)
    }
  }
  centered(ctx, date, gold ? 850 : 879, gold ? 91 : 73,
    gold ? 40 : 37, '#FFFFFF', gold ? 224 : 218, 700)
  if (gold) {
    centered(ctx, '+51 903 471 428', 573, 1368, 64, '#FFFFFF', 570)
  }
  return canvas.toDataURL('image/png')
}


export default function RatePosters({
  publishedAt,
  rates,
  agentOnly = false,
}: Props & { agentOnly?: boolean }) {

  const [posters, setPosters] =
    useState<Posters | null>(null)

  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)

  const kinds: ('fivip' | 'agentes')[] =
    agentOnly ? ['agentes'] : ['fivip', 'agentes']

  useEffect(() => {

    let active = true

    setPosters(null)
    setError('')

    async function generate() {

      try {

        const values = getValues(rates)

        const date = new Intl.DateTimeFormat('en-GB', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          timeZone: 'America/Lima',
        }).format(new Date(publishedAt))

        const [fivip, agentes] = await Promise.all([

          agentOnly
            ? Promise.resolve('')
            : renderPoster('fivip', values, date),

          renderPoster('agentes', values, date),

        ])

        if (active) {
          setPosters({ fivip, agentes, date })
        }

      } catch (e) {

        if (active) {
          setError(
            e instanceof Error
              ? e.message
              : 'Error generando imagenes.'
          )
        }

      }
    }

    void generate()

    return () => {
      active = false
    }

  }, [publishedAt, rates, retry, agentOnly])

  return (

    <section className="space-y-4 border-t border-zinc-700 pt-5">

      <h3 className="text-lg font-bold text-[#D4AF37]">
        {agentOnly
          ? 'Imagen de tasas para tus clientes'
          : 'Imagenes de tasas publicadas'}
      </h3>

      <p className="text-xs text-zinc-400">
        Tasas STANDARD de la ultima publicacion.
      </p>

      {error ? (

        <div role="alert"
          className="rounded-xl border border-red-700 p-3 text-sm text-red-400">

          {error}

          <button
            type="button"
            onClick={() => setRetry(n => n + 1)}
            className="ml-3 underline">

            Reintentar

          </button>

        </div>

      ) : !posters ? (

        <p role="status" className="text-sm text-zinc-400">
          Generando imagenes...
        </p>

      ) : (

        <div className={
          agentOnly
            ? 'mx-auto max-w-md'
            : 'grid gap-4 sm:grid-cols-2'
        }>

          {kinds.map(kind => (

            <div key={kind}
              className="space-y-3 rounded-xl border border-zinc-700 p-3">

              <img
                src={posters[kind]}
                alt={`Tasas ${kind.toUpperCase()} del ${posters.date}`}
                className="mx-auto h-auto w-full max-w-xs rounded-lg"
              />

              <a
                href={posters[kind]}
                download={`${kind.toUpperCase()}-Tasas-${posters.date.replaceAll('/', '-')}.png`}
                className="block rounded-xl bg-[#D4AF37] p-3 text-center text-sm font-bold text-black">

                DESCARGAR IMAGEN {kind.toUpperCase()}

              </a>

            </div>

          ))}

        </div>

      )}

    </section>

  )
}
