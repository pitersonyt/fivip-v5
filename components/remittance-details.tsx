
'use client'

import { useState } from 'react'
import { Copy } from 'lucide-react'

export type RemittanceAccount = {
  id: string
  channel_id: string
  method_name: string
  account_label: string
  account_holder: string | null
  account_details: string | null
  instructions: string | null
  receive_enabled: boolean
  send_enabled: boolean
  favorite_receive?: boolean
  favorite_send?: boolean
}

export type RemittanceAgent = {
  id: string
  display_name: string
}

const field =
  'w-full rounded-xl border border-zinc-700 bg-[#101010] p-3 text-white'

export type PremiumCustomer = {

  id: string
  name: string
}

export type RegistrationDetails = {
  agentId: string
  customerId: string
  receiveAccountId: string
  sendAccountId: string
  destinationMethod: string
  beneficiaryDetails: string
  paymentReference: string
  paidAmount: number
}

export default function RemittanceDetails({
  accounts,
  agentId,
  origin,
  destination,
  destinationCurrency,
  destinationChannel,
  customer,
  premiumCustomers = [],
  canRegister = false,
  saving = false,
  registered = false,
   expectedDeposit,
  originCurrency,
  onRegister,
  compact = false,
}: {
  accounts: RemittanceAccount[]
   agentId: string
  origin: string
  destination: string
  destinationCurrency: string
  destinationChannel: string
  customer: string
  premiumCustomers?: PremiumCustomer[]
  canRegister?: boolean
  saving?: boolean
  registered?: boolean
   expectedDeposit: number | undefined
  originCurrency: string
  compact?: boolean
  onRegister?: (details: RegistrationDetails) => void
}) {


  const receiving = accounts.filter(a =>
    a.channel_id === origin && a.receive_enabled
  )

  const sending = accounts.filter(a =>
    a.channel_id === destination && a.send_enabled
  )


  const [accountId, setAccountId] = useState(
    receiving.find(a => a.favorite_receive)?.id
      ?? (receiving.length === 1
        ? receiving[0].id
        : '')
  )

  const [sendAccountId, setSendAccountId] = useState(
    sending.find(a => a.favorite_send)?.id
      ?? (sending.length === 1
        ? sending[0].id
        : '')
  )

  const [method, setMethod] = useState(destinationChannel === 'zelle' ? 'Zelle' : destinationChannel === 'paypal' ? 'PayPal' : destinationCurrency === 'USDT' ? 'Transferencia USDT' : '')
  const [beneficiary, setBeneficiary] = useState('')
  const [copied, setCopied] = useState('')
  
  const [customerId, setCustomerId] = useState('')
  const [paymentReference, setPaymentReference] = useState('')


  const account = receiving.find(
    a => a.id === accountId
  )

  const methods =
    destinationCurrency === 'VES'
      ? ['Pago movil', 'Transferencia bancaria']
      : destinationChannel === 'zelle'
        ? ['Zelle']
        : destinationChannel === 'paypal'
          ? ['PayPal']
          : destinationCurrency === 'USDT'
            ? ['Transferencia USDT']
            : ['Transferencia bancaria', 'Otro']

  async function copyText(value: string) {
    try {
      await navigator.clipboard.writeText(value)
      setCopied('Datos copiados correctamente.')
    } catch {
      setCopied('Selecciona y copia los datos manualmente.')
    }
  }

  return (

    <div className={compact ? "grid min-w-0 gap-3 sm:grid-cols-2" : "space-y-5 border-t border-zinc-700 pt-5"}>

      {customer === 'premium' && (
        <label className="block space-y-2">
          <span className="text-sm font-bold text-[#D4AF37]">
            Cliente Premium
          </span>

          <select
            value={customerId}
            onChange={e => setCustomerId(e.target.value)}
            className={field}
          >
            <option value="">
              Seleccionar cliente Premium
            </option>

            {premiumCustomers.map(c => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      )}

      <label className={compact ? "space-y-2" : "block space-y-2"}><span className="text-sm font-bold text-[#D4AF37]">Cuenta donde recibimos</span>

      <select
        value={accountId}
        onChange={e => setAccountId(e.target.value)}
        className={field}
        aria-label="Cuenta de recepcion"
      >

        <option value="">
          Seleccionar cuenta de recepcion
        </option>

        {receiving.map(a => (

          <option key={a.id} value={a.id}>
            {a.method_name} - {a.account_label}
          </option>

        ))}

      </select></label>

      {!receiving.length && (

        <p className="text-sm text-amber-400">

          No hay cuentas activas para recibir
          esta moneda.

          <a href="/bank-accounts"
            className="ml-2 underline">
            Configurar cuentas
          </a>

        </p>

      )}

    
      

      <label className="block space-y-2">

        <span className="text-sm">
          Metodo de envio
        </span>

        <select
          value={method}
          onChange={e => setMethod(e.target.value)}
          className={field}
        >

          <option value="">
            Seleccionar metodo
          </option>

          {methods.map(m => (

            <option key={m} value={m}>
              {m}
            </option>

          ))}

        </select>

      </label>

      <label className="block space-y-2">

        <span className="text-sm">
          Cuenta desde donde enviamos
        </span>

        <select
          value={sendAccountId}
          onChange={e => setSendAccountId(e.target.value)}
          className={field}
        >

          <option value="">
            Seleccionar cuenta de salida
          </option>

          {sending.map(a => (

            <option key={a.id} value={a.id}>
              {a.method_name} - {a.account_label}
            </option>

          ))}

        </select>

      </label>

      {!sending.length && (

        <p className="text-xs text-amber-400">
          No hay cuentas activas de salida
          para esta moneda.
        </p>

      )}

      <label className={compact ? "block space-y-2 sm:col-span-2" : "block space-y-2"}>

        <span className="text-sm font-bold">
          Datos del beneficiario
        </span>

        <textarea
          rows={compact ? 3 : 5}
          value={beneficiary}
          onChange={e => setBeneficiary(e.target.value)}
          maxLength={3000}
          className={field}
          placeholder={
            method === 'Pago movil'
              ? 'Pega aqui: banco, nombre, cedula y celular.'
              : method === 'Zelle'
                ? 'Pega aqui: nombre, correo o celular Zelle.'
                : 'Pega aqui todos los datos de la cuenta destino.'
          }
        />

      </label>

      <button
        type="button"
        disabled={!beneficiary.trim()}
        onClick={() => copyText(beneficiary)}
        className="flex min-h-11 w-fit items-center justify-center gap-2 rounded-lg border border-[#D4AF37]/50 px-3 py-2 text-xs font-semibold text-[#D4AF37] disabled:opacity-40"
      >

        <Copy className="h-4 w-4" />
        Copiar datos

      </button>

      {copied && (

        <p role="status" className="text-xs text-green-400">
          {copied}
        </p>

      )}

    
   
     
      <div className={compact ? "space-y-2 rounded-xl bg-[#242424] p-3 sm:col-span-2" : "space-y-3 rounded-xl bg-[#242424] p-4"}>

        <p className="font-bold text-green-400">
          Confirmar pago recibido
        </p>

        <p className="text-2xl font-bold">
          {expectedDeposit ?? '—'} {originCurrency}
        </p>

        <input
          value={paymentReference}
          onChange={e => setPaymentReference(e.target.value)}
          placeholder="Referencia bancaria (opcional)"
          maxLength={150}
          className={field}
          disabled={saving || registered}
        />

      </div>

      <button
        type="button"
        disabled={
          !canRegister ||
          saving ||
          registered ||
          !account ||
          !sending.some(a => a.id === sendAccountId) ||
          !method ||
          beneficiary.trim().length < 5 ||
          (customer === 'agent' && !agentId) ||
          (customer === 'premium' && !customerId) ||
                 (paymentReference.trim() !== '' &&
            paymentReference.trim().length < 3) ||
          expectedDeposit == null ||
          expectedDeposit <= 0
        }
        onClick={() => onRegister?.({
          agentId: customer === 'agent' ? agentId : '',
          customerId: customer === 'premium' ? customerId : '',
          receiveAccountId: accountId,
          sendAccountId,
          destinationMethod: method,
          beneficiaryDetails: beneficiary.trim(),
          paymentReference: paymentReference.trim(),
          paidAmount: Number(expectedDeposit),
        })}
        className="w-full rounded-xl bg-[#D4AF37] p-4 font-bold text-black disabled:cursor-not-allowed disabled:opacity-40 sm:col-span-2"
      >

        {saving
          ? 'REGISTRANDO...'
          : registered
            ? 'REMESA REGISTRADA'
            : 'REGISTRAR REMESA PAGADA'}

      </button>

      <p className="text-xs text-zinc-400 sm:col-span-2">
        El ingreso se contabiliza automáticamente.
        La remesa quedara pendiente de envio.
      </p>



    </div>

  )
}
