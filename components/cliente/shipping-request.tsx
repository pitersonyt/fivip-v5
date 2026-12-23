'use client'
import {ReceptionQR} from '@/components/encomiendas/reception-qr'
import {accountReceptionToken} from '@/lib/reception-token'
import { useActionState, useState } from 'react'
import { submitAgentShipping } from '@/app/agente/encomiendas/actions'
import {cancelShipping} from '@/app/cliente/encomiendas/cancel'
import type {ShippingRecipient} from '@/lib/shipping-recipients'
import { submitShipping,removeShippingRecipient } from '@/app/cliente/encomiendas/actions'
import {SmartDeclaration,ElectronicDeclaration} from '@/components/encomiendas/smart-declaration'
import {ShipmentKindSelector,type ShipmentKind} from '@/components/encomiendas/shipment-kind'
type Agency={id:string; estado:string; ciudad:string; nombre_agencia:string; direccion:string|null}
type Request={remitente_nombre?:string;destinatario_nombre?:string;id:string;codigo_env:string|null;estado:string;destinatario_estado:string;destinatario_ciudad:string;agencia_zoom:string;cantidad_paquetes:number;created_at:string;expires_at?:string;delivery_mode?:string;delivery_address?:string|null}
export type ShippingContext={standard_pen:number|null;premium_pen:number|null;premium_kg:number;premium:boolean;agencies:Agency[];requests:Request[];door_shipments?:{shipment_id:string;address:string}[]}
type Sender={nombre:string;documento:string;telefono:string;direccion:string}
const emptySender:Sender={nombre:"",documento:"",telefono:"",direccion:""}
const distinct=(v:string[])=>Array.from(new Set(v))
const input='min-w-0 w-full rounded-xl border border-zinc-700 bg-[#111] px-3 py-3 text-base text-white'
const section='grid gap-3 rounded-xl border border-zinc-800 bg-[#191919] p-4'
const contacts=[['nombre','Nombre y apellido'],['documento','Cédula / documento'],['telefono','Celular / WhatsApp']] as const

