import {
  History,
  PlusCircle,
  MinusCircle,
  ChevronDown,
} from 'lucide-react'

import { createClient } from '@/lib/supabase/server'

export async function ClientPointsHistory() {
  const supabase = await createClient()

  if (!supabase) {
    return null
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (!user || userError) {
    return null
  }

  const { data, error } = await supabase
    .from('fp_test_movements')
    .select('id, movement_type, points, created_at')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(20)

  const movements = data ?? []

  const formatDate = (date: string) =>
    new Date(date).toLocaleString('es-PE', {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone: 'America/Lima',
    })

  return (
    <details className="mb-8 rounded-2xl border border-[#D4AF37]/30 bg-[#171717]">

      <summary className="flex cursor-pointer list-none items-center gap-3 p-4 text-[#D4AF37]">

        <History className="h-6 w-6 shrink-0" />

        <span className="flex-1 font-semibold">
          Mis movimientos
        </span>

        <ChevronDown className="h-5 w-5" />

      </summary>

      <div className="space-y-3 border-t border-zinc-800 p-4">

        {error ? (

          <p className="rounded-xl bg-red-950/40 p-4 text-sm text-red-400">
            No se pudo consultar tu historial.
            Intenta nuevamente.
          </p>

        ) : movements.length === 0 ? (

          <p className="py-5 text-center text-sm text-zinc-400">
            Todavía no tienes movimientos de FIVIP POINTS.
          </p>

        ) : (

          movements.map((movement) => {

            const isCredit =
              movement.movement_type === 'TEST_CREDIT'

            const isDebit =
              movement.movement_type === 'TEST_DEBIT'

            if (!isCredit && !isDebit) {
              return null
            }

            const Icon = isCredit
              ? PlusCircle
              : MinusCircle

            const color = isCredit
              ? 'text-green-400'
              : 'text-red-400'

            return (

              <article
                key={movement.id}
                className="flex items-start gap-3 rounded-xl border border-zinc-800 bg-[#202020] p-3"
              >

                <Icon
                  className={`mt-1 h-6 w-6 shrink-0 ${color}`}
                />

                <div className="min-w-0 flex-1">

                  <p className="text-sm font-semibold text-white">
                    {isCredit
                      ? 'Puntos recibidos'
                      : 'Puntos descontados'}
                  </p>

                  <p className="mt-1 text-xs text-zinc-400">
                    {formatDate(movement.created_at)}
                  </p>

                </div>

                <span
                  className={`shrink-0 text-sm font-bold ${color}`}
                >
                  {isCredit ? '+' : '-'}
                  {Number(movement.points).toLocaleString('es-PE')} FP
                </span>

              </article>

            )
          })

        )}

        {!error && movements.length > 0 && (
          <p className="text-center text-xs text-zinc-400">
            Mostrando los últimos {movements.length} movimientos.
          </p>
        )}

        <p className="text-center text-xs text-zinc-500">
          FIVIP POINTS de prueba sin valor monetario.
        </p>

      </div>

    </details>
  )
}
