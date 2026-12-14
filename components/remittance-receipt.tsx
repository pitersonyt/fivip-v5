
'use client'

import { useEffect, useState } from 'react'

type Props = {
  id: string
  amount: string
  route: string
  method: string
  reference: string
  date: string
}

export default function RemittanceReceipt({
  id,
  amount,
  route,
  method,
  reference,
  date,
}: Props) {

  const [image, setImage] = useState('')
  const [copied, setCopied] = useState(false)

  const message = [

    '🟢 FIVIP PRO',
    'COMPROBANTE DE ENVIO',
    '',
    '✅ Envio registrado como completado',
    '',
    `Importe enviado: ${amount}`,
    `Ruta: ${route}`,
    `Metodo: ${method}`,
    `Fecha: ${date}`,
    `Referencia: ${reference}`,
    `Operacion: ${id}`,
    '',
    'Gracias por confiar en FIVIP.',
    'Comprobante interno de FIVIP.',
    'No emitido por una entidad bancaria.',

  ].join('\n')


  useEffect(() => {

    const canvas = document.createElement('canvas')

    canvas.width = 1080

    const ctx = canvas.getContext('2d')

    if (!ctx) return


    const fields = [

      ['RUTA', route],

      ['METODO DE ENVIO', method],

      ['FECHA DE ENVIO - LIMA', date],

      ['REFERENCIA DE TRANSFERENCIA', reference],

      ['CODIGO DE OPERACION', id],

    ]


    function wrap(value: string, width: number) {

      const lines: string[] = []

      let line = ''

      for (const char of value) {

        if (
          line &&
          ctx!.measureText(line + char).width > width
        ) {

          lines.push(line)

          line = char

        } else {

          line += char

        }

      }

      if (line) lines.push(line)

      return lines.length ? lines : ['—']

    }


    ctx.font = 'bold 34px Arial'

    const rows = fields.map(([label, value]) => ({

      label,

      lines: wrap(value, 860),

    }))


    const rowsHeight = rows.reduce(

      (height, row) =>
        height + 78 + row.lines.length * 44,

      0

    )


    canvas.height = 850 + rowsHeight


    const w = canvas.width

    const h = canvas.height


    // FONDO FIVIP

    ctx.fillStyle = '#101010'

    ctx.fillRect(0, 0, w, h)


    ctx.strokeStyle = '#D4AF37'

    ctx.lineWidth = 3

    ctx.strokeRect(28, 28, w - 56, h - 56)


    ctx.textAlign = 'center'


    // IDENTIDAD FIVIP

    ctx.beginPath()

    ctx.arc(540, 145, 65, 0, Math.PI * 2)

    ctx.strokeStyle = '#D4AF37'

    ctx.lineWidth = 3

    ctx.stroke()


    ctx.fillStyle = '#D4AF37'

    ctx.font = 'bold 50px Arial'

    ctx.fillText('FV', 540, 162)


    ctx.font = 'bold 52px Arial'

    ctx.fillText('FIVIP PRO', 540, 278)


    ctx.font = '25px Arial'

    ctx.fillStyle = '#D4AF37'

    ctx.fillText('REMESAS INTERNACIONALES', 540, 325)


    // ESTADO

    ctx.fillStyle = '#173C28'

    ctx.fillRect(90, 370, 900, 82)

    ctx.fillStyle = '#4ADE80'

    ctx.font = 'bold 34px Arial'

    ctx.fillText('ENVIO COMPLETADO', 540, 423)


    // IMPORTE PRINCIPAL

    ctx.fillStyle = '#A1A1AA'

    ctx.font = '29px Arial'

    ctx.fillText('IMPORTE ENVIADO', 540, 518)


    ctx.fillStyle = '#D4AF37'

    let fontSize = 78

    ctx.font = `bold ${fontSize}px Arial`

    while (
      ctx.measureText(amount).width > 900 &&
      fontSize > 30
    ) {

      fontSize -= 2

      ctx.font = `bold ${fontSize}px Arial`

    }

    ctx.fillText(amount, 540, 610)


    ctx.strokeStyle = '#444444'

    ctx.lineWidth = 2

    ctx.beginPath()

    ctx.moveTo(90, 662)

    ctx.lineTo(990, 662)

    ctx.stroke()


    // DATOS DE OPERACION

    let y = 720

    ctx.textAlign = 'left'


    for (const row of rows) {

      ctx.fillStyle = '#A1A1AA'

      ctx.font = '24px Arial'

      ctx.fillText(row.label, 100, y)


      y += 42

      ctx.fillStyle = '#FFFFFF'

      ctx.font = 'bold 34px Arial'


      for (const line of row.lines) {

        ctx.fillText(line, 100, y)

        y += 44

      }


      y += 36

    }


    // PIE DEL COMPROBANTE

    ctx.textAlign = 'center'

    ctx.fillStyle = '#D4AF37'

    ctx.font = 'bold 30px Arial'

    ctx.fillText(
      'Gracias por confiar en FIVIP',
      540,
      h - 105
    )

    ctx.fillStyle = '#A1A1AA'

    ctx.font = '23px Arial'

    ctx.fillText(
      'Comprobante interno. No emitido por un banco.',
      540,
      h - 63
    )


    setImage(canvas.toDataURL('image/png'))

  }, [id, amount, route, method, reference, date])


  async function copyMessage() {

    try {

      await navigator.clipboard.writeText(message)

      setCopied(true)

    } catch {

      setCopied(false)

      window.alert(
        'No se pudo copiar. Usa el boton de WhatsApp.'
      )

    }

  }


  function printReceipt() {

    if (!image) return

    const popup = window.open(
      '',
      '_blank',
      'width=750,height=950'
    )

    if (!popup) {

      window.alert(
        'Permite las ventanas emergentes para imprimir.'
      )

      return

    }


    const doc = popup.document

    doc.title = 'Comprobante FIVIP'


    const style = doc.createElement('style')

    style.textContent = `

      @page {
        size: A4 portrait;
        margin: 10mm;
      }

      body {
        margin: 0;
        text-align: center;
      }

      img {
        display: block;
        width: auto;
        height: auto;
        max-width: 100%;
        max-height: 275mm;
        margin: auto;
      }

    `

    doc.head.appendChild(style)


    const img = doc.createElement('img')

    img.alt = 'Comprobante FIVIP'

    img.onload = () => {

      popup.focus()

      popup.print()

    }

    doc.body.appendChild(img)

    img.src = image

  }


  const whatsappUrl =

    `https://wa.me/?text=${encodeURIComponent(message)}`


  return (

    <div className="mx-auto max-w-xl space-y-4">

      {image ? (

        <img
          src={image}
          alt={`Comprobante FIVIP: ${amount}`}
          className="w-full rounded-xl border border-[#D4AF37]/30"
        />

      ) : (

        <p className="p-8 text-center text-zinc-400">

          Generando comprobante...

        </p>

      )}


      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">

        {image && (

          <a
            href={image}
            download={`FIVIP-${id}.png`}
            className="rounded-xl bg-[#D4AF37] p-4 text-center text-sm font-bold text-black"
          >

            DESCARGAR IMAGEN

          </a>

        )}


        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-xl bg-green-700 p-4 text-center text-sm font-bold text-white"
        >

          COMPARTIR POR WHATSAPP

        </a>


        <button
          type="button"
          onClick={printReceipt}
          disabled={!image}
          className="rounded-xl border border-[#D4AF37]/50 p-4 text-sm font-bold text-[#D4AF37] disabled:opacity-50"
        >

          IMPRIMIR / GUARDAR PDF

        </button>


        <button
          type="button"
          onClick={copyMessage}
          className="rounded-xl border border-zinc-700 p-4 text-sm font-bold text-white"
        >

          {copied
            ? 'MENSAJE COPIADO'
            : 'COPIAR MENSAJE'}

        </button>

      </div>


      <p className="text-center text-xs text-zinc-400">

        Puedes descargar la imagen y adjuntarla
        directamente al chat de tu cliente en WhatsApp.

      </p>

    </div>

  )

}
