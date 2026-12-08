
'use client'

import { useActionState, useState } from 'react'
import {
  Wallet,
  PlusCircle,
  MinusCircle,
  Loader2,
} from 'lucide-react'

import {
  adjustFivipPoints,
  type FivipPointsActionState,
} from '@/app/actions/fivip-points'

const initialState: FivipPointsActionState = {
  error: null,
  success: null,
}

export function FivipPointsForm({
  userId,
  customerName,
  balance,
}: {
  userId: string
  customerName: string
  balance: number
}) {

  const [state, formAction, pending] =
    useActionState(adjustFivipPoints, initialState)

  const [movementType, setMovementType] =
    useState<'TEST_CREDIT' | 'TEST_DEBIT'>(
      'TEST_CREDIT'
    )

  const [points, setPoints] = useState('')

  const amount = Number(points)

  const validAmount =
    Number.isSafeInteger(amount) &&
    amount > 0 &&
    amount <= 2147483647

  const projectedBalance =
    balance +
    (movementType === 'TEST_CREDIT'
      ? amount
      : -amount)

  const insufficient =
    movementType === 'TEST_DEBIT' &&
    amount > balance

  return (
    <div className="rounded-xl border bg-card p-4">

      <div className="flex items-center gap-3">

        <Wallet className="h-7 w-7 text-[#D4AF37]" />

        <div>
          <h3 className="font-bold">
            FIVIP POINTS
          </h3>

          <p className="text-sm text-muted-foreground">
            {customerName}
          </p>
        </div>

      </div>

      <div className="my-4 rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/10 p-4">

        <p className="text-sm text-muted-foreground">
          Saldo disponible de prueba
        </p>

        <p className="mt-2 text-3xl font-bold text-[#D4AF37]">
          {balance.toLocaleString('es-PE')} FP
        </p>

        <p className="mt-1 text-xs text-muted-foreground">
          Puntos de prueba sin valor monetario.
        </p>

      </div>

      <form action={formAction} className="space-y-4">

        <input
          type="hidden"
          name="user_id"
          value={userId}
        />

        <input
          type="hidden"
          name="movement_type"
          value={movementType}
        />

        <div className="grid grid-cols-2 gap-3">

          <button
            type="button"
            disabled={pending}
            aria-pressed={movementType === 'TEST_CREDIT'}
            onClick={() => setMovementType('TEST_CREDIT')}
            className={
              'flex items-center justify-center gap-2 rounded-lg border p-3 text-sm font-semibold ' +
              (movementType === 'TEST_CREDIT'
                ? 'border-green-600 bg-green-500/10 text-green-600'
                : 'bg-background')
            }
          >
            <PlusCircle className="h-5 w-5" />
            Agregar FP
          </button>

          <button
            type="button"
            disabled={pending}
            aria-pressed={movementType === 'TEST_DEBIT'}
            onClick={() => setMovementType('TEST_DEBIT')}
            className={
              'flex items-center justify-center gap-2 rounded-lg border p-3 text-sm font-semibold ' +
              (movementType === 'TEST_DEBIT'
                ? 'border-red-600 bg-red-500/10 text-red-600'
                : 'bg-background')
            }
          >
            <MinusCircle className="h-5 w-5" />
            Descontar FP
          </button>

        </div>

        <label className="block space-y-2">

          <span className="text-sm font-medium">
            Cantidad de puntos
          </span>

          <input
            type="number"
            name="points"
            min="1"
            max="2147483647"
            step="1"
            required
            value={points}
            onChange={(event) =>
              setPoints(event.target.value)
            }
            placeholder="Ejemplo: 100"
            className="w-full rounded-lg border bg-background p-3"
          />

        </label>

        <label className="block space-y-2">

          <span className="text-sm font-medium">
            Referencia unica
          </span>

          <input
            type="text"
            name="reference"
            required
            placeholder="Ejemplo: FP-000001"
            className="w-full rounded-lg border bg-background p-3"
          />

        </label>

        <label className="block space-y-2">

          <span className="text-sm font-medium">
            Motivo del movimiento
          </span>

          <textarea
            name="description"
            required
            rows={3}
            placeholder="Describe el motivo del ajuste"
            className="w-full rounded-lg border bg-background p-3"
          />

        </label>

        {validAmount && (
          <div className="rounded-lg border p-3">

            <p className="text-sm text-muted-foreground">
              Nuevo saldo estimado
            </p>

            <p className={
              'mt-1 text-xl font-bold ' +
              (insufficient
                ? 'text-red-600'
                : 'text-[#D4AF37]')
            }>
              {projectedBalance.toLocaleString('es-PE')} FP
            </p>

          </div>
        )}

        {insufficient && (
          <p role="alert" className="text-sm text-red-600">
            El cliente no tiene suficientes puntos.
          </p>
        )}

        {state.error && (
          <p
            role="alert"
            className="rounded-lg bg-red-500/10 p-3 text-sm text-red-600"
          >
            {state.error}
          </p>
        )}

        {state.success && (
          <p
            role="status"
            className="rounded-lg bg-green-500/10 p-3 text-sm text-green-600"
          >
            {state.success}
          </p>
        )}

        <button
          type="submit"
          disabled={
            pending ||
            !validAmount ||
            insufficient
          }
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#D4AF37] p-3 font-bold text-black disabled:opacity-50"
        >

          {pending && (
            <Loader2 className="h-5 w-5 animate-spin" />
          )}

          {pending
            ? 'Procesando...'
            : movementType === 'TEST_CREDIT'
              ? 'Confirmar asignacion de FP'
              : 'Confirmar descuento de FP'}

        </button>

      </form>

    </div>
  )
}
