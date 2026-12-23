
'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowLeftRight, LoaderCircle } from 'lucide-react'

import RemittanceDetails from '@/components/remittance-details'
import type {
  RemittanceAccount,
  RemittanceAgent,
  PremiumCustomer,
  RegistrationDetails,
} from '@/components/remittance-details'

export type Channel = {
  id: string
  country_code: string
  currency_code: string
  channel_code: string
  display_name: string
  receive_enabled: boolean
  send_enabled: boolean
}

export type QuoteInput = {
  origin: string
  destination: string
  amount: string
  amountMode: string
  customer: string
  paymentMode: string
  bankFee: boolean
  extraFee: string
  manualRate: string
  allowBelowTarget: boolean
  agentId: string
}

export type Quote = {
  origin_currency: string
  destination_currency: string
  gross_amount: number
  destination_amount: number
  commercial_rate: number
  base_rate: number
  expected_deposit: number
  estimated_cost: number
  agent_commission: number
  agent_commission_pct: number
  commission_to_wallet: number
  bank_fee_origin: number
  net_profit: number
  net_profit_usdt: number
  net_profit_pct: number
  target_profit_pct: number
  target_met: boolean
  profitable: boolean
  can_operate: boolean
  references_confirmed: boolean
  uses_published_rate: boolean
  published_at: string
  quote_token: string
  published_rate?: number | null
  manual_rate?: number | null
  manual_rate_applied?: boolean
  requires_manual_approval?: boolean
  manual_below_target_approved?: boolean
}

export type QuoteResult = {
  quote?: Quote
  error?: string
}

const names: Record<string, string> = {
  PE: 'Peru',
  CL: 'Chile',
  VE: 'Venezuela',
  CO: 'Colombia',
  US: 'Estados Unidos',
  EU: 'Europa',
  AR: 'Argentina',
  MX: 'Mexico',
  CR: 'Costa Rica',
  EC: 'Ecuador',
  PA: 'Panama',
  ZZ: 'Internacional',
}

function channelName(c: Channel) {

  if (c.channel_code === 'zelle') return 'USD - Zelle'
  if (c.channel_code === 'paypal') return 'USD - PayPal'

  return `${names[c.country_code] ?? c.country_code} - ${c.currency_code}`
}

function money(value: number, currency: string) {

  const decimals = ['CLP', 'COP'].includes(currency)
    ? 0 : 2

  return `${Number(value).toLocaleString('es-PE', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })} ${currency}`
}

const field =
  'w-full rounded-xl border border-zinc-700 bg-[#101010] p-3 text-white'



export type RegisterInput =
  QuoteInput & RegistrationDetails & {
    requestId: string
    quoteToken: string
  }

export type RegisterResult = {
  id?: string
  error?: string
}

