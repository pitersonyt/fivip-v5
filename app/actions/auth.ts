'use server'

import {safeFazzilLink} from '@/lib/fazzil-links'
import {safeShipmentPaymentLink} from '@/lib/shipment-payment-links'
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
  const next=formData.get('next')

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
    await supabase.auth.signOut({ scope: 'local' })

    return {
      error: 'No se pudieron verificar los permisos.'
    }
  }

   if (isAdmin === true) {
    redirect(safeShipmentPaymentLink(next,'manager')??safeFazzilLink(next,'manager')??'/dashboard')
  }
  const { data: agents, error: agentError } =
    await supabase.rpc('fivip_my_agent_access')

  if (agentError || !Array.isArray(agents)) {
    await supabase.auth.signOut({ scope: 'local' })

    return {
      error: 'No se pudieron verificar los permisos de agente.'
    }
  }

  if (agents.length > 0) {
    redirect('/agente')
  }
  const { data: companies, error: companyError } =
    await supabase.rpc('fivip_my_company_access')

  if (companyError || !Array.isArray(companies)) {
    await supabase.auth.signOut({ scope: 'local' })

    return {
      error: 'No se pudieron verificar los permisos empresariales.'
    }
  }

  if (companies.length > 0) {
    redirect('/empresa')
  }

  const {data:currentUser}=await supabase.auth.getUser()
  const referral=currentUser.user?.user_metadata?.referral_code
  if(typeof referral==='string'&&/^[0-9a-f-]{36}$/i.test(referral))await supabase.rpc('fivip_claim_referral',{p_code:referral})
  redirect((typeof next==='string'&&/^\/tienda\/[a-z0-9][a-z0-9-]{2,39}$/.test(next)?next:null)??safeShipmentPaymentLink(next,'customer')??safeFazzilLink(next,'customer')??'/cliente')
}

export async function signOut() {
  const supabase = await createClient()

  if (supabase) {
    await supabase.auth.signOut({ scope: 'local' })
  }

  redirect('/login')
}

export type RegistrationState = {
  error: string | null
  message?: string
  email?: string
}

export async function registerCustomer(
  _prev: RegistrationState,
  formData: FormData
): Promise<RegistrationState> {

  const fullName = String(
    formData.get('full_name') ?? ''
  ).trim()

  const email = String(
    formData.get('email') ?? ''
  ).trim().toLowerCase()

  const password = String(
    formData.get('password') ?? ''
  )

  const confirmPassword = String(
    formData.get('confirm_password') ?? ''
  )

  if (
    fullName.length < 3 ||
    fullName.length > 120 ||
    !email ||
    !password
  ) {
    return {
      error: 'Completa correctamente tus datos.'
    }
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return {
      error: 'Ingresa un correo válido.'
    }
  }

  if (password.length < 8) {
    return {
      error: 'La contraseña debe tener al menos 8 caracteres.'
    }
  }

  if (password !== confirmPassword) {
    return {
      error: 'Las contraseñas no coinciden.'
    }
  }

  const supabase = await createClient()

  if (!supabase) {
    return {
      error: 'El registro no está disponible.'
    }
  }

  const referral=String(formData.get("referral")??"")
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: fullName,
        referral_code: /^[0-9a-f-]{36}$/i.test(referral)?referral:undefined
      }
    }
  })

  if (error) {
    return {
      error: 'No se pudo completar el registro. Verifica tus datos o inténtalo más tarde.'
    }
  }

  if (data.session) {
    await supabase.auth.signOut({ scope: 'local' })

    return {
      error: 'El registro requiere confirmación de correo.'
    }
  }

  return {
    error: null,
    email,
    message: 'Si el registro está disponible, recibirás un código de verificación en tu correo.'
  }
}

export async function verifyCustomerCode(
  _prev: RegistrationState,
  formData: FormData
): Promise<RegistrationState> {

  const email = String(
    formData.get('email') ?? ''
  ).trim().toLowerCase()

  const token = String(
    formData.get('token') ?? ''
  ).trim()

  if (!email || !/^\d{6}$/.test(token)) {
    return {
      error: 'Ingresa el código de 6 dígitos.',
      email
    }
  }

  const supabase = await createClient()

  if (!supabase) {
    return {
      error: 'La verificación no está disponible.',
      email
    }
  }

  const { data, error } = await supabase.auth.verifyOtp({
    email,
    token,
    type: 'email'
  })

  if (error || !data.session) {
    return {
      error: 'Código incorrecto o vencido.',
      email
    }
  }

  const {
    data: isAdmin,
    error: roleError
  } = await supabase.rpc('fivip_is_super_admin')

  if (roleError || typeof isAdmin !== 'boolean') {
    await supabase.auth.signOut({ scope: 'local' })

    return {
      error: 'No se pudieron verificar los permisos.',
      email
    }
  }

  if (isAdmin === true) {
    redirect('/dashboard')
  }
  const { data: agents, error: agentError } =
    await supabase.rpc('fivip_my_agent_access')

  if (agentError || !Array.isArray(agents)) {
    await supabase.auth.signOut({ scope: 'local' })

    return {
      error: 'No se pudieron verificar los permisos de agente.',
      email
    }
  }

  if (agents.length > 0) {
    redirect('/agente')
  }
  const referral=data.user?.user_metadata?.referral_code
  if(typeof referral==='string'&&/^[0-9a-f-]{36}$/i.test(referral))await supabase.rpc('fivip_claim_referral',{p_code:referral})
  redirect('/cliente')
}

export async function resendCustomerCode(
  _prev: RegistrationState,
  formData: FormData
): Promise<RegistrationState> {

  const email = String(
    formData.get('email') ?? ''
  ).trim().toLowerCase()

  if (!email) {
    return {
      error: 'Ingresa tu correo electrónico.'
    }
  }

  const supabase = await createClient()

  if (!supabase) {
    return {
      error: 'El servicio no está disponible.',
      email
    }
  }

  const { error } = await supabase.auth.resend({
    type: 'signup',
    email
  })

  if (error) {
    return {
      error: 'No se pudo reenviar el código. Inténtalo más tarde.',
      email
    }
  }

  return {
    error: null,
    email,
    message: 'Si tienes un registro pendiente, recibirás un nuevo código.'
  }
}
