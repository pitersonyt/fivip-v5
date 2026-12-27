
'use client'

import { useActionState, useEffect, useState } from 'react'
import Link from 'next/link'
import {
  UserPlus,
  ShieldCheck,
  Mail,
  ArrowLeft,
  Loader2,
} from 'lucide-react'

import { BrandLogo } from '@/components/brand-logo'

import {
  registerCustomer,
  verifyCustomerCode,
  resendCustomerCode,
  type RegistrationState,
} from '@/app/actions/auth'

const initialState: RegistrationState = {
  error: null,
}

const inputClass =
  'w-full rounded-xl border border-zinc-700 bg-[#202020] px-4 py-3 text-sm text-white outline-none placeholder:text-zinc-500 focus:border-[#D4AF37]'

const buttonClass =
  'flex w-full items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-4 py-4 font-bold text-[#101010] transition hover:bg-[#E5C458] disabled:opacity-50'

function VerificationForm({ email }: { email: string }) {
  const [verifyState, verifyAction, verifying] =
    useActionState(verifyCustomerCode, initialState)

  const [resendState, resendAction, resending] =
    useActionState(resendCustomerCode, initialState)

  return (
    <div className="space-y-5">

      <div className="text-center">
        <ShieldCheck className="mx-auto mb-4 h-14 w-14 text-[#D4AF37]" />

        <h1 className="text-2xl font-bold">
          Confirma tu cuenta
        </h1>

        <p className="mt-3 text-sm text-zinc-400">
          Revisa si recibiste un código de seguridad en:
        </p>

        <p className="mt-2 break-all font-semibold text-[#D4AF37]">
          {email}
        </p>
      </div>

      <form action={verifyAction} className="space-y-4">

        <input type="hidden" name="email" value={email} />

        <label htmlFor="token" className="block text-center text-sm text-[#D4AF37]">
          Código de verificación
        </label>

        <input
          id="token"
          name="token"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          minLength={6}
          pattern="[0-9]{6}"
          placeholder="000000"
          required
          className="w-full rounded-xl border border-[#D4AF37]/40 bg-[#292216] px-3 py-5 text-center text-3xl font-bold tracking-[0.35em] text-[#D4AF37] outline-none"
        />

        {verifyState.error && (
          <p role="alert" className="rounded-lg bg-red-950 p-3 text-sm text-red-300">
            {verifyState.error}
          </p>
        )}

        <button
          type="submit"
          disabled={verifying || resending}
          className={buttonClass}
        >
          {verifying ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <ShieldCheck className="h-5 w-5" />
          )}

          {verifying
            ? 'Verificando...'
            : 'Confirmar mi cuenta'}
        </button>

      </form>

      <div className="border-t border-zinc-800 pt-5 text-center">

        <p className="mb-3 text-sm text-zinc-400">
          ¿No recibiste el código?
        </p>

        <form action={resendAction}>
          <input type="hidden" name="email" value={email} />

          <button
            type="submit"
            disabled={resending || verifying}
            className="text-sm font-semibold text-[#D4AF37] disabled:opacity-50"
          >
            {resending
              ? 'Enviando código...'
              : 'Reenviar código de seguridad'}
          </button>
        </form>

        {resendState.message && (
          <p role="status" className="mt-3 rounded-lg bg-green-950 p-3 text-sm text-green-300">
            {resendState.message}
          </p>
        )}

        {resendState.error && (
          <p role="alert" className="mt-3 rounded-lg bg-red-950 p-3 text-sm text-red-300">
            {resendState.error}
          </p>
        )}

        <p className="mt-4 text-xs text-zinc-500">
          Revisa también tu carpeta de correo no deseado.
        </p>

      </div>

    </div>
  )
}

export default function RegistroPage() {

  const [state, formAction, pending] =
    useActionState(registerCustomer, initialState)
  const [referral,setReferral]=useState('')
  useEffect(()=>{const ref=new URLSearchParams(window.location.search).get('ref')??'';if(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ref))setReferral(ref)},[])


  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#101010] px-4 py-8 text-white">

      <div className="w-full max-w-md">

        <div className="mb-7 flex justify-center">
          <BrandLogo />
        </div>

        <div className="rounded-2xl border border-[#D4AF37]/30 bg-[#181818] p-5 shadow-xl sm:p-8">

          {!state.error && state.email ? (

            <VerificationForm email={state.email} />

          ) : (

            <>

              <div className="mb-7 text-center">

                <UserPlus className="mx-auto mb-4 h-12 w-12 text-[#D4AF37]" />

                <h1 className="text-2xl font-bold">
                  Crea tu cuenta
                </h1>

                <p className="mt-2 text-sm text-zinc-400">
                  Bienvenido a la comunidad FIVIP
                </p>

                <p className="mt-3 text-xs font-semibold text-[#D4AF37]">
                  Registro gratuito · Membresía STANDARD
                </p>

              </div>

              <form action={formAction} className="space-y-4"><input type="hidden" name="referral" value={referral}/>{referral&&<p className="text-sm text-[#D4AF37]">Invitación FIVIP recibida</p>}

                <div>
                  <label htmlFor="full_name" className="mb-2 block text-sm text-[#D4AF37]">
                    Nombres y apellidos
                  </label>

                  <input
                    id="full_name"
                    name="full_name"
                    type="text"
                    autoComplete="name"
                    placeholder="Ingresa tu nombre completo"
                    minLength={3}
                    maxLength={120}
                    required
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="email" className="mb-2 block text-sm text-[#D4AF37]">
                    Correo electrónico
                  </label>

                  <input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    placeholder="correo@ejemplo.com"
                    required
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="password" className="mb-2 block text-sm text-[#D4AF37]">
                    Contraseña
                  </label>

                  <input
                    id="password"
                    name="password"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Mínimo 8 caracteres"
                    minLength={8}
                    required
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="confirm_password" className="mb-2 block text-sm text-[#D4AF37]">
                    Confirmar contraseña
                  </label>

                  <input
                    id="confirm_password"
                    name="confirm_password"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Repite tu contraseña"
                    minLength={8}
                    required
                    className={inputClass}
                  />
                </div>

                {state.error && (
                  <p role="alert" className="rounded-lg bg-red-950 p-3 text-sm text-red-300">
                    {state.error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={pending}
                  className={buttonClass}
                >
                  {pending ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <UserPlus className="h-5 w-5" />
                  )}

                  {pending
                    ? 'Creando cuenta...'
                    : 'Crear mi cuenta'}
                </button>

              </form>

              <div className="mt-5 flex items-center justify-center gap-2 text-xs text-zinc-500">

                <Mail className="h-4 w-4" />

                Verificación segura por correo electrónico

              </div>

            </>

          )}

          <div className="mt-6 border-t border-zinc-800 pt-5 text-center">

            <Link
              href="/login"
              className="inline-flex items-center justify-center gap-2 text-sm font-semibold text-[#D4AF37]"
            >
              <ArrowLeft className="h-4 w-4" />
              Volver a iniciar sesión
            </Link>

          </div>

        </div>

        <footer className="mt-6 text-center">

          <p className="text-xs font-semibold text-[#D4AF37]">
            CORPORATIVO FIVIP SAC
          </p>

          <p className="mt-2 text-xs text-zinc-500">
            Conectando personas, servicios y oportunidades.
          </p>

          <p className="mt-3 text-xs text-zinc-600">
            FIVIP PRO V6 - SUPER APP
          </p>

        </footer>

      </div>

    </main>
  )
}
