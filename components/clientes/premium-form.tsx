
'use client'

import { useActionState, useState } from 'react'
import { Crown, Loader2 } from 'lucide-react'

import {
  activatePremium,
  type MembershipActionState,
} from '@/app/actions/memberships'

export type PaymentMethod = {
  id: string
  country_code: string
  currency: string
  method_name: string
}

type PremiumFormProps = {
  userId: string
  customerName: string
  monthlyPriceUsd: number
  methods: PaymentMethod[]
}

const initialState: MembershipActionState = {
  error: null,
  success: null,
}

export function PremiumForm({
  userId,
  customerName,
  monthlyPriceUsd,
  methods,
}: PremiumFormProps) {

  const [months, setMonths] = useState(1)
  const [methodId, setMethodId] = useState('')
  const [rate, setRate] = useState('')
  const [courtesy, setCourtesy] = useState(false)
  const [reference, setReference] = useState('')
  const [confirmed, setConfirmed] = useState(false)

  const [state, formAction, pending] = useActionState(
    async (
      previousState: MembershipActionState,
      formData: FormData
    ) => {
      const result = await activatePremium(
        previousState,
        formData
      )

      setConfirmed(false)

      if (result.success) {
        setReference('')
      }

      return result
    },
    initialState
  )

  const method = methods.find(
    (item) => item.id === methodId
  )

  const currency = courtesy
    ? 'USD'
    : method?.currency || 'USD'

  const exchangeRate =
    courtesy || currency === 'USD'
      ? 1
      : Number(rate)

  const validRate =
    Number.isFinite(exchangeRate) &&
    exchangeRate > 0 &&
    exchangeRate < 10000000000

  const validPrice =
    Number.isFinite(monthlyPriceUsd) &&
    monthlyPriceUsd > 0

  const amountUsd = courtesy
    ? 0
    : monthlyPriceUsd * months

  const amountLocal = amountUsd * exchangeRate

  const canSubmit =
    !pending &&
    confirmed &&
    reference.trim().length > 0 &&
    reference.trim().length <= 100 &&
    (
      courtesy ||
      (Boolean(method) && validRate && validPrice)
    )

  const fieldClass =
    'w-full rounded-lg border border-zinc-700 bg-[#202020] px-3 py-3 text-sm text-white'

  return (
    <form
      action={formAction}
      className="flex flex-col gap-4 rounded-2xl border border-[#D4AF37]/30 bg-[#141414] p-5 text-white"
    >

      <input
        type="hidden"
        name="user_id"
        value={userId}
      />

      <header className="flex items-center gap-3">
        <Crown className="h-8 w-8 text-[#D4AF37]" />

        <div>
          <h3 className="font-bold text-[#D4AF37]">
            Gestionar Premium
          </h3>

          <p className="text-sm text-zinc-400">
            {customerName}
          </p>
        </div>
      </header>

      <fieldset
        disabled={pending}
        className="flex flex-col gap-4"
      >

        <label className="flex flex-col gap-2 text-sm">
          Duracion de la membresia

          <select
            name="months"
            value={months}
            onChange={(e) => {
              setMonths(Number(e.target.value))
              setConfirmed(false)
            }}
            className={fieldClass}
          >
            {Array.from(
              { length: 24 },
              (_, index) => index + 1
            ).map((month) => (
              <option key={month} value={month}>
                {month} {month === 1 ? 'mes' : 'meses'}
              </option>
            ))}
          </select>
        </label>

        <label className="flex items-center gap-3 rounded-lg border border-zinc-700 p-3 text-sm">

          <input
            type="checkbox"
            name="courtesy"
            checked={courtesy}
            onChange={(e) => {
              setCourtesy(e.target.checked)
              setConfirmed(false)
            }}
            className="h-5 w-5 accent-[#D4AF37]"
          />

          Otorgar membresia de cortesia gratuita

        </label>

        {!courtesy && (
          <>
            <label className="flex flex-col gap-2 text-sm">

              Metodo de pago

              <select
                name="method_id"
                required
                value={methodId}
                onChange={(e) => {
                  setMethodId(e.target.value)
                  setRate('')
                  setConfirmed(false)
                }}
                className={fieldClass}
              >

                <option value="">
                  Seleccionar metodo de pago
                </option>

                {methods.map((item) => (
                  <option
                    key={item.id}
                    value={item.id}
                  >
                    {item.country_code} - {item.method_name}
                    {' '}({item.currency})
                  </option>
                ))}

              </select>

            </label>

            {methods.length === 0 && (
              <p className="rounded-lg bg-amber-950 p-3 text-sm text-amber-300">
                No hay metodos de pago habilitados.
                Solo puedes otorgar cortesia.
              </p>
            )}

            {method && currency !== 'USD' && (
              <label className="flex flex-col gap-2 text-sm">

                Tasa de conversion ({currency}/USD)

                <input
                  type="number"
                  name="rate"
                  min="0.00000001"
                  max="9999999999"
                  step="0.00000001"
                  required
                  value={rate}
                  onChange={(e) => {
                    setRate(e.target.value)
                    setConfirmed(false)
                  }}
                  placeholder="Ingresa la tasa"
                  className={fieldClass}
                />

              </label>
            )}

            {currency === 'USD' && (
              <input
                type="hidden"
                name="rate"
                value="1"
              />
            )}

          </>
        )}

        <section className="flex flex-col gap-3 rounded-xl border border-[#D4AF37]/30 bg-[#292216] p-4">

          <div className="flex justify-between text-sm">

            <span className="text-zinc-400">
              Total en dolares
            </span>

            <span>
              US$ {amountUsd.toFixed(2)}
            </span>

          </div>

          <div className="border-t border-[#D4AF37]/20 pt-3">

            <p className="text-sm text-zinc-400">
              Total estimado a cobrar
            </p>

            <p className="mt-2 text-3xl font-bold text-[#D4AF37]">

              {courtesy
                ? 'GRATIS'
                : method && validRate && validPrice
                  ? `${currency} ${amountLocal.toLocaleString(
                      'en-US',
                      {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      }
                    )}`
                  : 'Pendiente'}

            </p>

          </div>

        </section>

        <label className="flex flex-col gap-2 text-sm">

          {courtesy
            ? 'Referencia interna de cortesia'
            : 'Referencia del pago recibido'}

          <input
            type="text"
            name="reference"
            required
            maxLength={100}
            value={reference}
            onChange={(e) => {
              setReference(e.target.value)
              setConfirmed(false)
            }}
            placeholder={
              courtesy
                ? 'Ejemplo: CORTESIA-001'
                : 'Numero de operacion'
            }
            className={fieldClass}
          />

        </label>

        <label className="flex items-start gap-3 rounded-lg border border-zinc-700 p-3 text-sm">

          <input
            type="checkbox"
            name="confirmed"
            required
            checked={confirmed}
            onChange={(e) => {
              setConfirmed(e.target.checked)
            }}
            className="mt-1 h-5 w-5 shrink-0 accent-[#D4AF37]"
          />

          <span>
            {courtesy
              ? 'Confirmo que autorizo esta membresia gratuita.'
              : 'Confirmo que verifique la recepcion del importe correspondiente.'}
          </span>

        </label>

        <button
          type="submit"
          disabled={!canSubmit}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-4 py-4 text-sm font-bold text-black disabled:opacity-40"
        >

          {pending ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" />
              Procesando...
            </>
          ) : (
            <>
              <Crown className="h-5 w-5" />
              Activar / Renovar Premium
            </>
          )}

        </button>

      </fieldset>

      {state.error && (
        <div
          role="alert"
          className="rounded-lg border border-red-800 bg-red-950 p-3 text-sm text-red-300"
        >
          {state.error}
        </div>
      )}

      {state.success && (
        <div
          role="status"
          className="rounded-lg border border-green-800 bg-green-950 p-3 text-sm text-green-300"
        >

          <p>{state.success}</p>

          {state.expiresAt &&
            Number.isFinite(Date.parse(state.expiresAt)) && (
              <p className="mt-2 font-semibold">
                Nuevo vencimiento:{' '}
                {new Date(state.expiresAt).toLocaleString(
                  'es-PE',
                  {
                    timeZone: 'America/Lima',
                  }
                )}
              </p>
            )}

        </div>
      )}

    </form>
  )
}
