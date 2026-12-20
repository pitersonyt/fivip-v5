'use server'

import { createHmac } from 'node:crypto'
import { headers } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { collectDeclaration } from '@/lib/preregistro-declaration'
import { ValidationError, type FormState } from '@/lib/form-utils'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

export type GuestFormState = FormState & { reference?: string }

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function createGuestPreregistro(_prev: GuestFormState, form: FormData): Promise<GuestFormState> {
  const key=process.env.FIVIP_GUEST_INTAKE_KEY
  const db=await createClient()
  if(!db||!key||key.length!==64) return {error:'El servicio no está disponible. Intenta más tarde.'}
  if(form.get('website') || form.get('consent')!=='on') return {error:'Confirma la autorización para gestionar el envío.'}
  try {
    function contact(field:string,label:string) {
      const value=String(form.get(field)??'').trim().toLocaleUpperCase('es')
      if(!value||value.length>500)throw new ValidationError('Revisa '+label+'.')
      return value
    }
    function telephone(field:string, label:string) {
      const value=contact(field,label)
      if(!/^\+?[\d\s().-]+$/.test(value)||!/^\d{9,15}$/.test(value.replace(/\D/g,'')))throw new ValidationError('Revisa el teléfono de '+label+'.')
      return value
    }
    const agency=String(form.get('agencia_zoom_id')??'')
    if(!uuid.test(agency))throw new ValidationError('Selecciona una agencia ZOOM.')
    const count=Number(form.get('cantidad_paquetes'))
    if(!Number.isInteger(count)||count<1||count>50)throw new ValidationError('Indica una cantidad de paquetes válida (1–50).')
    const declaration=collectDeclaration(form)
    const payload={
      remitente_nombre:contact('remitente_nombre','el nombre del remitente'),
      remitente_documento:contact('remitente_documento','el documento del remitente'),
      remitente_telefono:telephone('remitente_telefono','remitente'),
      remitente_direccion:contact('remitente_direccion','la dirección del remitente'),
      destinatario_nombre:contact('destinatario_nombre','el nombre del destinatario'),
      destinatario_documento:contact('destinatario_documento','el documento del destinatario'),
      destinatario_telefono:telephone('destinatario_telefono','destinatario'),
      agencia_zoom_id:agency,cantidad_paquetes:count,...declaration,
    }
    const reqHeaders=await headers()
    const ip=(reqHeaders.get('x-vercel-forwarded-for')??'unknown').split(',')[0].trim().slice(0,100)
    const ipHash=createHmac('sha256',key).update(ip).digest('hex')
    const {data,error}=await db.rpc('fivip_guest_intake',{p_key:key,p_payload:payload,p_ip_hash:ipHash})
    if(error||typeof data?.reference!=='string')return {error:error?.code==='P0001'?'Demasiados intentos. Intenta más tarde.':'No pudimos guardar tu solicitud. Revisa los datos e inténtalo nuevamente.'}
    revalidatePath('/encomiendas/pre-registros')
    return {error:null,reference:data.reference}
  } catch(e) {
    if(e instanceof ValidationError)return {error:e.message}
    return {error:'No pudimos guardar tu solicitud. Intenta nuevamente.'}
  }
}

export async function acceptGuestPreregistro(form:FormData) {
  const db=await createClient()
  const id=String(form.get('id')??'')
  if(!db||!uuid.test(id))redirect('/encomiendas/pre-registros?errorguest=1')
  const {data,error}=await db.rpc('fivip_accept_guest_preregistro',{p_id:id})
  if(error||typeof data!=='string'||!uuid.test(data))redirect('/encomiendas/pre-registros?errorguest=1')
  revalidatePath('/encomiendas/pre-registros')
  redirect('/encomiendas/nueva?pre='+encodeURIComponent(data))
}
