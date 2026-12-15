'use server'

import { isCustomer } from '@/lib/customer-access'
import { createClient } from '@supabase/supabase-js'

export type RecoveryState = {
  ok: boolean
  error: string | null
}

function createRecoveryClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!url || !key) {
    return null
  }

  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  })
}

export async function requestPasswordReset(
  _prev: RecoveryState,
  formData: FormData
): Promise<RecoveryState> {

  const email = String(
    formData.get('email') ?? ''
  ).trim().toLowerCase()

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return {
      ok: false,
      error: 'Ingresa un correo electrónico válido.',
    }
  }

  const supabase = createRecoveryClient()

  if (!supabase) {
    return {
      ok: false,
      error: 'El servicio no está disponible.',
    }
  }

  const { error } =
    await supabase.auth.resetPasswordForEmail(email)

  if (error) {
    console.warn(
      'FIVIP recovery request:',
      error.code ?? 'auth_error'
    )
  }

  return {
    ok: true,
    error: null,
  }
}

export async function resetPasswordWithOtp(
  _prev: RecoveryState,
  formData: FormData
): Promise<RecoveryState> {

  const email = String(
    formData.get('email') ?? ''
  ).trim().toLowerCase()

  const token = String(
    formData.get('token') ?? ''
  ).trim()

  const password = String(
    formData.get('password') ?? ''
  )

  const confirmPassword = String(
    formData.get('confirmPassword') ?? ''
  )

  if (!email || !/^\d{6}$/.test(token)) {
    return {
      ok: false,
      error: 'Ingresa el correo y el código de 6 dígitos.',
    }
  }

  if (password.length < 8) {
    return {
      ok: false,
      error: 'La contraseña debe tener mínimo 8 caracteres.',
    }
  }

  if (password !== confirmPassword) {
    return {
      ok: false,
      error: 'Las contraseñas no coinciden.',
    }
  }

  const supabase = createRecoveryClient()

  if (!supabase) {
    return {
      ok: false,
      error: 'El servicio no está disponible.',
    }
  }

  const { data, error: otpError } =
    await supabase.auth.verifyOtp({
      email,
      token,
      type: 'recovery',
    })

  if (otpError || !data.session || !data.user) {
    return {
      ok: false,
      error: 'Código incorrecto o vencido.',
    }
  }

  if (!(await isCustomer(supabase))) {
    await supabase.auth.signOut({ scope: 'local' })
    return { ok: false, error: 'No se pudo recuperar una cuenta de cliente.' }
  }

  const { error: updateError } =
    await supabase.auth.updateUser({
      password,
    })

  if (updateError) {
    await supabase.auth.signOut({
      scope: 'local',
    })

    return {
      ok: false,
      error: 'No se pudo cambiar la contraseña. Solicita un nuevo código.',
    }
  }

  const { error: signOutError } =
    await supabase.auth.signOut({
      scope: 'global',
    })

  if (signOutError) {
    console.warn('FIVIP recovery sign-out failed')
  }

  return {
    ok: true,
    error: null,
  }
}