export default function RemittanceCalculator({
  channels,
  accounts,
  agents,
  quoteAction,
  premiumCustomers = [],
  registerAction,
  newRemittanceHref = '/remittances',
}: {
  channels: Channel[]
  accounts: RemittanceAccount[]
  agents: RemittanceAgent[]
  quoteAction: (input: QuoteInput) => Promise<QuoteResult>
  premiumCustomers?: PremiumCustomer[]
  newRemittanceHref?: string
  registerAction?: (input: RegisterInput) => Promise<RegisterResult>
}) {



  const [origin, setOrigin] = useState(
    channels.find(c => c.country_code === 'PE')?.id
      ?? channels[0]?.id ?? ''
  )

  const [destination, setDestination] = useState(
    channels.find(c => c.country_code === 'VE')?.id
      ?? channels[1]?.id ?? ''
  )


  const [amount, setAmount] = useState('')
  const [amountMode, setAmountMode] = useState('send')
  const [customer, setCustomer] = useState('standard')
  const [agentId, setAgentId] = useState('')
  const [paymentMode, setPaymentMode] = useState('full')
  const [bankFee, setBankFee] = useState(false)
  const [extraFee, setExtraFee] = useState('0')

   const [manualRate, setManualRate] = useState('')

  function resetManualRate() {
    setManualRate('')
  }

  const [saving, setSaving] = useState(false)

  const [registration, setRegistration] =
    useState<RegisterResult | null>(null)

  const [revision, setRevision] = useState(0)

  const busy = useRef(false)
  const requestId = useRef<string | null>(null)

  const [result, setResult] = useState<
    { key: string; data: QuoteResult } | null
  >(null)

  const o = channels.find(c => c.id === origin)
  const d = channels.find(c => c.id === destination)

  const baseInput: Omit<QuoteInput, 'allowBelowTarget'> = {
    origin,
    destination,
    amount,
    amountMode,
    customer,
    paymentMode: customer === 'agent'
      ? paymentMode : 'full',
    bankFee: d?.currency_code === 'VES' && bankFee,
    extraFee,
    manualRate,
    agentId: customer === 'agent' ? agentId : '',
  }

  const input: QuoteInput = {
    ...baseInput,
    allowBelowTarget: manualRate.trim() !== '',
  }

  const key = JSON.stringify(input)

  const valid =
    Boolean(origin && destination) &&
      origin !== destination &&
    (customer !== 'agent' || Boolean(agentId)) &&
    Number.isFinite(Number(amount)) &&
    Number(amount) > 0 &&
    Number(amount) <= 10000000000 &&
    Number.isFinite(Number(extraFee)) &&
    Number(extraFee) >= 0 &&
    (
      manualRate === '' ||
      (
        Number.isFinite(Number(manualRate)) &&
        Number(manualRate) >= 0.00000001 &&
        Number(manualRate) <= 100000000000
      )
    )


  useEffect(() => {

    if (!valid) return

    let cancelled = false

    const timer = setTimeout(async () => {

      try {

        const data = await quoteAction(JSON.parse(key))

        if (!cancelled) {
          setResult({ key, data })
        }

      } catch {

        if (!cancelled) {
          setResult({
            key,
            data: { error: 'No se pudo calcular la cotizacion.' },
          })
        }

      }

    }, 400)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }

  }, [key, valid, quoteAction, revision])

  const current = valid && result?.key === key
    ? result.data : null

  const q = current?.quote
  const loading = valid && !current

  async function register(details: RegistrationDetails) {

    if (
      busy.current ||
      registration?.id ||
      !registerAction ||
      !q?.can_operate ||
      !q.quote_token
    ) return



    busy.current = true
    setSaving(true)
    setRegistration(null)

    requestId.current ??= crypto.randomUUID()

    try {

      const response = await registerAction({
        ...input,
        ...details,
        requestId: requestId.current,
        quoteToken: q.quote_token,
      })

      setRegistration(response)

      if (!response.id) {
        setResult(null)
        setRevision(n => n + 1)
      }

    } catch {

      setRegistration({
        error: 'No se pudo confirmar el registro. Reintenta con los mismos datos para evitar duplicados.',
      })

    } finally {

      busy.current = false
      setSaving(false)

    }
  }


  return (

    <div className="grid min-w-0 items-start gap-3 sm:gap-5 lg:grid-cols-2">

      <section className="min-w-0 space-y-3 rounded-2xl border border-zinc-800 bg-[#181818] p-3 sm:p-4">

        <h2 className="text-xl font-bold text-[#D4AF37]">
          1. Cotizar remesa
        </h2>

        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-2">

          <label className="min-w-0 space-y-2">
            <span className="text-sm">Recibimos</span>

            <select
              className={field}
              value={origin}
              onChange={e => {

                const next = e.target.value

                if (next === destination) {
                  setDestination(origin)
                }

                         setOrigin(next)
                resetManualRate()
              }}
            >

              {channels.map(c => (
                <option key={c.id} value={c.id}>
                  {channelName(c)}
                </option>
              ))}

            </select>
          </label>

          <button
            type="button"
            aria-label="Invertir monedas"
                    onClick={() => {
              setOrigin(destination)
              setDestination(origin)
              resetManualRate()
            }}
            className="rounded-xl border border-[#D4AF37]/40 p-3 text-[#D4AF37]"
          >
            <ArrowLeftRight className="h-5 w-5"/>
          </button>

          <label className="min-w-0 space-y-2">
            <span className="text-sm">Enviamos</span>

            <select
              className={field}
              value={destination}
                   onChange={e => {
                setDestination(e.target.value)
                resetManualRate()
              }}
            >

              {channels
                .filter(c => c.id !== origin)
                .map(c => (
                  <option key={c.id} value={c.id}>
                    {channelName(c)}
                  </option>
                ))}

            </select>
          </label>

        </div>

        <div className="grid grid-cols-2 gap-2">

          {[
            ['send', 'Cliente envía'],
            ['receive', 'Beneficiario recibe'],
          ].map(([value, label]) => (

            <button
              key={value}
              type="button"
              onClick={() => setAmountMode(value)}
              className={`min-h-11 rounded-xl border px-2 py-3 text-xs font-bold sm:px-3 sm:text-sm ${
                amountMode === value
                  ? 'border-[#D4AF37] bg-[#D4AF37] text-black'
                  : 'border-zinc-700'
              }`}
            >
              {label}
            </button>

          ))}

        </div>

        <label className="block space-y-2">

          <span className="text-sm">

            Monto en {
              amountMode === 'send'
                ? o?.currency_code
                : d?.currency_code
            }

          </span>

          <input
            type="number"
            min="0.01"
            step="any"
            value={amount}
            onChange={e => setAmount(e.target.value)}
            className={`${field} text-2xl font-bold`}
            placeholder="0.00"
          />

        </label>

        <div className="space-y-3 rounded-xl border border-[#D4AF37]/40 bg-[#242424] p-4">

          <label className="block space-y-2">

            <span className="text-sm font-bold text-[#D4AF37]">
              Tasa comercial
            </span>

            <div className="flex gap-2">

              <input
                type="number"
                min="0.00000001"
                max="100000000000"
                step="any"
                value={manualRate}
                onChange={e => {
                  setManualRate(e.target.value)
                }}
                placeholder={String(
                  q?.published_rate ??
                  (q?.manual_rate_applied
                    ? 'Tasa negociada'
                    : q?.commercial_rate ?? 'Automatica')
                )}
                className={`${field} min-w-0 text-xl font-bold`}
              />

              <button
                type="button"
                onClick={resetManualRate}
                className="rounded-xl border border-zinc-600 px-3 text-xs font-bold"
              >
                Automática
              </button>

            </div>

          </label>

          <p className="text-xs text-zinc-400">
            Deja vacío para usar la tasa automática.
          </p>

          {q?.published_rate != null && (
            <p className="text-sm">
              Tasa publicada: {q.published_rate}
            </p>
          )}

                  {manualRate && q?.profitable && !q.target_met && (
            <p className="text-xs text-amber-400">
              Rentabilidad inferior al objetivo.
            </p>
          )}

        </div>

        <div className="grid grid-cols-3 gap-2">


          {[
            ['standard', 'Directo'],
            ['premium', 'Premium'],
            ['agent', 'Agente'],
          ].map(([value, label]) => (

            <button
              key={value}
              type="button"
                    onClick={() => {
                setCustomer(value)
                resetManualRate()
              }}
              className={`rounded-xl border p-3 text-sm font-bold ${
                customer === value
                  ? 'border-[#D4AF37] bg-[#D4AF37] text-black'
                  : 'border-zinc-700'
              }`}
            >
              {label}
            </button>

          ))}

        </div>

     
        {customer === 'agent' && (

          <label className="block space-y-2">

            <span className="text-sm font-bold text-[#D4AF37]">
              Agente
            </span>

            <select
              value={agentId}
              onChange={e => {
                setAgentId(e.target.value)
              }}
              disabled={saving || Boolean(registration?.id)}
              className={field}
            >

              <option value="">
                Seleccionar agente
              </option>

              {agents.map(agent => (
                <option key={agent.id} value={agent.id}>
                  {agent.display_name}
                </option>
              ))}

            </select>

            {q && (
              <p className="rounded-xl bg-[#242424] p-3 font-bold text-[#D4AF37]">

                Comision aplicada: {
                  Number(q.agent_commission_pct)
                }%

              </p>
            )}

          </label>

        )}

        {customer === 'agent' && (


          <label className="block space-y-2">

            <span className="text-sm">
              Cómo cobra su comisión
            </span>

            <select
              value={paymentMode}
              onChange={e => setPaymentMode(e.target.value)}
              className={field}
            >

              <option value="full">
                Acumular en billetera
              </option>

              <option value="net">
                Descontar del depósito
              </option>

            </select>

          </label>

        )}

     
        {d?.currency_code === 'VES' && (

          <button
            type="button"
            role="switch"
            aria-checked={bankFee}
            disabled={saving || Boolean(registration?.id)}
            onClick={() => setBankFee(v => !v)}
            className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#D4AF37]/40 bg-[#242424] p-3 text-left"
          >

            <div>
              <p className="font-bold">
                Comisión bancaria 0.30%
              </p>

              <p className="mt-1 text-xs text-zinc-400">
                {bankFee ? 'Activada · se recalcula la cotización' : 'Desactivada'}
              </p>
            </div>

            <span className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
              bankFee ? 'bg-[#D4AF37]' : 'bg-zinc-600'
            }`}>

              <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-transform ${
                bankFee ? 'translate-x-6' : 'translate-x-1'
              }`} />

            </span>

          </button>

        )}

        <details className="rounded-xl border border-zinc-700 p-3 space-y-3">
          <summary className="cursor-pointer text-sm font-semibold text-[#D4AF37]">Gastos adicionales {Number(extraFee)>0?'· '+extraFee+' '+(d?.currency_code??''):''}</summary>
        <label className="block space-y-2">

          <span className="text-sm">
            Gastos adicionales ({d?.currency_code})
          </span>

          <input
            type="number"
            min="0"
            step="any"
            value={extraFee}
            onChange={e => setExtraFee(e.target.value)}
            className={field}
          />

        </label>

      
      
        </details>
      </section>
      <section
        aria-live="polite"
        className="min-w-0 space-y-3 rounded-2xl border border-[#D4AF37]/40 bg-[#181818] p-3 sm:p-4 lg:sticky lg:top-4"
      >

        <h2 className="text-xl font-bold text-[#D4AF37]">
          2. Resultado de la cotización
        </h2>

        {loading ? (

          <p className="flex items-center gap-2 text-sm text-zinc-400">

            <LoaderCircle className="h-5 w-5 animate-spin"/>

            Calculando cotizacion...

          </p>

        ) : current?.error ? (

          <p className="rounded-xl border border-red-700 p-4 text-sm text-red-400">
            {current.error}
          </p>

        ) : q ? (

          <>

            <div className="rounded-xl bg-[#242424] p-4">

              <p className="text-xs text-zinc-400">
                Cliente paga
              </p>

              <p className="mt-1 break-words text-2xl font-bold">
                {money(q.gross_amount, q.origin_currency)}
              </p>

              <p className="mt-4 text-xs text-zinc-400">
                Deposito requerido
              </p>

              <p className="mt-1 break-words text-2xl font-bold text-[#D4AF37]">
                {money(q.expected_deposit, q.origin_currency)}
              </p>

            </div>

            <div className="rounded-xl bg-[#242424] p-4">

              <p className="text-xs text-zinc-400">
                Beneficiario recibe
              </p>

              <p className="mt-1 break-words text-3xl font-bold text-green-400">
                {money(q.destination_amount, q.destination_currency)}
              </p>

              
              {q.published_rate != null && (
                <p className="mt-2 text-xs text-zinc-400">
                  Tasa publicada: {q.published_rate}
                </p>
              )}

              <p className="mt-2 text-lg font-bold text-[#D4AF37]">
                Tasa comercial: {
                  q.manual_rate ?? q.commercial_rate
                }
              </p>

              {q.manual_rate_applied && (
                <p className="text-xs text-amber-400">
                  Tasa personalizada
                </p>
              )}


            </div>

            <div className="rounded-xl border border-zinc-700 p-3 space-y-1 text-sm">
              <div className="flex flex-wrap justify-between gap-2">
                <span className="text-zinc-300">Gastos bancarios cotizados</span>
                <strong>{money(Number(q.bank_fee_origin), q.origin_currency)}</strong>
              </div>
              {d?.currency_code==='VES'&&<p className="text-xs text-zinc-400">Comisión bancaria 0.30%: {bankFee?'activada':'desactivada'}</p>}
              {Number(extraFee)>0&&<p className="text-xs text-zinc-400">Gastos adicionales indicados: {money(Number(extraFee),q.destination_currency)}</p>}
              <p className="text-xs text-zinc-400">El resultado y la ganancia estimada se actualizan según la cotización.</p>
            </div>
            <details className="rounded-xl border border-zinc-700 p-3">
              <summary className="cursor-pointer text-sm text-[#D4AF37]">Ver desglose de costos y comisiones</summary>
            <div className="space-y-3 text-sm">

              {[
                ['Costo estimado', q.estimated_cost],
                ['Comision agente', q.agent_commission],
                ['Comision por acumular', q.commission_to_wallet],
              ].map(([label, value]) => (

                <div
                  key={label}
                  className="flex flex-wrap justify-between gap-2"
                >
                  <span className="text-zinc-400">{label}</span>

                  <span className="font-semibold">
                    {money(Number(value), q.origin_currency)}
                  </span>
                </div>

              ))}

            </div>

            </details>
            <div className={customer === 'agent' ? "grid grid-cols-1 gap-3 min-[420px]:grid-cols-2" : "grid gap-3"}>

              <div className="rounded-xl border border-zinc-700 p-4">

                <p className="text-xs text-zinc-400">
                  GANANCIA ESTIMADA FIVIP
                </p>

                <p className={`mt-2 break-words text-xl font-bold ${
                  q.profitable
                    ? 'text-green-400'
                    : 'text-red-400'
                }`}>
                  {money(q.net_profit, q.origin_currency)}
                </p>

                <p className="mt-1 font-bold">
                  {Number(q.net_profit_pct).toFixed(2)}%
                </p>

                <p className="text-xs text-zinc-400">
                  {Number(q.net_profit_usdt).toFixed(4)} USDT
                </p>

              </div>

              {customer === 'agent' && <div className="rounded-xl border border-zinc-700 p-4">

                <p className="text-xs text-zinc-400">
                  GANANCIA AGENTE
                </p>

                <p className="mt-2 break-words text-xl font-bold text-[#D4AF37]">
                  {money(q.agent_commission, q.origin_currency)}
                </p>

                <p className="mt-1 text-xs text-zinc-400">
                    {customer === 'agent'
                    ? `${Number(q.agent_commission_pct)}%`
                    : 'Sin agente'}
                </p>

              </div>}

            </div>

            <div className={`rounded-xl border p-3 text-sm ${
              !q.profitable
                ? 'border-red-700 text-red-400'
                : q.target_met
                  ? 'border-green-700 text-green-400'
                  : 'border-amber-700 text-amber-400'
            }`}>

              {!q.profitable
                ? 'Operacion no rentable.'
                : q.target_met
                  ? 'Objetivo de rentabilidad alcanzado.'
                  : `Rentabilidad inferior al objetivo de ${q.target_profit_pct}%.`}

            </div>

            {!q.references_confirmed && (

              <p className="rounded-xl border border-amber-700 p-3 text-xs text-amber-400">
                Referencias de costo pendientes de confirmar.
              </p>

            )}

            {!q.can_operate && (

              <p className="rounded-xl bg-[#242424] p-3 text-xs text-zinc-300">
                Solo simulacion. La ruta no esta habilitada
                o no cumple las validaciones.
              </p>

            )}

            <p className="text-xs text-zinc-500">

              Publicacion: {
                new Date(q.published_at).toLocaleString(
                  'es-PE',
                  { timeZone: 'America/Lima' }
                )
              }

              {q.manual_rate_applied
                ? ' - Tasa personalizada'
                : q.uses_published_rate
                  ? ' - Tasa publicada hacia Venezuela'
                  : ' - Tasa cruzada'}

            </p>

          </>

        ) : (

          <p className="py-8 text-center text-sm text-zinc-400">
            {customer === 'agent' && !agentId ? 'Selecciona el agente para calcular la cotización.' : 'Selecciona las monedas e introduce un monto válido.'}
          </p>

        )}

      </section>
      <section className="min-w-0 space-y-3 rounded-2xl border border-zinc-800 bg-[#181818] p-3 sm:p-4 lg:col-span-2">
        <h2 className="text-xl font-bold text-[#D4AF37]">3. Registrar remesa</h2>
        <RemittanceDetails
          key={`${origin}:${destination}`}
          accounts={accounts}
               agentId={customer === 'agent' ? agentId : ''}
          origin={origin}
          destination={destination}
          destinationCurrency={d?.currency_code ?? ''}
          destinationCountry={d?.country_code ?? ''}
          destinationChannel={d?.channel_code ?? ''}
          customer={customer}
          premiumCustomers={premiumCustomers}
          canRegister={Boolean(q?.can_operate && q?.quote_token && registerAction)}
          saving={saving}
          registered={Boolean(registration?.id)}
             expectedDeposit={q?.expected_deposit}
          originCurrency={o?.currency_code ?? ''}
          onRegister={register}
          compact={true}
        />

        {registration?.error && (
          <p role="alert"
            className="rounded-xl border border-red-700 p-3 text-sm text-red-400">
            {registration.error}
          </p>
        )}

        {registration?.id && (
          <div role="status"
            className="space-y-3 rounded-xl border border-green-700 p-4 text-green-400">

            <p className="font-bold">
              Remesa registrada correctamente
            </p>

            <p className="text-sm">
                      Pago recibido. Pendiente de envio.
            </p>

            <p className="break-all text-xs">
              ID: {registration.id}
            </p>

            <a href={newRemittanceHref}
              className="block rounded-xl bg-[#D4AF37] p-3 text-center font-bold text-black">
              NUEVA REMESA
            </a>

          </div>
        )}


      </section>


    </div>

  )
}
