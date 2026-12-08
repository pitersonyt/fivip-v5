'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export type SignInState = {
  error: string | null
}

export async function signIn(
  _prev: SignInState,
  formData: FormData
): Promise<SignInState> {

  const email = String(formData.get('email') ?? '').trim()
  const password = String(formData.get('password') ?? '')

  if (!email || !password) {
    return {
      error: 'El correo y la contraseña son obligatorios.'
    }
  }

  const supabase = await createClient()

  if (!supabase) {
    return {
      error: 'La autenticación no está disponible.'
    }
  }

  const { error } = await supabase.auth.signInWithPassword({
    email,
    password
  })

  if (error) {
    return {
      error: 'Correo electrónico o contraseña incorrectos.'
    }
  }

  const {
    data: isAdmin,
    error: roleError
  } = await supabase.rpc('fivip_is_super_admin')

  if (roleError || typeof isAdmin !== 'boolean') {
    await supabase.auth.signOut()

    return {
      error: 'No se pudieron verificar los permisos.'
    }
  }

  if (isAdmin === true) {
    redirect('/dashboard')
  }

  redirect('/cliente')
}

export async function signOut() {
  const supabase = await createClient()

  if (supabase) {
    await supabase.auth.signOut()
  }

  redirect('/login')
}
