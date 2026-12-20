'use client'
import {ReceptionQR} from '@/components/encomiendas/reception-qr'
import {accountReceptionToken} from '@/lib/reception-token'
import { useActionState, useState, useRef } from 'react'
import { submitAgentShipping } from '@/app/agente/encomiendas/actions'
import {cancelShipping} from '@/app/cliente/encomiendas/cancel'
import { submitShipping } from '@/app/cliente/encomiendas/actions'
import {SmartDeclaration,ElectronicDeclaration} from '@/components/encomiendas/smart-declaration'
import {ShipmentKindSelector,type ShipmentKind} from '@/components/encomiendas/shipment-kind'
type Agency={id:string; estado:string; ciudad:string; nombre_agencia:string; direccion:string|null}
type Request={remitente_nombre?:string;destinatario_nombre?:string;id:string;codigo_env:string|null;estado:string;destinatario_estado:string;destinatario_ciudad:string;agencia_zoom:string;cantidad_paquetes:number;created_at:string;expires_at?:string;delivery_mode?:string;delivery_address?:string|null}
export type ShippingContext={standard_pen:number|null;premium_pen:number|null;premium_kg:number;premium:boolean;agencies:Agency[];requests:Request[];door_shipments?:{shipment_id:string;address:string}[]}
type Parcel={id:number;peso:string;ancho:string;largo:string;alto:string}
const blank=(id=0):Parcel=>({id,peso:'',ancho:'',largo:'',alto:''})
const distinct=(v:string[])=>Array.from(new Set(v))
const money=(v:number)=>v.toFixed(2)
const input='min-w-0 w-full rounded-xl border border-zinc-700 bg-[#111] px-3 py-3 text-base text-white'
const section='grid gap-3 rounded-xl border border-zinc-800 bg-[#191919] p-4'
const fields=[['peso','Peso (kg)'],['largo','Largo (cm)'],['ancho','Ancho (cm)'],['alto','Alto (cm)']] as const
const contacts=[['nombre','Nombre y apellido'],['documento','Cédula / documento'],['telefono','Celular / WhatsApp']] as const
const caps=(e:React.ChangeEvent<HTMLInputElement|HTMLTextAreaElement>)=>{e.target.value=e.target.value.toLocaleUpperCase('es')}

