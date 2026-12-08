
'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'

export type PaymentMethodActionState = {
  error: string | null
  success: string | null
}

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function updatePaymentMethod(
  _prev: PaymentMethodActionState,
  formData: FormData
): Promise<PaymentMethodActionState> {

  const supabase = await createClient()

  if (!supabase) {
    return {
      error: 'Supabase V6 no configurado.',
      success: null,
    }
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (!user || userError) {
    return {
      error: 'Debes iniciar sesion.',
      success: null,
    }
  }

  const {
    data: isAdmin,
    error: roleError,
  } = await supabase.rpc('fivip_is_super_admin')

  if (roleError || isAdmin !== true) {
    return {
      error: 'Acceso no autorizado.',
      success: null,
    }
  }

  const methodId = String(
    formData.get('method_id') ?? ''
  ).trim()

  const activeValue = String(
    formData.get('active') ?? ''
  )

  if (!uuidPattern.test(methodId)) {
    return {
      error: 'Metodo de pago no valido.',
      success: null,
    }
  }

  if (
    activeValue !== 'true' &&
    activeValue !== 'false'
  ) {
    return {
      error: 'Estado no valido.',
      success: null,
    }
  }

  const active = activeValue === 'true'

  const { data, error } = await supabase
    .from('payment_methods')
    .update({ active })
    .eq('id', methodId)
    .select('id, method_name, active')
    .maybeSingle()

  if (error || !data) {
    return {
      error: 'No se pudo actualizar el metodo de pago.',
      success: null,
    }
  }

  revalidatePath('/metodos-pago')
  revalidatePath('/clientes')
  revalidatePath('/cliente')

  return {
    error: null,
    success: active
      ? `${data.method_name} habilitado correctamente.`
      : `${data.method_name} deshabilitado correctamente.`,
  }
}
