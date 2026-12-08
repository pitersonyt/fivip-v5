
import {
  History,
  PlusCircle,
  MinusCircle,
} from 'lucide-react'

export type FivipPointMovement = {
  movement_type: string
  points: number
  reference: string
  description: string | null
  created_at?: string | null
}

export function FivipPointsHistory({
  movements,
  balance,
}: {
  movements: FivipPointMovement[]
  balance: number
}) {

  const totalCredits = movements.reduce(
    (total, movement) =>
      movement.movement_type === 'TEST_CREDIT'
        ? total + Number(movement.points)
        : total,
    0
  )

  const totalDebits = movements.reduce(
    (total, movement) =>
      movement.movement_type === 'TEST_DEBIT'
        ? total + Number(movement.points)
        : total,
    0
  )

  const formatPoints = (points: number) =>
    points.toLocaleString('es-PE')

  const formatDate = (date: string) =>
    new Intl.DateTimeFormat('es-PE', {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone: 'America/Lima',
    }).format(new Date(date))

  return (
    <div className="rounded-xl border bg-card p-4">

      <div className="mb-4 flex items-center gap-3">

        <History className="h-6 w-6 text-[#D4AF37]" />

        <div>
          <h3 className="font-bold">
            Historial FIVIP POINTS
          </h3>

          <p className="text-xs text-muted-foreground">
            Movimientos de prueba del cliente
          </p>
        </div>

      </div>

      <div className="mb-4 grid grid-cols-3 gap-2">

        <div className="rounded-lg border p-3">

          <p className="text-xs text-muted-foreground">
            Agregados
          </p>

          <p className="mt-2 break-words text-lg font-bold text-green-600">
            {formatPoints(totalCredits)} FP
          </p>

        </div>

        <div className="rounded-lg border p-3">

          <p className="text-xs text-muted-foreground">
            Descontados
          </p>

          <p className="mt-2 break-words text-lg font-bold text-red-600">
            {formatPoints(totalDebits)} FP
          </p>

        </div>

        <div className="rounded-lg border border-[#D4AF37]/30 bg-[#D4AF37]/10 p-3">

          <p className="text-xs text-muted-foreground">
            Saldo
          </p>

          <p className="mt-2 break-words text-lg font-bold text-[#D4AF37]">
            {formatPoints(balance)} FP
          </p>

        </div>

      </div>

      {movements.length === 0 ? (

        <div className="rounded-lg border border-dashed p-6 text-center">

          <History className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />

          <p className="text-sm text-muted-foreground">
            Este cliente todavia no tiene movimientos de FP.
          </p>

        </div>

      ) : (

        <div className="max-h-96 space-y-3 overflow-y-auto">

          {movements.map((movement) => {

            const isCredit =
              movement.movement_type === 'TEST_CREDIT'

            const Icon = isCredit
              ? PlusCircle
              : MinusCircle

            return (

              <div
                key={movement.reference}
                className="flex items-start gap-3 rounded-lg border p-3"
              >

                <Icon
                  className={
                    'mt-1 h-6 w-6 shrink-0 ' +
                    (isCredit
                      ? 'text-green-600'
                      : 'text-red-600')
                  }
                />

                <div className="min-w-0 flex-1">

                  <p className="text-sm font-semibold">
                    {isCredit
                      ? 'Puntos agregados'
                      : 'Puntos descontados'}
                  </p>

                  <p className="mt-1 break-words text-sm">
                    {movement.description || 'Sin descripcion'}
                  </p>

                  <p className="mt-1 break-all text-xs text-muted-foreground">
                    Ref: {movement.reference}
                  </p>

                  {movement.created_at && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {formatDate(movement.created_at)}
                    </p>
                  )}

                </div>

                <p className={
                  'shrink-0 text-sm font-bold ' +
                  (isCredit
                    ? 'text-green-600'
                    : 'text-red-600')
                }>

                  {isCredit ? '+' : '-'}
                  {formatPoints(Number(movement.points))} FP

                </p>

              </div>

            )
          })}

        </div>

      )}

      <div className="mt-4 border-t pt-3">

        <p className="text-xs text-muted-foreground">
          {movements.length} movimientos registrados
        </p>

        <p className="mt-1 text-xs text-muted-foreground">
          FIVIP POINTS de prueba sin valor monetario.
        </p>

      </div>

    </div>
  )
}
