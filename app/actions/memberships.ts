
'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'

export type MembershipActionState = {
  error: string | null
  success: string | null
  expiresAt?: string
}

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function fail(message: string): MembershipActionState {
  return {
    error: message,
    success: null,
  }
}

export async function activatePremium(
  _prev: MembershipActionState,
  formData: FormData
): Promise<MembershipActionState> {

  const supabase = await createClient()

  if (!supabase) {
    return fail('Supabase V6 no configurado.')
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (!user || userError) {
    return fail('Debes iniciar sesion.')
  }

  const {
    data: isAdmin,
    error: roleError,
  } = await supabase.rpc('fivip_is_super_admin')

  if (roleError || isAdmin !== true) {
    return fail('Acceso no autorizado.')
  }

  const userId = String(
    formData.get('user_id') ?? ''
  ).trim()

  const months = Number(
    formData.get('months')
  )

  const methodId = String(
    formData.get('method_id') ?? ''
  ).trim()

  const reference = String(
    formData.get('reference') ?? ''
  ).trim()

  const courtesy =
    formData.get('courtesy') === 'on'

  const confirmed =
    formData.get('confirmed') === 'on'

  let rate = 1
  let selectedMethod: string | null = null

  if (!uuidPattern.test(userId)) {
    return fail('Selecciona un cliente valido.')
  }

  if (
    !Number.isInteger(months) ||
    months < 1 ||
    months > 24
  ) {
    return fail('Selecciona entre 1 y 24 meses.')
  }

  if (!reference || reference.length > 100) {
    return fail('Ingresa una referencia valida.')
  }

  if (!confirmed) {
    return fail('Debes confirmar la operacion.')
  }

  if (!courtesy) {

    if (!uuidPattern.test(methodId)) {
      return fail('Selecciona un metodo de pago.')
    }

    const {
      data: method,
      error: methodError,
    } = await supabase
      .from('payment_methods')
      .select('id, currency, active')
      .eq('id', methodId)
      .eq('active', true)
      .maybeSingle()

    if (methodError || !method) {
      return fail(
        'El metodo de pago no esta disponible.'
      )
    }

    selectedMethod = method.id

    if (method.currency !== 'USD') {

      rate = Number(formData.get('rate'))

      if (
        !Number.isFinite(rate) ||
        rate <= 0 ||
        rate >= 10000000000
      ) {
        return fail(
          'Ingresa una tasa de conversion valida.'
        )
      }

    }
  }

  const {
    data: expiresAt,
    error,
  } = await supabase.rpc(
    'fivip_activate_premium',
    {
      p_user_id: userId,
      p_months: months,
      p_method_id: selectedMethod,
      p_rate: rate,
      p_reference: reference,
      p_courtesy: courtesy,
    }
  )

  if (error) {

    if (
      error.code === '23505' ||
      error.message.includes(
        'Referencia ya registrada'
      )
    ) {
      return fail(
        'Esta referencia de pago ya fue registrada.'
      )
    }

    console.error(
      'Error activando Premium:',
      error.code
    )

    return fail(
      'No se pudo activar Premium. Verifica la operacion.'
    )
  }

  revalidatePath('/clientes')
  revalidatePath('/cliente')

  return {
    error: null,
    success: courtesy
      ? 'Membresia de cortesia activada correctamente.'
      : 'Membresia Premium activada correctamente.',
    expiresAt: String(expiresAt),
  }
}
