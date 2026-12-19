'use server'
import {createClient} from '@/lib/supabase/server'
import {revalidatePath} from 'next/cache'
import {redirect} from 'next/navigation'
export async function submitAgentShipping(_prev:{error:string|null},form:FormData):Promise<{error:string|null}>{
 const db=await createClient()
 if(!db)return {error:'Servicio no disponible.'}
 const agent=await db.rpc('fivip_my_agent_access')
 if(agent.error||agent.data?.[0]?.agent_status!=='active')return {error:'Acceso no autorizado.'}
 const keys=['remitente_nombre','remitente_documento','remitente_telefono','remitente_direccion','remitente_email','destinatario_nombre','destinatario_documento','destinatario_telefono','agencia_zoom_id','delivery_mode','delivery_address','destinatario_estado','destinatario_ciudad']
 const details=Object.fromEntries(keys.map(k=>[k,String(form.get(k)??'').trim()]))
 let packages:unknown
 try{packages=JSON.parse(String(form.get('packages')??''))}catch{return {error:'Revisa los datos de paquetes.'}}
 const {error}=await db.rpc('fivip_agent_submit_shipping',{p_details:details,p_packages:packages})
 if(error)return {error:error.code==='42501'?'Entrega a domicilio: confirma el correo de un cliente Premium activo.':'No se pudo registrar. Revisa datos, peso y destino.'}
 revalidatePath('/agente/encomiendas');revalidatePath('/encomiendas/pre-registros')
 redirect('/agente/encomiendas?solicitud=enviada')
}
