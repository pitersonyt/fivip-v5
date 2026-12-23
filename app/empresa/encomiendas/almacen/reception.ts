'use server'

import {createClient} from '@/lib/supabase/server'
import {parseShipmentControlToken} from '@/lib/shipment-control-token'
import {parseReceptionToken} from '@/lib/reception-token'
import {openGuestReceptionToken} from '@/lib/guest-reception-token'
import {declarationMeta} from '@/lib/preregistro-declaration'
import {revalidatePath} from 'next/cache'

const company='4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'
type Result = {message:string; title?:string; href?:string; documentHref?:string; senderDocHref?:string; acceptGuest?:boolean; ok?:boolean}
type AgentRequest={id:string;codigo_env:string|null;estado:string;expires_at?:string;cantidad_paquetes:number}
const unavailable={message:'No se encontró una solicitud disponible para tu cuenta.'}

export async function lookupReception(value:string,mode:'admin'|'agent',accept=false):Promise<Result> {
  if(typeof value!=='string'||value.length>120||!['admin','agent'].includes(mode))return unavailable
  const db=await createClient()
  if(!db)return {message:'Servicio no disponible.'}
  const {data:{user},error}=await db.auth.getUser()
  if(error||!user)return {message:'Inicia sesión nuevamente.'}
  const parsed=parseReceptionToken(value), control=parseShipmentControlToken(value), manual=value.trim().toUpperCase()
  if(mode==='agent'){
    const access=await db.rpc('fivip_my_agent_access')
    if(access.error||access.data?.[0]?.agent_status!=='active') return unavailable
    if(parsed?.kind==='guest'||control||accept)return unavailable
    const context=await db.rpc('fivip_agent_shipping_context')
    if(context.error)return unavailable
    const matches=((context.data?.requests??[]) as AgentRequest[]).filter(r=>parsed?.kind==='account'?r.id===parsed.id:r.codigo_env?.toUpperCase()===manual)
    if(matches.length!==1)return unavailable
    const r=matches[0]
    if(r.estado!=='Pendiente'||(r.expires_at&&Date.parse(r.expires_at)<=Date.now()))return {message:'El pre-registro no está activo.'}
    return {ok:true,title:r.codigo_env??'Solicitud localizada',message:r.cantidad_paquetes+' paquete(s). Pendiente de recepción y verificación por almacén. Tu cuenta no registra el despacho oficial.'}
  }
  const [isAdmin,canManage]=await Promise.all([db.rpc('fivip_is_super_admin'),db.rpc('fivip_can_manage_company',{p_company_id:company})])
  if(isAdmin.error||canManage.error||isAdmin.data!==true||canManage.data!==true)return unavailable
  if(control){
    if(accept)return unavailable
    const [shipment,pack]=await Promise.all([
      db.from('encomiendas').select('id,codigo_env,codigo,remitente_nombre,destinatario_nombre,destinatario_ciudad,destinatario_estado,agencia_zoom,valor_fob,estado,preregistro_id').eq('company_id',company).eq('id',control.id).maybeSingle(),
      db.from('encomienda_paquetes').select('numero,peso_fisico,peso_volumetrico,peso_facturable,largo,ancho,alto').eq('encomienda_id',control.id).eq('numero',control.packageNumber).maybeSingle()
    ])
    if(shipment.error||pack.error||!shipment.data||!pack.data)return unavailable
    const s=shipment.data,p=pack.data
    return {ok:true,title:(s.codigo_env??s.codigo)+' · Paquete '+p.numero,message:`Remitente: ${s.remitente_nombre} · Destinatario: ${s.destinatario_nombre} · Destino: ${s.destinatario_ciudad}, ${s.destinatario_estado} · FOB: US$ ${Number(s.valor_fob??0).toFixed(2)} · Peso físico: ${p.peso_fisico??'—'} kg · Peso facturable: ${p.peso_facturable??'—'} kg · Medidas: ${p.largo??'—'} × ${p.ancho??'—'} × ${p.alto??'—'} cm · Estado: ${s.estado}. Envío existente; no se generará otro registro.`,href:'/empresa/encomiendas?envio='+encodeURIComponent(s.id),documentHref:'/encomiendas/documentos/'+s.id+'/declaracion',senderDocHref:s.preregistro_id?'/encomiendas/pre-registros/'+s.preregistro_id+'/documento':undefined}
  }
  let id=parsed?.kind==='account'?parsed.id:null
  if(parsed?.kind==='guest'||/^[0-9A-F]{8}$/.test(manual)){
    const guestId=parsed?.kind==='guest'?openGuestReceptionToken(parsed.encrypted):null
    if(parsed?.kind==='guest'&&!guestId)return unavailable
    const select=db.from('fivip_guest_preregistros').select('id,accepted_id,expires_at,cancelled_at')
    const result=guestId?await select.eq('id',guestId).limit(2):await select.gte('id',manual.toLowerCase()+'-0000-0000-0000-000000000000').lte('id',manual.toLowerCase()+'-ffff-ffff-ffff-ffffffffffff').limit(2)
    if(result.error||result.data?.length!==1)return unavailable
    const g=result.data[0]
    if(g.cancelled_at)return {message:'El pre-registro fue cancelado.'}
    if(g.accepted_id)id=g.accepted_id
    else if(Date.parse(g.expires_at)<=Date.now())return {message:'El pre-registro público venció.'}
    else if(!accept)return {ok:true,title:'Pre-registro público '+g.id.slice(0,8).toUpperCase(),message:'Solicitud vigente. Abre el formulario existente para comprobar la mercancía y las medidas antes de confirmar.',acceptGuest:true}
    else {
      const accepted=await db.rpc('fivip_accept_guest_preregistro',{p_id:g.id})
      if(accepted.error||typeof accepted.data!=='string')return {message:'No se pudo abrir el pre-registro. Comprueba su vigencia y la agencia.'}
      id=accepted.data
      revalidatePath('/encomiendas/pre-registros')
      revalidatePath('/empresa/encomiendas/almacen')
    }
  }
  if(accept&&!id)return unavailable
  if(!id&&!/^[A-Z0-9-]{3,40}$/.test(manual))return {message:'Utiliza un QR o código de recepción FIVIP válido.'}
  const select=db.from('encomienda_preregistros').select('id,codigo_env,estado,encomienda_id,expires_at,contenido_declarado,cantidad_paquetes').eq('company_id',company)
  const response=id?await select.eq('id',id).limit(2):await select.eq('codigo_env',manual).limit(2)
  if(response.error||response.data?.length!==1)return unavailable
  const r=response.data[0],title=r.codigo_env??'Pre-registro localizado'
  if(r.encomienda_id)return {ok:true,title,message:'Esta encomienda ya fue registrada. No se creará otra.',href:'/empresa/encomiendas?envio='+encodeURIComponent(r.encomienda_id)}
  if(r.estado!=='Pendiente')return {title,message:'El pre-registro ya no está activo.'}
  if(r.expires_at&&Date.parse(r.expires_at)<=Date.now())return {title,message:'El pre-registro venció. Solicita uno nuevo.'}
  if(declarationMeta(r.contenido_declarado)?.kind==='electronic')return {title,message:'Electrónico pendiente de aprobación del transportista. No se puede convertir todavía.'}
  return {ok:true,title,message:r.cantidad_paquetes+' paquete(s). Comprueba los datos, peso, medidas y mercancía antes de confirmar la recepción.',href:'/encomiendas/nueva?pre='+encodeURIComponent(r.id)+'&recepcion=qr'}
}
