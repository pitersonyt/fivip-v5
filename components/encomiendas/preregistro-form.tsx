'use client'

import { useActionState, useState, type ReactNode } from 'react'
import { ComputedField, SelectField, TextField, Field } from '@/components/forms/form-fields'
import { FormActions } from '@/components/forms/form-actions'
import type { ZoomAgencyOption } from '@/components/encomiendas/party-fields'
import { SmartDeclaration, ElectronicDeclaration } from '@/components/encomiendas/smart-declaration'
import Image from 'next/image'
import { PreregistroDeclaration } from '@/components/encomiendas/preregistro-declaration'
import { createPreregistro } from '@/app/(app)/encomiendas/actions'
import { initialFormState } from '@/lib/form-utils'
import { createGuestPreregistro, type GuestFormState } from '@/app/pre-registro/actions'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="overflow-hidden rounded-lg border border-border bg-card">
    <h2 className="bg-sidebar px-4 py-2.5 text-sm font-semibold text-sidebar-foreground">{title}</h2>{children}
  </section>
}

const options = (values: string[]) => [...new Set(values)].sort((a, b) => a.localeCompare(b, 'es'))

function Destination({ agencies, catalogError, guest }: { agencies: ZoomAgencyOption[]; catalogError?: string; guest?: boolean }) {
  const [estado, setEstado] = useState('')
  const [ciudad, setCiudad] = useState('')
  const [agencyId, setAgencyId] = useState('')
  const inState = agencies.filter(a => a.estado === estado)
  const inCity = inState.filter(a => a.ciudad === ciudad)
  const selectedAgency = inCity.find(a => a.id === agencyId)
  return <>
    {catalogError && <p role="alert" className="col-span-full text-sm text-destructive">No se pudo cargar el catálogo ZOOM: {catalogError}</p>}
    <SelectField id="destinatario_estado" label="Estado" uppercaseOptions disabled={!agencies.length} required value={estado} onChange={e => { setEstado(e.target.value); setCiudad(''); setAgencyId('') }} options={options(agencies.map(a => a.estado))} placeholder={catalogError ? 'Error al cargar el catálogo' : agencies.length ? 'Seleccionar estado' : 'Sin agencias disponibles'} />
    <SelectField id="destinatario_ciudad" label="Ciudad / Zona" uppercaseOptions required disabled={!estado} value={ciudad} onChange={e => { setCiudad(e.target.value); setAgencyId('') }} options={options(inState.map(a => a.ciudad))} placeholder="Seleccionar ciudad / zona" />
    <Field id="agencia_zoom_id" label="Agencia ZOOM">
      <select name="agencia_zoom_id" id="agencia_zoom_id" required value={agencyId} onChange={e => setAgencyId(e.target.value)} disabled={!ciudad} aria-describedby={selectedAgency ? 'direccion-agencia-zoom' : undefined} className="h-9 w-full min-w-0 rounded-md border border-input bg-card px-3 text-sm disabled:opacity-50">
        <option value="" disabled>Seleccionar agencia</option>
        {inCity.map(a => <option key={a.id} value={a.id}>{a.nombre_agencia}</option>)}
      </select>
      <div id="direccion-agencia-zoom" aria-live="polite" aria-atomic="true" className="empty:hidden text-sm text-muted-foreground">
        {selectedAgency && <><span className="block font-medium text-foreground">Dirección de la agencia ZOOM:</span>{selectedAgency.direccion?.trim().toLocaleUpperCase('es') || 'No disponible en el catálogo.'}</>}
      </div>
    </Field>
    {!guest && <ComputedField id="codigo_env" label="Código de envío FIVIP" value="Automático al guardar" hint="Prefijo del estado y correlativo global de envíos." />}
  </>
}

function ContactFields({ party }: { party: 'remitente' | 'destinatario' }) {
  return <>
    <TextField id={`${party}_nombre`} label="Nombre y apellido" maxLength={500} required />
    <TextField id={`${party}_documento`} label="Cédula / Documento" maxLength={500} required />
    <TextField id={`${party}_telefono`} label="Teléfono / WhatsApp" type="tel" maxLength={500} required />
  </>
}

