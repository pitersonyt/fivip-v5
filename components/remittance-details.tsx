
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
}

export default function RemittanceDetails({
  accounts,
  agents,
  origin,
  destination,
  destinationCurrency,
  destinationChannel,
  customer,
  premiumCustomers = [],
  canRegister = false,
  saving = false,
  registered = false,
  onRegister,
}: {
  accounts: RemittanceAccount[]
  agents: RemittanceAgent[]
  origin: string
  destination: string
  destinationCurrency: string
  destinationChannel: string
  customer: string
  premiumCustomers?: PremiumCustomer[]
  canRegister?: boolean
  saving?: boolean
  registered?: boolean
  onRegister?: (details: RegistrationDetails) => void
}) {


  const receiving = accounts.filter(a =>
    a.channel_id === origin && a.receive_enabled
  )

  const sending = accounts.filter(a =>
    a.channel_id === destination && a.send_enabled
  )

  const [agentId, setAgentId] = useState('')
  const [accountId, setAccountId] = useState('')
  const [sendAccountId, setSendAccountId] = useState('')
  const [method, setMethod] = useState('')
  const [beneficiary, setBeneficiary] = useState('')
  const [copied, setCopied] = useState('')
  const [customerId, setCustomerId] = useState('')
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

    <div className="space-y-5 border-t border-zinc-700 pt-5">

      {customer === 'agent' && (

        <label className="block space-y-2">

          <span className="text-sm font-bold text-[#D4AF37]">
            Agente asignado
          </span>

          <select
            value={agentId}
            onChange={e => setAgentId(e.target.value)}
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

        </label>

      )}

    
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

      <h3 className="font-bold text-[#D4AF37]">

        1. Recibimos el dinero
      </h3>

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

      </select>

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

      {account && (

        <div className="space-y-3 rounded-xl bg-[#242424] p-4">

          <p className="font-bold text-[#D4AF37]">
            {account.method_name}
          </p>

          <div className="whitespace-pre-wrap break-words text-sm">

            {account.account_holder}

            {'\n'}

            {account.account_details}

            {account.instructions
              ? `\n${account.instructions}`
              : ''}

          </div>

          <button
            type="button"
            onClick={() => copyText(
              [
                account.method_name,
                account.account_holder,
                account.account_details,
                account.instructions,
              ].filter(Boolean).join('\n')
            )}
            className="flex items-center gap-2 rounded-lg border border-zinc-700 px-3 py-2 text-sm"
          >

            <Copy className="h-4 w-4" />
            Copiar datos de pago

          </button>

        </div>

      )}

      <h3 className="font-bold text-[#D4AF37]">
        2. Enviamos al beneficiario
      </h3>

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
          Cuenta FIVIP desde donde enviamos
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

      <label className="block space-y-2">

        <span className="text-sm font-bold">
          Datos del beneficiario
        </span>

        <textarea
          rows={5}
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
        className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#D4AF37]/50 p-3 text-sm font-bold text-[#D4AF37] disabled:opacity-40"
      >

        <Copy className="h-4 w-4" />
        COPIAR DATOS DEL BENEFICIARIO

      </button>

      {copied && (

        <p role="status" className="text-xs text-green-400">
          {copied}
        </p>

      )}

    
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
          (customer === 'premium' && !customerId)
        }
        onClick={() => onRegister?.({
          agentId: customer === 'agent' ? agentId : '',
          customerId: customer === 'premium' ? customerId : '',
          receiveAccountId: accountId,
          sendAccountId,
          destinationMethod: method,
          beneficiaryDetails: beneficiary.trim(),
        })}
        className="w-full rounded-xl bg-[#D4AF37] p-4 font-bold text-black disabled:cursor-not-allowed disabled:opacity-40"
      >
        {saving
          ? 'REGISTRANDO...'
          : registered
            ? 'REMESA REGISTRADA'
            : 'CONFIRMAR Y REGISTRAR REMESA'}
      </button>

      <p className="text-xs text-zinc-400">
        La remesa quedara pendiente de verificar pago.
        No se realizara ninguna transferencia automatica.
      </p>


    </div>

  )
}
