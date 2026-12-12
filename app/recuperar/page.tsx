'use client'

import { useActionState, useState } from 'react'
import Link from 'next/link'
import {
  LockKeyhole,
  Mail,
  ShieldCheck,
  ArrowLeft,
  CheckCircle,
  Loader2,
} from 'lucide-react'

import { BrandLogo } from '@/components/brand-logo'

import {
  requestPasswordReset,
  resetPasswordWithOtp,
  type RecoveryState,
} from '@/app/actions/password-recovery'

const initialState: RecoveryState = {
  ok: false,
  error: null,
}

const inputClass =
  'w-full rounded-xl border border-zinc-700 bg-[#202020] px-4 py-3 text-sm text-white outline-none placeholder:text-zinc-500 focus:border-[#D4AF37]'

const buttonClass =
  'flex w-full items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-4 py-4 font-bold text-[#101010] hover:bg-[#E5C458] disabled:opacity-50'

const labelClass =
  'mb-2 block text-sm text-[#D4AF37]'

function ResetForm({ email }: { email: string }) {

  const [state, action, pending] =
    useActionState(resetPasswordWithOtp, initialState)

  const [resend, resendAction, resending] =
    useActionState(requestPasswordReset, initialState)

  if (state.ok) {
    return (
      <div className="space-y-5 text-center">

        <CheckCircle className="mx-auto h-16 w-16 text-green-500" />

        <h1 className="text-2xl font-bold">
          Contraseña actualizada
        </h1>

        <p className="text-sm text-zinc-400">
          Tu contraseña fue cambiada correctamente.
          Ya puedes iniciar sesión con tu nueva contraseña.
        </p>

        <Link href="/login" className={buttonClass}>
          Iniciar sesión
        </Link>

      </div>
    )
  }

  return (
    <div className="space-y-5">

      <div className="text-center">

        <ShieldCheck className="mx-auto mb-4 h-14 w-14 text-[#D4AF37]" />

        <h1 className="text-2xl font-bold">
          Nueva contraseña
        </h1>

        <p className="mt-3 text-sm text-zinc-400">
          Si tu correo está registrado, recibirás
          un código de seguridad en:
        </p>

        <p className="mt-2 break-all font-semibold text-[#D4AF37]">
          {email}
        </p>

      </div>

      <form action={action} className="space-y-4">

        <input
          type="hidden"
          name="email"
          value={email}
        />

        <div>

          <label
            htmlFor="token"
            className={labelClass}
          >
            Código de seguridad
          </label>

          <input
            id="token"
            name="token"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            minLength={6}
            maxLength={6}
            pattern="[0-9]{6}"
            placeholder="000000"
            required
            className="w-full rounded-xl border border-[#D4AF37]/40 bg-[#292216] px-3 py-5 text-center text-3xl font-bold tracking-[0.30em] text-[#D4AF37] outline-none"
          />

        </div>

        <div>

          <label
            htmlFor="password"
            className={labelClass}
          >
            Nueva contraseña
          </label>

          <input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            placeholder="Mínimo 8 caracteres"
            required
            className={inputClass}
          />

        </div>

        <div>

          <label
            htmlFor="confirmPassword"
            className={labelClass}
          >
            Confirmar nueva contraseña
          </label>

          <input
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            minLength={8}
            placeholder="Repite tu nueva contraseña"
            required
            className={inputClass}
          />

        </div>

        {state.error && (
          <p
            role="alert"
            className="rounded-lg bg-red-950 p-3 text-sm text-red-300"
          >
            {state.error}
          </p>
        )}

        <button
          type="submit"
          disabled={pending || resending}
          className={buttonClass}
        >

          {pending ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <ShieldCheck className="h-5 w-5" />
          )}

          {pending
            ? 'Actualizando contraseña...'
            : 'Cambiar mi contraseña'}

        </button>

      </form>

      <div className="border-t border-zinc-800 pt-5 text-center">

        <p className="mb-3 text-sm text-zinc-400">
          ¿No recibiste el código?
        </p>

        <form action={resendAction}>

          <input
            type="hidden"
            name="email"
            value={email}
          />

          <button
            type="submit"
            disabled={resending || pending}
            className="text-sm font-semibold text-[#D4AF37] disabled:opacity-50"
          >
            {resending
              ? 'Solicitando código...'
              : 'Reenviar código de seguridad'}
          </button>

        </form>

        {resend.ok && !resending && (
          <p
            role="status"
            className="mt-3 rounded-lg bg-green-950 p-3 text-sm text-green-300"
          >
            Solicitud procesada.
            Si tu correo está registrado,
            revisa tu bandeja de entrada.
          </p>
        )}

        {resend.error && (
          <p
            role="alert"
            className="mt-3 text-sm text-red-300"
          >
            {resend.error}
          </p>
        )}

        <p className="mt-3 text-xs text-zinc-500">
          Revisa también la carpeta de correo no deseado.
        </p>

        <a
          href="/recuperar"
          className="mt-4 inline-block text-xs text-[#D4AF37]"
        >
          Usar otro correo electrónico
        </a>

      </div>

    </div>
  )
}

export default function RecuperarPage() {

  const [email, setEmail] = useState('')

  const [state, action, pending] =
    useActionState(requestPasswordReset, initialState)

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#101010] px-4 py-8 text-white">

      <div className="w-full max-w-md">

        <div className="mb-7 flex justify-center">
          <BrandLogo />
        </div>

        <div className="rounded-2xl border border-[#D4AF37]/30 bg-[#181818] p-5 shadow-xl sm:p-8">

          {state.ok ? (

            <ResetForm
              email={email.trim().toLowerCase()}
            />

          ) : (

            <>

              <div className="mb-7 text-center">

                <LockKeyhole className="mx-auto mb-4 h-12 w-12 text-[#D4AF37]" />

                <h1 className="text-2xl font-bold">
                  Recupera tu contraseña
                </h1>

                <p className="mt-3 text-sm text-zinc-400">
                  Ingresa tu correo electrónico para
                  solicitar un código de seguridad.
                </p>

              </div>

              <form
                action={action}
                className="space-y-5"
              >

                <div>

                  <label
                    htmlFor="email"
                    className={labelClass}
                  >
                    Correo electrónico
                  </label>

                  <input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) =>
                      setEmail(e.target.value)
                    }
                    placeholder="correo@ejemplo.com"
                    readOnly={pending}
                    required
                    className={inputClass}
                  />

                </div>

                {state.error && (
                  <p
                    role="alert"
                    className="rounded-lg bg-red-950 p-3 text-sm text-red-300"
                  >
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
                    <Mail className="h-5 w-5" />
                  )}

                  {pending
                    ? 'Solicitando código...'
                    : 'Enviar código de seguridad'}

                </button>

              </form>

            </>

          )}

          <div className="mt-6 border-t border-zinc-800 pt-5 text-center">

            <Link
              href="/login"
              className="inline-flex items-center gap-2 text-sm font-semibold text-[#D4AF37]"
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
