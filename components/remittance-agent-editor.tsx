
'use client'

import { useState } from 'react'
import { SubmitButton } from '@/components/ui/submit-button'

type Agent = {
  id: string
  name: string
  pct: number
}

type Props = {

  agents: Agent[]

  currentAgentId: string

  currentPaymentMode: string

  currentGross: number

  currentPayout: number

  received: number

  rate: number

  baseRate: number

  bankFee: number

  originCurrency: string

  destinationCurrency: string

  action: (form: FormData) => Promise<void>

}

const field =
  'w-full rounded-xl border border-zinc-700 bg-[#101010] p-3 text-white'

export default function RemittanceAgentEditor({

  agents,
  currentAgentId,
  currentPaymentMode,
  currentGross,
  currentPayout,
  received,
  rate,
  baseRate,
  bankFee,
  originCurrency,
  destinationCurrency,
  action,

}: Props) {

  const [agentId, setAgentId] =
    useState(currentAgentId)

  const [mode, setMode] =
    useState(currentPaymentMode)

  const [gross, setGross] =
    useState(String(currentGross))


  const od = ['CLP', 'COP'].includes(
    originCurrency
  ) ? 0 : 2

  const dd = ['CLP', 'COP'].includes(
    destinationCurrency
  ) ? 0 : 2


  const selected = agents.find(
    a => a.id === agentId
  )

  const pct = selected?.pct ?? 0

  const isNet =
    Boolean(agentId) && mode === 'net'


  function suggestedGross(
    id: string,
    paymentMode: string
  ) {

    const percentage =
      agents.find(a => a.id === id)?.pct ?? 0

    if (!id || paymentMode !== 'net') {

      return received.toFixed(od)

    }

    return (
      received / (1 - percentage / 100)
    ).toFixed(od)

  }


  function changeAgent(id: string) {

    const nextMode = id ? mode : 'full'

    setAgentId(id)

    setMode(nextMode)

    setGross(
      suggestedGross(id, nextMode)
    )

  }


  function changeMode(value: string) {

    setMode(value)

    setGross(
      suggestedGross(agentId, value)
    )

  }


  const grossAmount =
    isNet ? Number(gross) : received

  const scale = Math.pow(10, od)

  const commission = Math.round(

    grossAmount * pct / 100 * scale

  ) / scale


  const expected = isNet

    ? grossAmount - commission

    : grossAmount


  const destinationScale =
    Math.pow(10, dd)


  const payout =
    grossAmount === currentGross

      ? currentPayout

      : Math.trunc(

          grossAmount * rate
          * destinationScale + 0.000001

        ) / destinationScale


  const profit = grossAmount

    - payout / baseRate

    - bankFee / baseRate

    - commission


  const profitPct =
    profit / grossAmount * 100


  const target = agentId ? 7 : 10


  const valid =

    (!agentId || Boolean(selected)) &&

    Number.isFinite(grossAmount) &&

    grossAmount > 0 &&

    grossAmount <= 10000000000 &&

    Number.isFinite(profit) &&

    profit > 0 &&

    payout > 0 &&

    Math.abs(expected - received) < 0.000001


  function money(
    value: number,
    currency: string
  ) {

    if (!Number.isFinite(value)) return '—'

    const digits =
      ['CLP', 'COP'].includes(currency)
        ? 0 : 2

    return `${value.toLocaleString('es-PE', {

      minimumFractionDigits: digits,

      maximumFractionDigits: digits,

    })} ${currency}`

  }


  return (

    <form action={action} className="space-y-4">

      <div className="rounded-xl bg-[#242424] p-4">

        <p className="text-xs text-zinc-400">

          INGRESO BANCARIO PROTEGIDO

        </p>

        <p className="mt-1 text-2xl font-bold text-green-400">

          {money(received, originCurrency)}

        </p>

      </div>


      <label className="block space-y-2">

        <span className="text-sm font-bold">

          Agente de la operacion

        </span>

        <select
          name="agent_id"
          value={agentId}
          onChange={e => changeAgent(e.target.value)}
          className={field}
        >

          <option value="">

            Venta directa FIVIP

          </option>

          {currentAgentId &&
            !agents.some(a => a.id === currentAgentId) && (

            <option
              value={currentAgentId}
              disabled
            >

              Agente actual no disponible

            </option>

          )}

          {agents.map(a => (

            <option key={a.id} value={a.id}>

              {a.name} - {a.pct}%

            </option>

          ))}

        </select>

      </label>


      {agentId ? (

        <label className="block space-y-2">

          <span className="text-sm font-bold">

            Modalidad de pago

          </span>

          <select
            name="payment_mode"
            value={mode}
            onChange={e => changeMode(e.target.value)}
            className={field}
          >

            <option value="full">

              Pago completo - comision por liquidar

            </option>

            <option value="net">

              Pago neto - comision descontada

            </option>

          </select>

        </label>

      ) : (

        <input
          type="hidden"
          name="payment_mode"
          value="full"
        />

      )}


      {isNet ? (

        <label className="block space-y-2">

          <span className="text-sm font-bold">

            Monto bruto ({originCurrency})

          </span>

          <input
            name="gross_amount"
            type="number"
            min={od === 0 ? '1' : '0.01'}
            max="10000000000"
            step={od === 0 ? '1' : '0.01'}
            value={gross}
            onChange={e => setGross(e.target.value)}
            required
            className={field}
          />

        </label>

      ) : (

        <input
          type="hidden"
          name="gross_amount"
          value={received}
        />

      )}


      <div className="grid grid-cols-2 gap-3">

        <div className="rounded-xl bg-[#242424] p-3">

          <p className="text-xs text-zinc-400">

            Comision ({pct}%)

          </p>

          <p className="mt-1 font-bold text-[#D4AF37]">

            {money(commission, originCurrency)}

          </p>

        </div>

        <div className="rounded-xl bg-[#242424] p-3">

          <p className="text-xs text-zinc-400">

            Deposito requerido

          </p>

          <p className="mt-1 font-bold">

            {money(expected, originCurrency)}

          </p>

        </div>

        <div className="rounded-xl bg-[#242424] p-3">

          <p className="text-xs text-zinc-400">

            Nuevo importe de envio

          </p>

          <p className="mt-1 font-bold text-green-400">

            {money(payout, destinationCurrency)}

          </p>

        </div>

        <div className="rounded-xl bg-[#242424] p-3">

          <p className="text-xs text-zinc-400">

            Ganancia estimada

          </p>

          <p className={`mt-1 font-bold ${
            profit > 0
              ? 'text-green-400'
              : 'text-red-400'
          }`}>

            {money(profit, originCurrency)}

          </p>

          <p className="text-xs text-zinc-400">

            {Number.isFinite(profitPct)
              ? profitPct.toFixed(2) : '—'}%

          </p>

        </div>

      </div>


      <p className="text-sm text-green-400">

        Ajuste bancario: 0 {originCurrency}

      </p>


      {payout !== currentPayout && (

        <div className="rounded-xl border border-amber-700 p-3 text-sm text-amber-400">

          <p className="font-bold">

            EL IMPORTE DE ENVIO CAMBIARA

          </p>

          <p className="mt-2">

            Anterior: {
              money(currentPayout, destinationCurrency)
            }

          </p>

          <p>

            Nuevo: {
              money(payout, destinationCurrency)
            }

          </p>

          <p className="mt-2 text-xs">

            Revisa el importe acordado con el cliente
            y el gasto bancario estimado.

          </p>

        </div>

      )}


      {Math.abs(expected - received) >= 0.000001 && (

        <p className="text-sm text-red-400">

          El monto bruto menos la comision debe
          coincidir con el ingreso contabilizado.

        </p>

      )}


      {profit <= 0 && (

        <p className="text-sm text-red-400">

          La correccion genera una perdida.

        </p>

      )}


      {profit > 0 && profitPct < target && (

        <p className="text-sm text-amber-400">

          Rentabilidad inferior al objetivo del {target}%.

        </p>

      )}


      <label className="block space-y-2">

        <span className="text-sm font-bold">

          Motivo de la correccion

        </span>

        <textarea
          name="reason"
          placeholder="Ejemplo: seleccione el agente equivocado"
          minLength={3}
          maxLength={1000}
          rows={2}
          required
          className={field}
        />

      </label>


      <p className="text-xs text-zinc-400">

        Vista previa estimada. Supabase validara
        los importes exactos y las comisiones
        antes de guardar.

      </p>


      <SubmitButton

        label="GUARDAR CORRECCION DE AGENTE"

        pendingLabel="Recalculando..."

        disabled={!valid}

        className="w-full rounded-xl bg-[#D4AF37] p-4 font-bold text-black"

      />

    </form>

  )

}
