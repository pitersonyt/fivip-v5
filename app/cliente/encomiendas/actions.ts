'use server'
import { createClient } from '@/lib/supabase/server'
import { isCustomer } from '@/lib/customer-access'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

export async function submitShipping(_prev: {error: string | null}, form: FormData): Promise<{error: string | null}> {
  const db = await createClient()
  if (!db || !(await isCustomer(db))) return {error:'Inicia sesión nuevamente.'}
  const keys=['remitente_nombre','remitente_documento','remitente_telefono','remitente_direccion','destinatario_nombre','destinatario_documento','destinatario_telefono','agencia_zoom_id','delivery_mode','delivery_address','destinatario_estado','destinatario_ciudad']
  const details=Object.fromEntries(keys.map(k=>[k,String(form.get(k)??'').trim()]))
  let packages: unknown
  try { packages=JSON.parse(String(form.get('packages')??'')) } catch { return {error:'Revisa los datos de los paquetes.'} }
  const {error}=await db.rpc('fivip_customer_submit_shipping',{p_details:details,p_packages:packages})
  if(error) { console.error('Customer shipping request',error.code,error.message); return {error:error.code==='42501'?'La entrega puerta a puerta requiere una membresía Premium activa.':'No se pudo enviar. Verifica los datos y vuelve a intentar.'} }
  revalidatePath('/cliente/encomiendas')
  revalidatePath('/encomiendas/pre-registros')
  redirect('/cliente/encomiendas?solicitud=enviada')
}
