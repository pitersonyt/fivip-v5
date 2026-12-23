
'use server'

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

  if (!user || userError) {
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
    formData.get('phone_prefix') ?? ''
  ).trim() + String(formData.get('phone_local') ?? '').replace(/[\s()-]/g, '')

  if (fullName.length < 3 || fullName.length > 120) {
    return {
      error: 'Ingresa un nombre completo válido.',
      success: null,
    }
  }

  const document_country = String(formData.get('document_country') ?? '').trim()
  const document_type = String(formData.get('document_type') ?? '').trim()
  const document_number = String(formData.get('document_number') ?? '').trim().toUpperCase()
  if (!/^[A-Z]{2}$/.test(document_country) || document_type.length < 2 || document_type.length > 60 || !/^[A-Z0-9][A-Z0-9 .-]{2,39}$/.test(document_number)) return {error:'Completa los datos de tu documento.',success:null}
  if (!country || country.length > 80) {
    return {
      error: 'El país seleccionado no es válido.',
      success: null,
    }
  }

  if (
    !/^\+[1-9]\d{6,14}$/.test(whatsapp)
  ) {
    return {
      error: 'Ingresa tu WhatsApp con código internacional. Ejemplo: +51999999999.',
      success: null,
    }
  }

  const shippingAddress=String(formData.get("shipping_address")??"").trim()
  if(shippingAddress.length>300)return {error:"La dirección no puede superar 300 caracteres.",success:null}
  const { data, error } = await supabase
    .from('customer_profiles')
    .update({
      full_name: fullName,
      country: country || null,
      whatsapp,
      document_country,
      document_type,
      document_number,
      ...(formData.has("shipping_address")?{shipping_address:shippingAddress||null}:{}),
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
  revalidatePath('/clientes')
  revalidatePath('/cliente/cuenta')
  revalidatePath('/cliente/encomiendas')

  return {
    error: null,
    success: 'Tus datos se actualizaron correctamente.',
  }
}
