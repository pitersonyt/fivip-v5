
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export async function GET() {
  const supabase = await createClient()

  if (!supabase) {
    return NextResponse.json(
      { error: 'Supabase no configurado' },
      { status: 503 }
    )
  }

  const { data: { user }, error: userError } =
    await supabase.auth.getUser()

  if (!user || userError) {
    return NextResponse.json(
      { error: 'Sesion requerida' },
      { status: 401 }
    )
  }

  const { data: isAdmin, error: adminError } =
    await supabase.rpc('fivip_is_super_admin')

  if (adminError || isAdmin !== true) {
    return NextResponse.json(
      { error: 'Acceso no autorizado' },
      { status: 403 }
    )
  }

  try {
    const url = new URL(
      'https://www.binance.com/bapi/c2c/v1/public/c2c/agent/quote-price'
    )

    url.searchParams.set('fiat', 'PEN')
    url.searchParams.set('asset', 'USDT')
    url.searchParams.set('tradeType', 'BUY')

    const response = await fetch(url.toString(), {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(10000),
    })

    if (!response.ok) {
      return NextResponse.json(
        {
          conectado: false,
          proveedor: 'Binance P2P',
          codigo_http: response.status,
        },
        { status: 502 }
      )
    }

    const result = await response.json()

    return NextResponse.json(
      {
        respuesta_recibida: true,
        proveedor: 'Binance P2P',
        moneda: 'PEN',
        activo: 'USDT',
        operacion: 'BUY',
        consultado_en: new Date().toISOString(),
        respuesta: result,
      },
      {
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    )
  } catch {
    return NextResponse.json(
      {
        conectado: false,
        error: 'No se pudo consultar Binance P2P',
      },
      { status: 502 }
    )
  }
}
