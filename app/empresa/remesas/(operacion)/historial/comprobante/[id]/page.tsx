
import { redirect, notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import RemittanceReceipt from '@/components/remittance-receipt'

const COMPANY_ID =
  '4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'

const PATH = '/empresa/remesas/historial'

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


function routeName(
  country: string,
  currency: string,
  channel?: string
) {

  if (channel?.toLowerCase() === 'paypal') {
    return 'PayPal'
  }

  if (channel?.toLowerCase() === 'zelle') {
    return 'Zelle'
  }

  if (currency === 'USDT') return 'USDT'

  return countries[country] ?? country

}


export default async function ReceiptPage({

  params,

}: {

  params: Promise<{ id: string }>

}) {

  const { id } = await params

  const supabase = await createClient()


  if (!supabase) {

    throw new Error('Servicio no disponible')

  }


  const {

    data: { user },

    error: userError,

  } = await supabase.auth.getUser()


  if (!user || userError) redirect('/login')


  const { data: admin, error: adminError } =
    await supabase.rpc('fivip_can_manage_company', { p_company_id: COMPANY_ID })


  if (adminError || admin !== true) {

    redirect('/login')

  }


  // VALIDAR IDENTIFICADOR

  if (

    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
      .test(id)

  ) notFound()


  // CONSULTAR REMESA REAL

  const { data: r, error } = await supabase

    .from('fivip_remittances')

    .select('*')

    .eq('company_id', COMPANY_ID)

    .eq('id', id)

    .maybeSingle()


  if (error) {

    throw new Error(
      'No se pudo consultar la remesa'
    )

  }


  if (!r) notFound()


  // IMPEDIR COMPROBANTES DE OPERACIONES
  // PENDIENTES, ANULADAS O DEVUELTAS

  if (

    r.registration_version !== 2 ||

    r.status !== 'completed' ||

    !r.completed_at ||

    r.voided_at ||

    r.refunded_at

  ) {

    redirect(`${PATH}/gestion/${id}`)

  }


  // COMPROBAR SALIDA BANCARIA

  const { data: movement, error: movementError } =
    await supabase

      .from('fivip_bank_movements')

      .select('amount,currency_code,account_id,channel_id')

      .eq('company_id', COMPANY_ID)

      .eq('remittance_id', id)

      .eq('movement_type', 'remittance_payout')

      .maybeSingle()


  if (

    movementError ||

    !movement ||

    movement.account_id !== r.send_account_id ||

    movement.channel_id !== r.destination_channel_id ||

    movement.currency_code !==
      r.destination_currency_code ||

    !Number.isFinite(Number(r.destination_amount)) ||

    Number(r.destination_amount) <= 0 ||

    Number(movement.amount) !==
      -Number(r.destination_amount)

  ) {

    throw new Error(

      'La salida bancaria requiere revision. No se puede generar el comprobante.'

    )

  }


  const currency = r.destination_currency_code

  const digits = ['CLP', 'COP'].includes(currency)

    ? 0 : 2


  const amount =

    `${Number(r.destination_amount).toLocaleString(

      'es-PE',

      {

        minimumFractionDigits: digits,

        maximumFractionDigits: 8,

      }

    )} ${currency}`


  const origin = routeName(

    r.country_code,

    r.currency_code,

    r.payment_channel

  )


  const destination = routeName(

    r.destination_country_code,

    currency,

    r.send_account_snapshot?.method_name

  )


  const date = new Date(r.completed_at)

    .toLocaleString('es-PE', {

      timeZone: 'America/Lima',

      day: '2-digit',

      month: '2-digit',

      year: 'numeric',

      hour: '2-digit',

      minute: '2-digit',

      hour12: true,

    })


  return (

    <div className="space-y-5">

      <a
        href={`${PATH}/gestion/${id}`}
        className="text-sm font-bold text-[#D4AF37]"
      >

        ← VOLVER A LA OPERACION

      </a>


      <header className="text-center">

        <p className="text-xs font-bold tracking-widest text-[#D4AF37]">

          FIVIP PRO V6

        </p>

        <h1 className="mt-2 text-2xl font-bold">

          Comprobante de envio

        </h1>

      </header>


      <RemittanceReceipt

        id={r.id}

        amount={amount}

        route={`${origin} → ${destination}`}

        method={
          r.destination_method
            ?? 'Transferencia'
        }

        reference={
          r.payout_reference
            ?? 'Sin referencia registrada'
        }

        date={date}

      />

    </div>

  )

}
