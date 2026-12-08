
'use client'

import { useActionState } from 'react'
import { Loader2, Wallet } from 'lucide-react'

import {
  updatePaymentMethod,
  type PaymentMethodActionState,
} from '@/app/actions/payment-methods'

export type PaymentMethodItem = {
  id: string
  country_code: string
  currency: string
  method_name: string
  active: boolean
}

const initialState: PaymentMethodActionState = {
  error: null,
  success: null,
}

const countries: Record<string, string> = {
  PE: 'Peru',
  VE: 'Venezuela',
  CO: 'Colombia',
  CL: 'Chile',
  AR: 'Argentina',
  EC: 'Ecuador',
  MX: 'Mexico',
  PA: 'Panama',
  CR: 'Costa Rica',
  ES: 'Espana',
  GLOBAL: 'Global',
}

export function PaymentMethodToggle({
  method,
}: {
  method: PaymentMethodItem
}) {
  const [state, formAction, pending] =
    useActionState(updatePaymentMethod, initialState)

  return (
    <article className="rounded-xl border bg-card p-4">

      <form
        action={formAction}
        className="flex items-center justify-between gap-4"
      >

        <input
          type="hidden"
          name="method_id"
          value={method.id}
        />

        <input
          type="hidden"
          name="active"
          value={String(!method.active)}
        />

        <div className="flex min-w-0 items-center gap-3">

          <div className="rounded-xl bg-[#D4AF37]/10 p-3">
            <Wallet className="h-6 w-6 text-[#D4AF37]" />
          </div>

          <div className="min-w-0">

            <h3 className="font-semibold">
              {method.method_name}
            </h3>

            <p className="text-sm text-muted-foreground">
              {countries[method.country_code] ??
                method.country_code}
              {' · '}
              {method.currency}
            </p>

            <p
              className={
                method.active
                  ? 'mt-1 text-xs font-semibold text-green-600'
                  : 'mt-1 text-xs text-muted-foreground'
              }
            >
              {method.active
                ? 'Habilitado'
                : 'Deshabilitado'}
            </p>

          </div>
        </div>

        <button
          type="submit"
          role="switch"
          aria-checked={method.active}
          aria-label={`Estado de ${method.method_name}`}
          disabled={pending}
          className={
            'relative flex h-8 w-14 shrink-0 items-center rounded-full p-1 transition-colors disabled:opacity-50 ' +
            (method.active
              ? 'justify-end bg-[#D4AF37]'
              : 'justify-start bg-zinc-500')
          }
        >
          {pending ? (
            <Loader2 className="mx-auto h-5 w-5 animate-spin text-white" />
          ) : (
            <span className="h-6 w-6 rounded-full bg-white shadow" />
          )}
        </button>

      </form>

      {state.error && (
        <p
          role="alert"
          className="mt-3 rounded-lg bg-red-500/10 p-3 text-xs text-red-600"
        >
          {state.error}
        </p>
      )}

      {state.success && (
        <p
          role="status"
          className="mt-3 rounded-lg bg-green-500/10 p-3 text-xs text-green-600"
        >
          {state.success}
        </p>
      )}

    </article>
  )
}
