
'use server'

import { isCustomer } from '@/lib/customer-access'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'

export type CustomerProfileState = {
  error: string | null
  success: string | null
}

export async function updateCustomerProfile(
  _previousState: CustomerProfileState,
  formData: FormData
): Promise<CustomerProfileState> {

  const supabase = await createClient()

  if (!supabase) {
    return {
      error: 'Supabase no configurado.',
      success: null,
    }
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (!user || userError || !(await isCustomer(supabase))) {
    return {
      error: 'Debes iniciar sesión.',
      success: null,
    }
  }

  const fullName = String(
    formData.get('full_name') ?? ''
  ).trim().replace(/\s+/g, ' ')

  const country = String(
    formData.get('country') ?? ''
  ).trim()

  const whatsapp = String(
    formData.get('whatsapp') ?? ''
  ).trim().replace(/[\s()-]/g, '')

  if (fullName.length < 3 || fullName.length > 120) {
    return {
      error: 'Ingresa un nombre completo válido.',
      success: null,
    }
  }

  if (country.length > 80) {
    return {
      error: 'El país seleccionado no es válido.',
      success: null,
    }
  }

  if (
    whatsapp &&
    !/^\+[1-9]\d{6,14}$/.test(whatsapp)
  ) {
    return {
      error: 'Ingresa tu WhatsApp con código internacional. Ejemplo: +51999999999.',
      success: null,
    }
  }

  const { data, error } = await supabase
    .from('customer_profiles')
    .update({
      full_name: fullName,
      country: country || null,
      whatsapp: whatsapp || null,
    })
    .eq('id', user.id)
    .select('id')
    .maybeSingle()

  if (error || !data) {
    return {
      error: 'No se pudo actualizar el perfil.',
      success: null,
    }
  }

  revalidatePath('/cliente')


  return {
    error: null,
    success: 'Tus datos se actualizaron correctamente.',
  }
}
