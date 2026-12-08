
'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'

export type FivipPointsActionState = {
  error: string | null
  success: string | null
}

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function adjustFivipPoints(
  _prev: FivipPointsActionState,
  formData: FormData
): Promise<FivipPointsActionState> {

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

  const userId = String(
    formData.get('user_id') ?? ''
  ).trim()

  const type = String(
    formData.get('movement_type') ?? ''
  )

  const points = Number(
    formData.get('points') ?? 0
  )

  const reference = String(
    formData.get('reference') ?? ''
  ).trim()

  const description = String(
    formData.get('description') ?? ''
  ).trim()

  if (!uuidPattern.test(userId)) {
    return {
      error: 'Cliente no valido.',
      success: null,
    }
  }

  if (
    type !== 'TEST_CREDIT' &&
    type !== 'TEST_DEBIT'
  ) {
    return {
      error: 'Tipo de movimiento no valido.',
      success: null,
    }
  }

  if (
    !Number.isSafeInteger(points) ||
    points <= 0 ||
    points > 2147483647
  ) {
    return {
      error: 'Ingresa una cantidad entera de puntos valida.',
      success: null,
    }
  }

  if (!reference || !description) {
    return {
      error: 'La referencia y el motivo son obligatorios.',
      success: null,
    }
  }

  const { data, error } = await supabase.rpc(
    'fivip_adjust_test_points',
    {
      p_user_id: userId,
      p_type: type,
      p_points: points,
      p_reference: reference,
      p_description: description,
    }
  )

  if (error) {

    if (error.code === '23505') {
      return {
        error: 'Esta referencia ya fue registrada.',
        success: null,
      }
    }

    if (
      error.message
        .toLowerCase()
        .includes('puntos insuficientes')
    ) {
      return {
        error: 'El cliente no tiene suficientes FP.',
        success: null,
      }
    }

    return {
      error: 'No se pudo registrar el movimiento.',
      success: null,
    }
  }

  revalidatePath('/clientes')
  revalidatePath('/cliente')

  return {
    error: null,
    success:
      type === 'TEST_CREDIT'
        ? `Puntos agregados. Nuevo saldo: ${data} FP.`
        : `Puntos descontados. Nuevo saldo: ${data} FP.`,
  }
}
