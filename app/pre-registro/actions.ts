'use server'

import {readSenderDocument} from '@/lib/sender-document'
import { guestReceptionToken } from '@/lib/guest-reception-token'
import { createHmac } from 'node:crypto'
import { headers } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { distributeQuick, requiresTransportReview, groupDeclaration, encodeSmart, electronicDeclaration } from '@/lib/fob-declaration'
import { loadFobConfig } from '@/lib/fob-server'
import { collectDeclaration } from '@/lib/preregistro-declaration'
import { ValidationError, type FormState } from '@/lib/form-utils'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

export type GuestFormState = FormState & { reference?: string; cancelCode?: string; receptionToken?: string; receipt?: {sender:string;agencyId:string;packages:number;expiresAt:string} }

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
    if(count!==1)throw new ValidationError('Solo se permite un paquete por pre-registro.')
    const mode=String(form.get('declaration_mode')??'')
    let declaration
    if(mode==='electronic'){
      if(count!==1)throw new ValidationError('Registra un solo dispositivo por paquete y guía.')
      declaration=electronicDeclaration(form)
    }else if(mode==='smart'){
      if(form.get('fob_confirmed')!=='on')throw new ValidationError('Confirma el valor de la mercancía.')
      let rows:unknown
      try{rows=JSON.parse(String(form.get('smart_rows')??''))}catch{throw new ValidationError('Revisa la declaración.')}
      const grouped=groupDeclaration(rows,await loadFobConfig())
      declaration=encodeSmart(grouped.rows,grouped.meta,grouped.total)
    }else declaration=collectDeclaration(form)
    const document=readSenderDocument(form)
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
    const {data,error}=await db.rpc(document?'fivip_guest_shipping_with_document':'fivip_guest_intake',{p_key:key,p_payload:payload,p_ip_hash:ipHash,...(document?{p_document:document}:{})})
    if(error?.message.includes('FIVIP_PRE_LIMIT'))return {error:"Has alcanzado el máximo de 3 pre-registros activos. Cancela uno o entrega tu paquete para liberar un cupo."}
    if(error||typeof data?.reference!=='string')return {error:error?.code==='P0001'?'Demasiados intentos. Intenta más tarde.':'No pudimos guardar tu solicitud. Revisa los datos e inténtalo nuevamente.'}
    revalidatePath('/encomiendas/pre-registros')
    return {error:null,reference:data.reference,cancelCode:typeof data.cancel_code==='string'?data.cancel_code:undefined,receptionToken:typeof data.cancel_code==='string'&&uuid.test(data.cancel_code)?guestReceptionToken(data.cancel_code):undefined,receipt:{sender:payload.remitente_nombre,agencyId:agency,packages:count,expiresAt:typeof data.expires_at==='string'?data.expires_at:new Date(Date.now()+7*86400000).toISOString()}}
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

export async function previewQuickDeclaration(list:string,total:string){
 try{const config=await loadFobConfig();const rows=distributeQuick(list,total,config);const reviewItems=rows.filter(r=>requiresTransportReview(r.descripcion,config)).map(r=>r.descripcion);try{const grouped=groupDeclaration(rows,config);return {rows,reviewItems,groups:grouped.rows,needsReview:grouped.meta.review!=='normal',error:''}}catch(e){return {rows,reviewItems,groups:[],needsReview:true,error:e instanceof ValidationError?e.message:'Revisa la agrupación.'}}}catch(e){return {rows:[],reviewItems:[],groups:[],needsReview:false,error:e instanceof ValidationError?e.message:'No se pudo preparar la lista.'}}
}
export async function previewGroupedDeclaration(rows:unknown){
 try{const config=await loadFobConfig();const grouped=groupDeclaration(rows,config);return {rows:grouped.rows,needsReview:grouped.meta.review!=='normal',reviewItems:grouped.meta.detail.filter(r=>requiresTransportReview(r.descripcion,config)).map(r=>r.descripcion),error:''}}catch(e){return {rows:[],needsReview:false,reviewItems:[],error:e instanceof ValidationError?e.message:'No se pudo agrupar la lista.'}}
}

export async function saveFobCatalog(form:FormData){
 const db=await createClient();const name=String(form.get('name')??'').trim().toUpperCase(),category=String(form.get('category')??'').trim().toUpperCase(),unit=Number(form.get('unit_usd'))
 if(!db||!name||name.length>70||!category||category.length>70||!Number.isFinite(unit)||unit<=0||unit>100000)redirect('/encomiendas/pre-registros?foberror=1')
 const {data,error}=await db.from('fivip_fob_catalog').upsert({name,category,unit_usd:unit,active:form.get('active')==='on'}).select('name').maybeSingle()
 if(error||!data)redirect('/encomiendas/pre-registros?foberror=1')
 revalidatePath('/encomiendas/pre-registros');redirect('/encomiendas/pre-registros?fobsaved=1')
}
export async function saveFobSettings(form:FormData){
 const db=await createClient(),warn=Number(form.get('warn_pct')),review=Number(form.get('review_pct'))
 if(!db||!Number.isFinite(warn)||!Number.isFinite(review)||warn<0||review<=warn||review>1000)redirect('/encomiendas/pre-registros?foberror=1')
 const {data,error}=await db.from('fivip_fob_settings').update({warn_pct:warn,review_pct:review}).eq('id',1).select('id').maybeSingle()
 if(error||!data)redirect('/encomiendas/pre-registros?foberror=1')
 revalidatePath('/encomiendas/pre-registros');redirect('/encomiendas/pre-registros?fobsaved=1')
}

export async function cancelPublicPreregistro(_prev:{error:string|null;done?:boolean},form:FormData):Promise<{error:string|null;done?:boolean}>{
 const db=await createClient(),key=process.env.FIVIP_GUEST_INTAKE_KEY,id=String(form.get('cancel_code')??'').trim();if(!db||!key||!uuid.test(id)||form.get('confirm')!=='on')return {error:'Ingresa el código privado y confirma la cancelación.'};
 const r=await db.rpc('fivip_cancel_guest_preregistro',{p_key:key,p_id:id});if(r.error||r.data!==true)return {error:'No se encontró un pre-registro activo con ese código o ya fue convertido.'};revalidatePath('/encomiendas/pre-registros');return {error:null,done:true};
}

export async function cancelGuestAdmin(form:FormData){
 const db=await createClient(),key=process.env.FIVIP_GUEST_INTAKE_KEY,id=String(form.get('id')??'');const back='/encomiendas/pre-registros?cancel=';
 if(!db||!key||!uuid.test(id)||form.get('confirm')!=='on')redirect(back+'error');
 const {data:{user}}=await db.auth.getUser();if(!user)redirect('/login');const a=await db.rpc('fivip_is_super_admin');if(a.error||a.data!==true)redirect(back+'error');
 const r=await db.rpc('fivip_cancel_guest_preregistro',{p_key:key,p_id:id});revalidatePath('/encomiendas/pre-registros');redirect(back+(r.error||r.data!==true?'error':'ok'));
}