
'use client'

import { useState } from 'react'
import { SubmitButton } from '@/components/ui/submit-button'

type Rate = {
  country_code: string
  currency_code: string
  payment_channel: string
  standard_rate: number | string
}

type Props = {
  rates: Rate[]
  commissionPct: number
  action: (form: FormData) => Promise<void>
}

function routeKey(rate: Rate) {
  return `${rate.country_code}:${rate.currency_code}:${rate.payment_channel}`
}

function routeName(rate: Rate) {
  if (rate.payment_channel === 'paypal') return 'PayPal'
  if (rate.currency_code === 'USDT') return 'USDT'

  const names: Record<string, string> = {
    PE: 'Peru',
    CL: 'Chile',
    US: 'Estados Unidos',
    EU: 'Europa',
    MX: 'Mexico',
    CR: 'Costa Rica',
    EC: 'Ecuador',
    AR: 'Argentina',
    PA: 'Panama',
    CO: 'Colombia',
  }

  return `${names[rate.country_code] ?? rate.country_code} - ${rate.currency_code}`
}

function money(value: number) {
  return value.toLocaleString('es-PE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

export default function AgentRemittanceForm({
  rates,
  commissionPct,
  action,
}: Props) {

  const [selected, setSelected] = useState(
    rates.some(r => routeKey(r) === 'PE:PEN:general')
      ? 'PE:PEN:general'
      : rates[0] ? routeKey(rates[0]) : ''
  )

  const [amount, setAmount] = useState('')
  const [mode, setMode] = useState('full')

  const rate = rates.find(
    r => routeKey(r) === selected
  )

  const value = Number(amount)

  const valid =
    Number.isFinite(value) &&
    value > 0 &&
    value <= 10000000000 &&
    /^\d+(\.\d{1,2})?$/.test(amount)

  const gross = valid ? value : 0
  const applied = Number(rate?.standard_rate ?? 0)

  const commission =
    Math.round(gross * commissionPct) / 100

  const deposit =
    gross - (mode === 'net' ? commission : 0)

  const bolivares =
    Math.round(gross * applied * 100) / 100

  const currency = rate?.currency_code ?? ''

  const field =
    'w-full rounded-xl border border-zinc-700 bg-[#101010] px-4 py-3 text-white'

  return (

    <form action={action} className="space-y-5">

      <label className="block space-y-2">
        <span className="text-sm">Pais o moneda de origen</span>

        <select
          name="route"
          value={selected}
          onChange={e => setSelected(e.target.value)}
          className={field}
          required
        >
          {rates.map(r => (
            <option key={routeKey(r)} value={routeKey(r)}>
              {routeName(r)}
            </option>
          ))}
        </select>
      </label>

      <div className="grid gap-4 sm:grid-cols-2">

        <label className="space-y-2">
          <span className="text-sm">Remitente</span>
          <input
            name="sender_name"
            required
            minLength={3}
            maxLength={150}
            className={field}
            placeholder="Nombre completo"
          />
        </label>

        <label className="space-y-2">
          <span className="text-sm">Beneficiario</span>
          <input
            name="beneficiary_name"
            required
            minLength={3}
            maxLength={150}
            className={field}
            placeholder="Nombre completo"
          />
        </label>

      </div>

      <label className="block space-y-2">
        <span className="text-sm">
          Monto enviado ({currency})
        </span>

        <input
          name="amount"
          type="number"
          min="0.01"
          max="10000000000"
          step="0.01"
          required
          value={amount}
          onChange={e => setAmount(e.target.value)}
          className={`${field} text-2xl font-bold`}
          placeholder="0.00"
        />
      </label>

      <div className="grid grid-cols-2 gap-3">

        <div className="rounded-xl bg-[#242424] p-4">
          <p className="text-xs text-zinc-400">
            Tasa STANDARD
          </p>
          <p className="mt-2 text-xl font-bold text-[#D4AF37]">
            {applied}
          </p>
        </div>

        <div className="rounded-xl bg-[#242424] p-4">
          <p className="text-xs text-zinc-400">
            Beneficiario recibe
          </p>
          <p className="mt-2 break-words text-xl font-bold text-green-400">
            Bs. {money(bolivares)}
          </p>
        </div>

      </div>

      <div className="flex items-center justify-between rounded-xl border border-zinc-700 p-4">
        <div>
          <p className="text-sm text-zinc-400">
            Tu comision ({commissionPct}%)
          </p>
          <p className="mt-1 text-2xl font-bold text-green-400">
            {money(commission)} {currency}
          </p>
        </div>
      </div>

      <fieldset className="space-y-3">

        <legend className="mb-3 font-bold">
          Como deseas cobrar tu comision?
        </legend>

        <label className="flex cursor-pointer gap-3 rounded-xl border border-zinc-700 p-4">
          <input
            type="radio"
            name="payment_mode"
            value="full"
            checked={mode === 'full'}
            onChange={() => setMode('full')}
          />
          <span>
            Pagar completo y acumular comision
          </span>
        </label>

        <label className="flex cursor-pointer gap-3 rounded-xl border border-zinc-700 p-4">
          <input
            type="radio"
            name="payment_mode"
            value="net"
            checked={mode === 'net'}
            onChange={() => setMode('net')}
          />
          <span>
            Descontar mi comision del deposito
          </span>
        </label>

      </fieldset>

      <div className="rounded-2xl border border-[#D4AF37]/50 bg-[#242424] p-5">

        <p className="text-sm text-zinc-400">
          MONTO ESTIMADO A PAGAR A FIVIP
        </p>

        <p className="mt-2 break-words text-3xl font-bold text-[#D4AF37]">
          {money(deposit)} {currency}
        </p>

        <p className="mt-3 text-sm text-green-400">
          Comision por acumular al completar:
          {' '}{money(mode === 'full' ? commission : 0)}
          {' '}{currency}
        </p>

      </div>

      <SubmitButton
        label="REGISTRAR REMESA"
        pendingLabel="Registrando remesa..."
        disabled={!valid || !rate || applied <= 0}
        className="w-full rounded-xl bg-[#D4AF37] p-4 font-bold text-black"
      />

      <p className="text-center text-xs text-zinc-400">
        El servidor confirmara los importes definitivos.
        Registrar la remesa no realiza una transferencia.
      </p>

    </form>

  )
}
