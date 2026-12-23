'use server'
import { createClient } from '@/lib/supabase/server'
import { isCustomer } from '@/lib/customer-access'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

import {prepareAuthenticatedPackages} from '@/lib/fob-intake'
import {readSenderDocument} from '@/lib/sender-document'
import {ValidationError} from '@/lib/form-utils'
export async function submitShipping(_prev: {error: string | null}, form: FormData): Promise<{error: string | null}> {
  const db = await createClient()
  if (!db || !(await isCustomer(db))) return {error:'Inicia sesión nuevamente.'}
  const keys=['remitente_nombre','remitente_documento','remitente_telefono','remitente_direccion','destinatario_nombre','destinatario_documento','destinatario_telefono','agencia_zoom_id','delivery_mode','delivery_address','destinatario_estado','destinatario_ciudad']
  const details=Object.fromEntries(keys.map(k=>[k,String(form.get(k)??'').trim()]))
  let document:ReturnType<typeof readSenderDocument>;let prepared:Awaited<ReturnType<typeof prepareAuthenticatedPackages>>
 try{document=readSenderDocument(form);prepared=await prepareAuthenticatedPackages(form)}catch(e){return {error:e instanceof ValidationError?e.message:'Revisa la declaración y los paquetes.'}}
  const {error}=await db.rpc(document?'fivip_customer_shipping_with_document':'fivip_customer_submit_shipping',{p_details:{...details,...prepared.details},p_packages:prepared.packages,...(document?{p_document:document}:{})})
  if(error?.message.includes('FIVIP_PRE_LIMIT'))return {error:"Has alcanzado el máximo de 3 pre-registros activos. Cancela uno o entrega tu paquete para liberar un cupo."};
  if(error) { console.error('Customer shipping request',error.code,error.message); return {error:error.code==='42501'?'La entrega puerta a puerta requiere una membresía Premium activa.':'No se pudo enviar. Verifica los datos y vuelve a intentar.'} }
  let recipientNotice=''
  if(form.get('save_recipient')==='on'){
    const {data:{user}}=await db.auth.getUser()
    const door=details.delivery_mode==='DOOR'
    const saved=user?await db.from('customer_shipping_recipients').upsert({
      owner_id:user.id,name:details.destinatario_nombre,document_number:details.destinatario_documento.toLocaleUpperCase('es'),phone:details.destinatario_telefono,
      region:details.destinatario_estado,city:details.destinatario_ciudad,agency_id:door?null:details.agencia_zoom_id,
      delivery_mode:door?'DOOR':'AGENCY',delivery_address:door?details.delivery_address:null,updated_at:new Date().toISOString()
    },{onConflict:'owner_id,document_number'}):null
    recipientNotice=saved&&!saved.error?'&destinatario=guardado':'&destinatario=error'
  }
  revalidatePath('/cliente/encomiendas')
  revalidatePath('/encomiendas/pre-registros')
  redirect('/cliente/encomiendas?solicitud=enviada'+recipientNotice)
}

export async function removeShippingRecipient(id:string):Promise<{error:string|null}>{
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return {error:'Destinatario inválido.'}
  const db=await createClient()
  if(!db||!(await isCustomer(db)))return {error:'Inicia sesión nuevamente.'}
  const {data:{user}}=await db.auth.getUser()
  if(!user)return {error:'Inicia sesión nuevamente.'}
  const {data,error}=await db.from('customer_shipping_recipients').delete().eq('id',id).eq('owner_id',user.id).select('id').maybeSingle()
  if(error||!data)return {error:'No se pudo quitar el destinatario.'}
  revalidatePath('/cliente/encomiendas')
  return {error:null}
}
