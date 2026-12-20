'use server'
import { createClient } from '@/lib/supabase/server'
import { isCustomer } from '@/lib/customer-access'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

import {prepareAuthenticatedPackages} from '@/lib/fob-intake'
import {ValidationError} from '@/lib/form-utils'
export async function submitShipping(_prev: {error: string | null}, form: FormData): Promise<{error: string | null}> {
  const db = await createClient()
  if (!db || !(await isCustomer(db))) return {error:'Inicia sesión nuevamente.'}
  const keys=['remitente_nombre','remitente_documento','remitente_telefono','remitente_direccion','destinatario_nombre','destinatario_documento','destinatario_telefono','agencia_zoom_id','delivery_mode','delivery_address','destinatario_estado','destinatario_ciudad']
  const details=Object.fromEntries(keys.map(k=>[k,String(form.get(k)??'').trim()]))
  let prepared:Awaited<ReturnType<typeof prepareAuthenticatedPackages>>
 try{prepared=await prepareAuthenticatedPackages(form)}catch(e){return {error:e instanceof ValidationError?e.message:'Revisa la declaración y los paquetes.'}}
  const {error}=await db.rpc('fivip_customer_submit_shipping',{p_details:{...details,...prepared.details},p_packages:prepared.packages})
  if(error?.message.includes('FIVIP_PRE_LIMIT'))return {error:"Has alcanzado el máximo de 3 pre-registros activos. Cancela uno o entrega tu paquete para liberar un cupo."};
  if(error) { console.error('Customer shipping request',error.code,error.message); return {error:error.code==='42501'?'La entrega puerta a puerta requiere una membresía Premium activa.':'No se pudo enviar. Verifica los datos y vuelve a intentar.'} }
  revalidatePath('/cliente/encomiendas')
  revalidatePath('/encomiendas/pre-registros')
  redirect('/cliente/encomiendas?solicitud=enviada')
}
