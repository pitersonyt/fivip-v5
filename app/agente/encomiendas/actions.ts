'use server'
import {createClient} from '@/lib/supabase/server'
import {revalidatePath} from 'next/cache'
import {redirect} from 'next/navigation'
import {prepareAuthenticatedPackages} from '@/lib/fob-intake'
import {readSenderDocument} from '@/lib/sender-document'
import {ValidationError} from '@/lib/form-utils'
export async function submitAgentShipping(_prev:{error:string|null},form:FormData):Promise<{error:string|null}>{
 const db=await createClient()
 if(!db)return {error:'Servicio no disponible.'}
 const agent=await db.rpc('fivip_my_agent_access')
 if(agent.error||agent.data?.[0]?.agent_status!=='active')return {error:'Acceso no autorizado.'}
 const keys=['remitente_nombre','remitente_documento','remitente_telefono','remitente_direccion','remitente_email','destinatario_nombre','destinatario_documento','destinatario_telefono','agencia_zoom_id','delivery_mode','delivery_address','destinatario_estado','destinatario_ciudad']
 const details=Object.fromEntries(keys.map(k=>[k,String(form.get(k)??'').trim()]))
 let document:ReturnType<typeof readSenderDocument>;let prepared:Awaited<ReturnType<typeof prepareAuthenticatedPackages>>
 try{document=readSenderDocument(form);prepared=await prepareAuthenticatedPackages(form)}catch(e){return {error:e instanceof ValidationError?e.message:'Revisa la declaración y los paquetes.'}}
 const {error}=await db.rpc(document?'fivip_agent_shipping_with_document':'fivip_agent_submit_shipping',{p_details:{...details,...prepared.details},p_packages:prepared.packages,...(document?{p_document:document}:{})})
 if(error?.message.includes('FIVIP_PRE_LIMIT'))return {error:"Has alcanzado el máximo de 3 pre-registros activos. Cancela uno o entrega tu paquete para liberar un cupo."};
  if(error)return {error:error.code==='42501'?'Entrega a domicilio: confirma el correo de un cliente Premium activo.':'No se pudo registrar. Revisa datos, contenido y destino.'}
 revalidatePath('/agente/encomiendas');revalidatePath('/encomiendas/pre-registros')
 redirect('/agente/encomiendas?solicitud=enviada')
}
