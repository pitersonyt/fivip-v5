
'use client'

import { useActionState, useState } from 'react'
import { UserCircle, Save, Loader2 } from 'lucide-react'

import {
  updateCustomerProfile,
  type CustomerProfileState,
} from '@/app/actions/customer-profile'

type Props = {
  fullName?: string | null
  country?: string | null
  whatsapp?: string | null
}

const initialState: CustomerProfileState = {
  error: null,
  success: null,
}

export function CustomerProfileForm({
  fullName,
  country,
  whatsapp,
}: Props) {

  const [state, formAction, pending] = useActionState(
    updateCustomerProfile,
    initialState
  )

  const [name, setName] = useState(fullName ?? '')
  const [countryValue, setCountryValue] = useState(country ?? '')
  const [phone, setPhone] = useState(whatsapp ?? '')

  const inputClass =
    'w-full rounded-xl border border-zinc-700 bg-[#202020] px-4 py-3 text-sm text-white outline-none focus:border-[#D4AF37]'

  return (
    <div className="rounded-2xl border border-[#D4AF37]/30 bg-[#171717] p-5">

      <div className="mb-5 flex items-center gap-3">

        <UserCircle className="h-9 w-9 text-[#D4AF37]" />

        <div>
          <h3 className="font-bold text-[#D4AF37]">
            Editar mi perfil
          </h3>

          <p className="text-xs text-zinc-400">
            Mis datos personales
          </p>
        </div>

      </div>

      <form action={formAction} className="space-y-4">

        <div className="space-y-2">

          <label
            htmlFor="profile-full-name"
            className="text-sm text-[#D4AF37]"
          >
            Nombres y apellidos
          </label>

          <input
            id="profile-full-name"
            name="full_name"
            type="text"
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nombre completo"
            minLength={3}
            maxLength={120}
            required
            disabled={pending}
            className={inputClass}
          />

        </div>

        <div className="space-y-2">

          <label
            htmlFor="profile-country"
            className="text-sm text-[#D4AF37]"
          >
            País de residencia
          </label>

          <input
            id="profile-country"
            name="country"
            type="text"
            autoComplete="country-name"
            value={countryValue}
            onChange={(e) => setCountryValue(e.target.value)}
            placeholder="Ejemplo: Perú"
            maxLength={80}
            disabled={pending}
            className={inputClass}
          />

        </div>

        <div className="space-y-2">

          <label
            htmlFor="profile-whatsapp"
            className="text-sm text-[#D4AF37]"
          >
            Teléfono / WhatsApp
          </label>

          <input
            id="profile-whatsapp"
            name="whatsapp"
            type="tel"
            autoComplete="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+51999999999"
            maxLength={30}
            disabled={pending}
            className={inputClass}
          />

          <p className="text-xs text-zinc-400">
            Incluye el código internacional de tu país.
          </p>

        </div>

        {state.error && (
          <p
            role="alert"
            className="rounded-lg bg-red-950 p-3 text-sm text-red-300"
          >
            {state.error}
          </p>
        )}

        {state.success && (
          <p
            role="status"
            className="rounded-lg bg-green-950 p-3 text-sm text-green-300"
          >
            {state.success}
          </p>
        )}

        <button
          type="submit"
          disabled={pending || name.trim().length < 3}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-4 py-3 font-bold text-black disabled:opacity-50"
        >

          {pending ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <Save className="h-5 w-5" />
          )}

          {pending
            ? 'Guardando...'
            : 'Guardar mis datos'}

        </button>

      </form>

      <p className="mt-4 text-center text-xs text-zinc-500">
        Tus datos personales están protegidos.
      </p>

    </div>
  )
}