export function ShippingRequest({context,sent,agentMode=false,senderDefaults=emptySender,suggestedAddress=false,frequentRecipients=[],recipientNotice,recipientsUnavailable=false}:{context:ShippingContext;sent:boolean;agentMode?:boolean;senderDefaults?:Sender;suggestedAddress?:boolean;frequentRecipients?:ShippingRecipient[];recipientNotice?:string;recipientsUnavailable?:boolean}) {
 const [state,action,pending]=useActionState(agentMode?submitAgentShipping:submitShipping,{error:null})
 const [opened,setOpened]=useState(false)
 const [kind,setKind]=useState<ShipmentKind|null>(null)
 const [sender,setSender]=useState<Sender>(agentMode?emptySender:senderDefaults)
 const [changingSender,setChangingSender]=useState(false)
 const resetSender=()=>{setSender(agentMode?emptySender:senderDefaults);setChangingSender(false)}
 const [mode,setMode]=useState<'AGENCY'|'DOOR'>('AGENCY')
 const door=mode==='DOOR'&&(context.premium||agentMode)
 const [region,setRegion]=useState('')
 const [city,setCity]=useState('')
 const [agency,setAgency]=useState('')
 const [recipient,setRecipient]=useState({nombre:'',documento:'',telefono:''})
 const [deliveryAddress,setDeliveryAddress]=useState('')
 const [savedRecipients,setSavedRecipients]=useState(frequentRecipients)
 const [recipientId,setRecipientId]=useState('')
 const [saveRecipient,setSaveRecipient]=useState(false)
 const [recipientError,setRecipientError]=useState('')
 const [removing,setRemoving]=useState(false)
 const selectRecipient=(id:string)=>{
  setRecipientId(id);setSaveRecipient(false);setRecipientError('')
  const r=savedRecipients.find(item=>item.id===id)
  if(!r){setRecipient({nombre:'',documento:'',telefono:''});setRegion('');setCity('');setAgency('');setMode('AGENCY');setDeliveryAddress('');return}
  setRecipient({nombre:r.name,documento:r.document_number,telefono:r.phone})
  const available=context.agencies.find(a=>a.id===r.agency_id)
  const validRegion=context.agencies.some(a=>a.estado===r.region)
  const validCity=context.agencies.some(a=>a.estado===r.region&&a.ciudad===r.city)
  setRegion(available?.estado??(validRegion?r.region:''))
  setCity(available?.ciudad??(validCity?r.city:''))
  setAgency(available?.id??'')
  setMode(r.delivery_mode==='DOOR'&&context.premium?'DOOR':'AGENCY')
  setDeliveryAddress(r.delivery_address??'')
 }
 const removeRecipient=async()=>{
  if(!recipientId||!window.confirm('¿Quitar este destinatario de tus frecuentes? Tus encomiendas no cambiarán.'))return
  setRemoving(true);setRecipientError('')
  try{const result=await removeShippingRecipient(recipientId)
   if(result.error)setRecipientError(result.error)
   else{setSavedRecipients(old=>old.filter(r=>r.id!==recipientId));setRecipientId('')}
  }catch{setRecipientError('No se pudo quitar el destinatario.')}finally{setRemoving(false)}
 }
 const agencies=context.agencies.filter(a=>a.estado===region && a.ciudad===city)
 const selected=agencies.find(a=>a.id===agency)
 const active=context.requests.filter(r=>r.estado==='Pendiente'&&(!r.expires_at||Date.parse(r.expires_at)>Date.now())).length
 return <div className="grid gap-3">{!agentMode&&<div className={section}><p className="font-semibold">Pre-registros de tu cuenta: {active} / 3</p><p className="text-xs text-zinc-400">Vigencia de 14 días. Los registros del mismo remitente desde el enlace o agente también cuentan para el límite.</p></div>}
 {!agentMode&&sent&&recipientNotice==='guardado'&&<p role="status" className="text-sm text-green-300">Destinatario guardado en tus frecuentes.</p>}
 {!agentMode&&sent&&recipientNotice==='error'&&<p role="status" className="text-sm text-amber-300">Tu pre-registro se realizó, pero no se pudo guardar el destinatario frecuente.</p>}
 {sent&&<p role="status" className="rounded-xl border border-green-800 bg-green-950 p-4 text-green-100">Solicitud enviada. FIVIP verificará tu paquete antes de confirmar el envío.</p>}
 <button type="button" onClick={()=>{setOpened(!opened);if(opened){setKind(null);resetSender();selectRecipient('')}}} aria-expanded={opened} className="w-full rounded-xl bg-[#D4AF37] px-4 py-3.5 font-bold text-black">{opened?'Cerrar pre-registro':'＋ Pre-registrar encomienda'}</button>
 {opened&&!kind&&<ShipmentKindSelector onSelect={setKind}/>}
 {opened&&kind&&<form action={action} className="grid gap-4">
 <div className="flex items-center justify-between rounded-xl border border-[#D4AF37]/40 p-3 text-sm"><strong className="text-[#D4AF37]">{kind==='electronic'?'ENVÍO DE ELECTRÓNICOS':'ENCOMIENDA GENERAL'}</strong><button type="button" onClick={()=>{if(window.confirm('¿Cambiar tipo de envío? Se borrarán los datos del formulario.')){setKind(null);resetSender();selectRecipient('')}}} className="underline">Cambiar</button></div>
 <input type="hidden" name="packages" value={JSON.stringify([{id:0}])}/>
 <section className={section}><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold text-lg">Remitente en Perú</h2>{!agentMode&&<button type="button" className="text-sm text-[#D4AF37] underline" onClick={()=>{if(changingSender)resetSender();else setChangingSender(true)}}>{changingSender?'Usar datos de mi cuenta':'Cambiar remitente'}</button>}</div>
 {!agentMode&&<p className="text-xs text-zinc-400">{changingSender?'Edita los datos solo para esta encomienda. Tu cuenta no cambiará.':'Usamos los datos de tu cuenta. Completa los datos que falten.'}</p>}
 {[...contacts,['direccion','Dirección'] as const].map(([key,label])=><label className="grid gap-1 text-sm" key={key}>{label}<input name={'remitente_'+key} required maxLength={300} type={key==='telefono'?'tel':'text'} autoComplete="off" autoCapitalize="characters" value={sender[key]} readOnly={!agentMode&&!changingSender&&!!senderDefaults[key]&&!(key==='direccion'&&suggestedAddress)} onChange={e=>setSender(old=>({...old,[key]:e.target.value.toLocaleUpperCase('es')}))} className={input+' read-only:bg-zinc-800 read-only:text-zinc-200'}/></label>)}
 {!agentMode&&suggestedAddress&&!changingSender&&<p className="text-xs text-zinc-400">Puedes corregir la dirección sugerida o guardar tu dirección habitual en <a className="text-[#D4AF37] underline" href="/cliente/cuenta">Mi cuenta</a>.</p>}
 {agentMode&&<label className="grid gap-1 text-sm">Correo del cliente (necesario para Premium)<input name="remitente_email" type="email" maxLength={254} className={input}/><span className="text-xs text-zinc-400">Usa el correo de su propia cuenta FIVIP. Administración validará los beneficios.</span></label>}
 </section>
 <section className={section}><h2 className="font-bold text-lg">Destinatario en Venezuela</h2>
 {!agentMode&&savedRecipients.length>0&&<div className="grid gap-2"><label className="grid gap-1 text-sm font-semibold text-[#D4AF37]">Destinatarios frecuentes<select className={input} value={recipientId} onChange={e=>selectRecipient(e.target.value)} disabled={removing||pending}><option value="">＋ Nuevo destinatario</option>{savedRecipients.map(r=><option key={r.id} value={r.id}>{r.name} · {r.city}</option>)}</select></label>{recipientId&&<button type="button" disabled={removing||pending} className="self-start text-xs text-red-300 underline text-left" onClick={removeRecipient}>{removing?'Quitando…':'Quitar de frecuentes'}</button>}</div>}
 {recipientError&&<p role="alert" className="text-sm text-red-300">{recipientError}</p>}
 {!agentMode&&recipientsUnavailable&&<p className="text-xs text-zinc-400">No se pudieron cargar tus destinatarios frecuentes. Puedes escribir los datos manualmente.</p>}
 {contacts.map(([key,label])=><label className="grid gap-1 text-sm" key={key}>{label}<input name={'destinatario_'+key} required maxLength={300} type={key==='telefono'?'tel':'text'} autoCapitalize="characters" value={recipient[key]} onChange={e=>setRecipient(old=>({...old,[key]:e.target.value.toLocaleUpperCase('es')}))} className={input}/></label>)}
 <h3 className="font-semibold">Modalidad de entrega</h3>
 <input type="hidden" name="delivery_mode" value={door?'DOOR':'AGENCY'}/>
 <label className={'flex items-center gap-3 rounded-xl border p-3 '+(!door?'border-[#D4AF37] bg-[#292318]':'border-zinc-700')}><input type="radio" name="delivery_choice" checked={!door} onChange={()=>setMode('AGENCY')} className="accent-[#D4AF37]"/><span><strong>Retiro en agencia ZOOM</strong><span className="block text-xs text-zinc-400">Disponible para todos</span></span></label>
 <label className={'flex items-center gap-3 rounded-xl border p-3 '+(door?'border-[#D4AF37] bg-[#292318]':'border-zinc-700')}><input type="radio" name="delivery_choice" checked={door} disabled={!context.premium&&!agentMode} onChange={()=>setMode('DOOR')} className="accent-[#D4AF37]"/><span><strong>Entrega puerta a puerta</strong><span className="block text-xs text-[#D4AF37]">Exclusivo Premium{!context.premium&&!agentMode?' · Bloqueado':''}</span></span></label>
 {!context.premium&&!agentMode&&<a className="text-sm text-[#D4AF37] underline" href="/cliente/membresia">Ver membresía Premium</a>}
 {door&&<p className="text-xs text-zinc-300">FIVIP confirmará cobertura, disponibilidad y cualquier cargo de entrega antes de registrar el envío.</p>}
 <h3 className="font-semibold">{door?'Dirección de entrega en Venezuela':'Agencia ZOOM de retiro'}</h3>
 <label className="grid gap-1 text-sm">Estado<select name="destinatario_estado" className={input} required value={region} onChange={e=>{setRegion(e.target.value);setCity('');setAgency('')}}><option value="">Seleccionar estado</option>{distinct(context.agencies.map(a=>a.estado)).map(v=><option key={v} value={v}>{v.toLocaleUpperCase('es')}</option>)}</select></label>
 <label className="grid gap-1 text-sm">Ciudad<select name="destinatario_ciudad" className={input} required disabled={!region} value={city} onChange={e=>{setCity(e.target.value);setAgency('')}}><option value="">Seleccionar ciudad</option>{distinct(context.agencies.filter(a=>a.estado===region).map(a=>a.ciudad)).map(v=><option key={v} value={v}>{v.toLocaleUpperCase('es')}</option>)}</select></label>
 {!door&&<><label className="grid gap-1 text-sm">Agencia<select name="agencia_zoom_id" required className={input} disabled={!city} value={agency} onChange={e=>setAgency(e.target.value)}><option value="">Seleccionar agencia</option>{agencies.map(a=><option value={a.id} key={a.id}>{a.nombre_agencia.toLocaleUpperCase('es')}</option>)}</select></label>
 {selected&&<p className="text-sm text-zinc-300">{selected.direccion?.toLocaleUpperCase('es')||'Dirección pendiente de confirmar.'}</p>}</>}
 {door&&<label className="grid gap-1 text-sm">Dirección exacta de entrega<textarea name="delivery_address" className={input} required minLength={5} maxLength={300} rows={3} autoCapitalize="characters" value={deliveryAddress} onChange={e=>setDeliveryAddress(e.target.value.toLocaleUpperCase('es'))} placeholder="SECTOR, CALLE, NÚMERO DE CASA O EDIFICIO, PISO Y APARTAMENTO"/><span className="text-xs text-zinc-400">Incluye cualquier referencia que ayude a localizar el domicilio.</span></label>}
 {!agentMode&&<label className="flex items-center gap-2 text-sm text-[#D4AF37]"><input type="checkbox" name="save_recipient" checked={saveRecipient} onChange={e=>setSaveRecipient(e.target.checked)} className="accent-[#D4AF37]"/>{recipientId?'Actualizar este destinatario frecuente':'Guardar como destinatario frecuente'}</label>}
 </section>
 <div className={section}>
 <h2 className="font-bold text-lg">Contenido de la encomienda</h2>
 <p className="text-sm text-zinc-300">Declara lo que contiene tu paquete y su valor. FIVIP lo pesará y medirá al recibirlo. No necesitas saber los kilos ni las medidas.</p>
 {context.premium&&<p className="text-sm text-[#D4AF37]">Premium · {context.premium_kg} kg disponibles</p>}
 {kind==='general'&&<p className="text-xs text-zinc-400">Puedes agregar varios artículos dentro del paquete. FIVIP agrupará la declaración en un máximo de 10 líneas.</p>}
 <p className="rounded-lg border border-[#D4AF37]/40 bg-[#292318] p-3 text-sm text-[#D4AF37]"><strong>1 paquete por pre-registro.</strong> Si tienes otro paquete, crea un pre-registro separado.</p>
 <div className="grid gap-3 rounded-xl border border-zinc-700 p-3">
 <strong>Paquete único</strong>
 <div className="rounded-lg border border-zinc-700"><h3 className="px-4 pt-3 font-semibold text-sm">Contenido y valor FOB</h3>{kind==='electronic'?<ElectronicDeclaration/>:<SmartDeclaration prefix="pkg_0_"/>}</div>
 </div>
 <div className="rounded-xl bg-[#292318] p-4 text-sm text-zinc-300"><p className="font-semibold text-[#D4AF37]">Flete pendiente de recepción</p><p className="mt-2">Tarifa estándar US$11/kg. El importe final y el descuento Premium, si corresponde, se calculan con el peso y las medidas reales en almacén. No se genera un cobro al pre-registrar.</p>{kind==='electronic'&&<p className="mt-2 text-amber-400">Electrónicos sujetos a aprobación de transporte y cobertura.</p>}</div></div>
 {state.error&&<p role="alert" className="text-red-300">{state.error}</p>}
 <button disabled={pending||removing||(!agentMode&&active>=3)||(door?(!region||!city):!agency)} className="rounded-xl bg-[#D4AF37] px-4 py-4 font-bold text-black disabled:opacity-50">{pending?'Enviando…':'Enviar pre-registro'}</button>
 </form>}
 {context.requests.filter(r=>r.estado!=='Convertido').length>0&&<section className="grid gap-2"><h2 className="font-bold text-lg">Mis solicitudes</h2>{context.requests.filter(r=>r.estado!=='Convertido').map(r=><article key={r.id} className={section}><div className="flex flex-wrap justify-between gap-2"><strong>{r.codigo_env||'Solicitud recibida'}</strong><span className="text-sm text-[#D4AF37]">{r.estado==='Pendiente'?(r.expires_at&&Date.parse(r.expires_at)<=Date.now()?'Vencido':'Pendiente de recepción'):r.estado}</span></div>{agentMode&&<p className="text-sm font-medium">{r.remitente_nombre} → {r.destinatario_nombre}</p>}<p className="text-sm text-zinc-300">{r.destinatario_ciudad?.toLocaleUpperCase('es')}, {r.destinatario_estado?.toLocaleUpperCase('es')} · {r.cantidad_paquetes} paquete(s)</p><p className="text-xs text-zinc-400">{r.delivery_mode==='DOOR'?'Puerta a puerta · Premium · '+(r.delivery_address??''):r.agencia_zoom}</p>{r.expires_at&&<p className="text-xs text-zinc-300">Vence: {new Date(r.expires_at).toLocaleString('es-PE',{timeZone:'America/Lima'})}</p>}{r.estado==='Pendiente'&&(!r.expires_at||Date.parse(r.expires_at)>Date.now())&&<><ReceptionQR token={accountReceptionToken(r.id)} receipt={{reference:r.codigo_env,sender:r.remitente_nombre,destination:[r.destinatario_ciudad,r.destinatario_estado,'Venezuela'].filter(Boolean).join(', '),delivery:r.delivery_mode==='DOOR'?'Entrega a domicilio':r.agencia_zoom,packages:r.cantidad_paquetes,expiresAt:r.expires_at,validityDays:14}}/><form action={cancelShipping} className="grid gap-2 border-t border-zinc-700 pt-2"><input type="hidden" name="id" value={r.id}/><input type="hidden" name="mode" value={agentMode?'agent':'customer'}/><label className="text-xs flex items-center gap-2"><input name="confirm" type="checkbox" required/> Confirmo la cancelación</label><button className="text-sm text-red-300 rounded-lg border border-red-800 p-2">Cancelar pre-registro</button></form></>}</article>)}</section>}
 </div>
}