export function PreregistroForm({ disabled, agencies, catalogError, guest = false }: { disabled: boolean; agencies: ZoomAgencyOption[]; catalogError?: string; guest?: boolean }) {
  const [state, formAction, pending] = useActionState<GuestFormState, FormData>(guest ? createGuestPreregistro : createPreregistro, initialFormState)
  const [kind,setKind]=useState<'general'|'electronic'|null>(null)
  if (guest && state.reference) return <section role="status" className="grid gap-4 rounded-2xl border border-[#D4AF37]/50 bg-card p-6 text-center"><h2 className="text-xl font-bold text-[#D4AF37]">¡Pre-registro recibido!</h2><p>Tu solicitud está pendiente de revisión por FIVIP.</p><p className="font-mono text-lg font-semibold">Referencia: {state.reference}</p><p className="text-sm text-muted-foreground">Conserva esta referencia. Te contactaremos por WhatsApp para coordinar la recepción. Aún no es una guía ni un comprobante de envío.</p><a className="rounded-xl border border-[#D4AF37]/50 p-3 text-[#D4AF37]" href="/pre-registro">Registrar otra encomienda</a></section>
  if(guest&&!kind)return <section className="grid gap-4">
    <h2 className="text-center text-2xl font-bold">¿Qué deseas enviar?</h2>
    {([{kind:'general',title:'ENCOMIENDA GENERAL',description:'Ropa, calzado, juguetes y hogar',image:'/shipping-general.webp'},{kind:'electronic',title:'ENVÍO DE ELECTRÓNICOS',description:'Celulares, tablets y laptops',image:'/shipping-electronics.webp'}] as const).map(option=><button key={option.kind} type="button" onClick={()=>setKind(option.kind)} className="group overflow-hidden rounded-2xl border-2 border-[#D4AF37]/75 bg-[#191919] text-left transition hover:border-[#D4AF37] focus-visible:outline focus-visible:outline-[#D4AF37]">
      <Image src={option.image} alt="" width={734} height={400} className="aspect-[1.9] w-full object-cover" unoptimized/>
      <div className="flex items-center justify-between gap-3 p-4"><div className="border-l-4 border-[#D4AF37] pl-3"><h3 className="text-lg font-bold sm:text-xl">{option.title}</h3><p className="text-sm text-zinc-300">{option.description}</p>{option.kind==='electronic'&&<p className="text-sm font-medium text-[#D4AF37]">1 equipo por paquete y guía</p>}</div><span aria-hidden="true" className="text-3xl text-[#D4AF37]">›</span></div>
    </button>)}
  </section>
  return <form action={formAction} className="flex flex-col gap-4 [&_input:not([type=email])]:uppercase [&_textarea]:uppercase [&_select]:uppercase" aria-label="Nuevo pre-registro">
    {guest&&<div className="flex items-center justify-between gap-3 rounded-xl border border-[#D4AF37]/40 bg-[#201c13] p-3"><span className="text-sm font-bold text-[#D4AF37]">{kind==='electronic'?'ENVÍO DE ELECTRÓNICOS':'ENCOMIENDA GENERAL'}</span><button type="button" disabled={pending} onClick={()=>{if(window.confirm('¿Cambiar tipo de envío? Se borrarán los datos de este formulario.'))setKind(null)}} className="text-sm underline">Cambiar</button></div>}
    <fieldset disabled={pending} className="flex min-w-0 flex-col gap-4">
      <Section title="1. DATOS DEL REMITENTE"><div className="grid gap-3 p-4 sm:grid-cols-2">
        <ContactFields party="remitente" /><TextField id="remitente_direccion" label="Dirección" maxLength={500} required />
      </div></Section>
      <Section title="2. DATOS DEL DESTINATARIO"><div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
        <ContactFields party="destinatario" /><Destination agencies={agencies} catalogError={catalogError} guest={guest} />
      </div></Section>
      <Section title="3. MERCANCÍA DECLARADA">{guest && (kind==='electronic'?<input type="hidden" name="cantidad_paquetes" value="1"/>:<div className="p-4"><TextField id="cantidad_paquetes" label="Cantidad de paquetes" type="number" min={1} max={50} step={1} defaultValue="1" required /></div>)}{guest?(kind==='electronic'?<ElectronicDeclaration/>:<SmartDeclaration/>):<PreregistroDeclaration/>}</Section>
      {guest && <><input name="website" type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" /><label className="flex items-start gap-3 rounded-xl border border-border bg-card p-4 text-sm"><input name="consent" type="checkbox" required className="mt-1 size-5 shrink-0 accent-[#D4AF37]"/><span>Autorizo a FIVIP a usar los datos proporcionados para gestionar mi envío y contactarnos por WhatsApp. Confirmo que la información de remitente, destinatario y contenido es veraz.</span></label></>}
    </fieldset>
    {guest ? <div className="grid gap-3">{state.error && <p role="alert" className="rounded-xl border border-red-500/50 p-3 text-sm text-red-300">{state.error}</p>}<button disabled={pending || disabled || !agencies.length} className="min-h-12 rounded-xl bg-[#D4AF37] px-4 font-bold text-black disabled:opacity-50" type="submit">{pending ? "Enviando…" : "Enviar pre-registro"}</button></div> : <FormActions cancelHref="/encomiendas/pre-registros" disabled={disabled || !agencies.length} pending={pending} error={state.error} submitLabel="Guardar pre-registro" />}
  </form>
}