export function ShippingRequest({context,sent,agentMode=false}:{context:ShippingContext;sent:boolean;agentMode?:boolean}) {
 const [state,action,pending]=useActionState(agentMode?submitAgentShipping:submitShipping,{error:null})
 const [opened,setOpened]=useState(false)
 const [kind,setKind]=useState<ShipmentKind|null>(null)
 const nextId=useRef(1)
 const [rows,setRows]=useState<Parcel[]>([blank()])
 const [mode,setMode]=useState<'AGENCY'|'DOOR'>('AGENCY')
 const door=mode==='DOOR'&&(context.premium||agentMode)
 const [region,setRegion]=useState('')
 const [city,setCity]=useState('')
 const [agency,setAgency]=useState('')
 const agencies=context.agencies.filter(a=>a.estado===region && a.ciudad===city)
 const selected=agencies.find(a=>a.id===agency)
 const packages=rows.map(r=>({...r,peso:Number(r.peso),ancho:Number(r.ancho),largo:Number(r.largo),alto:Number(r.alto)}))
 const weighed=packages.every(r=>r.peso>0&&r.ancho>0&&r.largo>0&&r.alto>0)
 const kg=packages.map(r=>Math.ceil(Math.max(r.peso,Math.round(r.ancho*r.largo*r.alto/5000*100)/100)))
 const billed=kg.reduce((a,b)=>a+b,0)
 const discount=Math.min(billed,context.premium_kg)
 const usd=11*billed-discount
 const pen=context.standard_pen===null||context.premium_pen===null?null:(billed-discount)*context.standard_pen+discount*context.premium_pen
 const update=(i:number,k:Exclude<keyof Parcel,'id'>,v:string)=>setRows(old=>old.map((r,j)=>j===i?{...r,[k]:v}:r))
 const active=context.requests.filter(r=>r.estado==='Pendiente'&&(!r.expires_at||Date.parse(r.expires_at)>Date.now())).length
 return <div className="grid gap-3">{!agentMode&&<div className={section}><p className="font-semibold">Pre-registros de tu cuenta: {active} / 3</p><p className="text-xs text-zinc-400">Vigencia de 14 días. Los registros del mismo remitente desde el enlace o agente también cuentan para el límite.</p></div>}
 {sent&&<p role="status" className="rounded-xl border border-green-800 bg-green-950 p-4 text-green-100">Solicitud enviada. FIVIP verificará tus paquetes antes de confirmar el envío.</p>}
 <button type="button" onClick={()=>{setOpened(!opened);if(opened){setKind(null);setRows([blank()])}}} aria-expanded={opened} className="w-full rounded-xl bg-[#D4AF37] px-4 py-3.5 font-bold text-black">{opened?'Cerrar cotizador':'＋ Cotizar y registrar encomienda'}</button>
 {opened&&!kind&&<ShipmentKindSelector onSelect={setKind}/>}
 {opened&&kind&&<form action={action} className="grid gap-4">
 <div className="flex items-center justify-between rounded-xl border border-[#D4AF37]/40 p-3 text-sm"><strong className="text-[#D4AF37]">{kind==='electronic'?'ENVÍO DE ELECTRÓNICOS':'ENCOMIENDA GENERAL'}</strong><button type="button" onClick={()=>{if(window.confirm('¿Cambiar tipo de envío? Se borrarán los datos del formulario.')){setKind(null);setRows([blank()])}}} className="underline">Cambiar</button></div>
 <input type="hidden" name="packages" value={JSON.stringify(packages)}/>
 <div className={section}>
 <h2 className="font-bold text-lg">Perú → Venezuela</h2>
 <p className="text-sm text-zinc-300">Tarifa estándar US$11/kg. Los clientes Premium tienen US$1 de descuento por kg hasta agotar su cupo del ciclo.</p>
 {context.premium&&<p className="text-sm text-[#D4AF37]">Premium · {context.premium_kg} kg disponibles</p>}
 {kind==='general'&&<p className="text-xs text-zinc-400">Declara el contenido de cada paquete. FIVIP reunirá las declaraciones en un máximo de 10 líneas por encomienda.</p>}
 {rows.map((r,i)=><div key={r.id} className="grid gap-3 rounded-xl border border-zinc-700 p-3">
 <div className="flex justify-between items-center"><strong>Paquete {i+1}</strong>{rows.length>1&&<button type="button" className="px-3 py-2 text-sm text-[#D4AF37]" onClick={()=>setRows(old=>old.filter((_,j)=>j!==i))}>Quitar</button>}</div>
 <div className="grid grid-cols-2 gap-3">
 {fields.map(([k,label])=><label className="grid gap-1 text-xs text-zinc-300" key={k}>{label}<input className={input} type="number" min="0.01" max={500} step="0.01" inputMode="decimal" required value={r[k]} onChange={e=>update(i,k,e.target.value)}/></label>)}
 </div>
 <div className="rounded-lg border border-zinc-700"><h3 className="px-4 pt-3 font-semibold text-sm">Contenido y valor FOB</h3>{kind==='electronic'?<ElectronicDeclaration/>:<SmartDeclaration prefix={'pkg_'+i+'_'}/>}</div>
 {packages[i].peso>0&&packages[i].largo>0&&packages[i].ancho>0&&packages[i].alto>0&&<p className="text-sm text-zinc-300">Peso facturable estimado: <strong className="text-white">{kg[i]} kg</strong></p>}
 </div>)}
 {kind==='general'&&<button type="button" className="rounded-xl border border-[#D4AF37] p-3 font-semibold text-[#D4AF37]" disabled={rows.length>=10} onClick={()=>{const id=nextId.current++;setRows(old=>[...old,blank(id)])}}>＋ Agregar paquete</button>}
 <div className="rounded-xl bg-[#292318] p-4">
 <p className="text-sm text-[#D4AF37]">Flete estimado {weighed?'· '+billed+' kg':''}</p>
 <div className="mt-2 grid grid-cols-2 gap-2"><div><p className="text-xs text-zinc-300">Dólares</p><strong className="text-2xl">{weighed?'US$ '+money(usd):'—'}</strong></div><div><p className="text-xs text-zinc-300">Soles</p><strong className="text-2xl">{weighed&&pen!==null?'S/ '+money(pen):'—'}</strong></div></div>
 {kind==='electronic'&&<p className="mt-2 text-xs text-amber-400">Electrónicos: cotización de flete referencial. Transporte y cobertura pendientes de aprobación.</p>}
 {weighed&&discount>0&&<p className="mt-2 text-sm text-[#D4AF37]">Ahorras US$ {money(discount)} con Premium.</p>}
 <p className="mt-2 text-xs leading-relaxed text-zinc-300">{agentMode?'Cotización estándar. El descuento Premium se verificará al confirmar. ':''}No incluye seguro ni otros cargos pendientes de confirmación. El importe final se confirma al recibir y medir los paquetes. No se efectúa ningún cobro al solicitar.</p>
 </div></div>
 <section className={section}><h2 className="font-bold text-lg">Remitente en Perú</h2>
 {contacts.map(([key,label])=><label className="grid gap-1 text-sm" key={key}>{label}<input name={'remitente_'+key} required maxLength={300} type={key==='telefono'?'tel':'text'} autoCapitalize="characters" onChange={caps} className={input}/></label>)}
 {agentMode&&<label className="grid gap-1 text-sm">Correo del cliente (necesario para Premium)<input name="remitente_email" type="email" maxLength={254} className={input}/><span className="text-xs text-zinc-400">Usa el correo de su propia cuenta FIVIP. Administración validará los beneficios.</span></label>}
 <label className="grid gap-1 text-sm">Dirección<input name="remitente_direccion" required maxLength={300} autoCapitalize="characters" onChange={caps} className={input}/></label>
 </section>
 <section className={section}><h2 className="font-bold text-lg">Destinatario en Venezuela</h2>
 {contacts.map(([key,label])=><label className="grid gap-1 text-sm" key={key}>{label}<input name={'destinatario_'+key} required maxLength={300} type={key==='telefono'?'tel':'text'} autoCapitalize="characters" onChange={caps} className={input}/></label>)}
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
 {door&&<label className="grid gap-1 text-sm">Dirección exacta de entrega<textarea name="delivery_address" className={input} required minLength={5} maxLength={300} rows={3} autoCapitalize="characters" onChange={caps} placeholder="SECTOR, CALLE, NÚMERO DE CASA O EDIFICIO, PISO Y APARTAMENTO"/><span className="text-xs text-zinc-400">Incluye cualquier referencia que ayude a localizar el domicilio.</span></label>}
 </section>
 {state.error&&<p role="alert" className="text-red-300">{state.error}</p>}
 <button disabled={pending||(!agentMode&&active>=3)||!weighed||(door?(!region||!city):!agency)} className="rounded-xl bg-[#D4AF37] px-4 py-4 font-bold text-black disabled:opacity-50">{pending?'Enviando…':'Enviar solicitud a FIVIP'}</button>
 </form>}
 {context.requests.filter(r=>r.estado!=='Convertido').length>0&&<section className="grid gap-2"><h2 className="font-bold text-lg">Mis solicitudes</h2>{context.requests.filter(r=>r.estado!=='Convertido').map(r=><article key={r.id} className={section}><div className="flex flex-wrap justify-between gap-2"><strong>{r.codigo_env||'Solicitud recibida'}</strong><span className="text-sm text-[#D4AF37]">{r.estado==='Pendiente'?(r.expires_at&&Date.parse(r.expires_at)<=Date.now()?'Vencido':'Pendiente de recepción'):r.estado}</span></div>{agentMode&&<p className="text-sm font-medium">{r.remitente_nombre} → {r.destinatario_nombre}</p>}<p className="text-sm text-zinc-300">{r.destinatario_ciudad?.toLocaleUpperCase('es')}, {r.destinatario_estado?.toLocaleUpperCase('es')} · {r.cantidad_paquetes} paquete(s)</p><p className="text-xs text-zinc-400">{r.delivery_mode==='DOOR'?'Puerta a puerta · Premium · '+(r.delivery_address??''):r.agencia_zoom}</p>{r.expires_at&&<p className="text-xs text-zinc-300">Vence: {new Date(r.expires_at).toLocaleString('es-PE',{timeZone:'America/Lima'})}</p>}{r.estado==='Pendiente'&&(!r.expires_at||Date.parse(r.expires_at)>Date.now())&&<><ReceptionQR token={accountReceptionToken(r.id)} receipt={{reference:r.codigo_env,sender:r.remitente_nombre,destination:[r.destinatario_ciudad,r.destinatario_estado,'Venezuela'].filter(Boolean).join(', '),delivery:r.delivery_mode==='DOOR'?'Entrega a domicilio':r.agencia_zoom,packages:r.cantidad_paquetes,expiresAt:r.expires_at,validityDays:14}}/><form action={cancelShipping} className="grid gap-2 border-t border-zinc-700 pt-2"><input type="hidden" name="id" value={r.id}/><input type="hidden" name="mode" value={agentMode?'agent':'customer'}/><label className="text-xs flex items-center gap-2"><input name="confirm" type="checkbox" required/> Confirmo la cancelación</label><button className="text-sm text-red-300 rounded-lg border border-red-800 p-2">Cancelar pre-registro</button></form></>}</article>)}</section>}
 </div>
}
