'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import {
  GUIDE_STATUSES,
  MAX_GUIDES,
  MAX_PACKAGES,
  ORIGIN_COUNTRY,
  SHIPMENT_STATUSES,
  billableWeight,
  shipmentTotals,
  volumetricWeight,
} from '@/lib/encomiendas'
import { declarationMeta } from '@/lib/preregistro-declaration'
import {collectIntakeDeclaration} from '@/lib/fob-intake'
import { isUuid } from '@/lib/encomiendas-data'
import { ValidationError, amount, date, oneOf, text, type FormState } from '@/lib/form-utils'

const MAX_TEXT = 500

function limited(formData: FormData, key: string, opts?: { required?: boolean; label?: string }) {
  const value = text(formData, key, opts)
  if (value && value.length > MAX_TEXT) throw new ValidationError(`"${opts?.label ?? key}" es demasiado largo.`)
  return value
}

function email(formData: FormData, key: string) {
  const value = limited(formData, key, { label: 'Email' })
  if (value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) throw new ValidationError('El email del remitente no es válido.')
  return value
}

function parties(formData: FormData) {
  return {
    remitente_nombre: limited(formData, 'remitente_nombre', { required: true, label: 'Nombre del remitente' })!,
    remitente_documento: limited(formData, 'remitente_documento'),
    remitente_telefono: limited(formData, 'remitente_telefono'),
    remitente_direccion: limited(formData, 'remitente_direccion'),
    remitente_ciudad: limited(formData, 'remitente_ciudad'),
    remitente_pais: limited(formData, 'remitente_pais') ?? ORIGIN_COUNTRY,
    remitente_email: email(formData, 'remitente_email'),
    destinatario_nombre: limited(formData, 'destinatario_nombre', { required: true, label: 'Nombre del destinatario' })!,
    destinatario_documento: limited(formData, 'destinatario_documento'),
    destinatario_telefono: limited(formData, 'destinatario_telefono'),
    destinatario_observaciones: limited(formData, 'destinatario_observaciones'),
  }
}

type Supabase = NonNullable<Awaited<ReturnType<typeof createClient>>>

async function destination(supabase: Supabase, formData: FormData, onQueryError?: (error: ShipmentDbError) => never) {
  const agencyId = String(formData.get('agencia_zoom_id') ?? '').trim()
  if (agencyId) {
    if (!isUuid(agencyId)) throw new ValidationError('La agencia ZOOM seleccionada no es válida.')
    const { data: agency, error } = await supabase
      .from('zoom_agencias')
      .select('id, estado, ciudad, nombre_agencia, direccion, active')
      .eq('id', agencyId)
      .maybeSingle()
    if (error) onQueryError?.(error)
    if (!agency || !agency.active) throw new ValidationError('La agencia ZOOM seleccionada no está disponible.')
    return {
      destinatario_estado: agency.estado as string,
      destinatario_ciudad: agency.ciudad as string,
      agencia_zoom_id: agency.id as string,
      agencia_zoom: agency.nombre_agencia as string,
      direccion: (agency.direccion as string | null) ?? null,
    }
  }

  const estado = limited(formData, 'destinatario_estado', { required: true, label: 'Estado del destinatario' })!
  const { count, error } = await supabase
    .from('zoom_agencias')
    .select('id', { count: 'exact', head: true })
    .eq('estado', estado)
    .eq('active', true)
  if (error) onQueryError?.(error)
  if (count) throw new ValidationError('Selecciona la agencia ZOOM de destino del catálogo.')
  return {
    destinatario_estado: estado,
    destinatario_ciudad: limited(formData, 'destinatario_ciudad', { required: true, label: 'Ciudad del destinatario' })!,
    agencia_zoom_id: null,
    agencia_zoom: null,
    direccion: null,
  }
}

function parseJsonList(raw: FormDataEntryValue | null, label: string): Record<string, unknown>[] {
  let list: unknown
  try {
    list = JSON.parse(String(raw ?? '[]'))
  } catch {
    throw new ValidationError(`La lista de ${label} no es válida.`)
  }
  if (!Array.isArray(list)) throw new ValidationError(`La lista de ${label} no es válida.`)
  return list.map((item) => (item && typeof item === 'object' ? (item as Record<string, unknown>) : {}))
}

function parsePackages(raw: FormDataEntryValue | null) {
  const list = parseJsonList(raw, 'paquetes')
  if (list.length === 0) throw new ValidationError('Agrega al menos un paquete.')
  if (list.length > MAX_PACKAGES) throw new ValidationError(`Máximo ${MAX_PACKAGES} paquetes por encomienda.`)

  return list.map((p, i) => {
    const n = i + 1
    const ancho = amount(p.ancho, `Ancho del paquete ${n}`)
    const largo = amount(p.largo, `Largo del paquete ${n}`)
    const alto = amount(p.alto, `Alto del paquete ${n}`)
    const peso_fisico = amount(p.peso, `Peso físico del paquete ${n}`)
    if (peso_fisico === null) throw new ValidationError(`Indica el peso físico del paquete ${n}.`)
    const peso_volumetrico = ancho && largo && alto ? volumetricWeight(ancho, largo, alto) : null
    return {
      numero: n,
      ancho,
      largo,
      alto,
      peso_fisico,
      peso_volumetrico,
      peso_facturable: billableWeight(peso_fisico, peso_volumetrico),
    }
  })
}

function parseContent(raw: FormDataEntryValue | null) {
  const lines = parseJsonList(raw, 'contenido')
    .map((l) => ({
      descripcion: String(l.descripcion ?? '').trim(),
      marca: String(l.marca ?? '').trim(),
      cantidad: l.cantidad,
      valor: l.valor,
    }))
    .filter((l) => l.descripcion)
  if (lines.length > 10) throw new ValidationError('Máximo 10 líneas de contenido.')
  return lines.map((l, i) => {
    const n = i + 1
    if (l.descripcion.length > 200) throw new ValidationError(`La descripción de la línea ${n} es demasiado larga.`)
    if (l.marca.length > 80) throw new ValidationError(`La marca de la línea ${n} es demasiado larga.`)
    const cantidad = amount(l.cantidad, `Cantidad de la línea ${n}`)
    if (cantidad !== null && !Number.isInteger(cantidad)) {
      throw new ValidationError(`La cantidad de la línea ${n} debe ser un número entero.`)
    }
    return {
      linea: n,
      descripcion: l.descripcion,
      marca: l.marca || null,
      cantidad,
      valor_usd: amount(l.valor, `Valor USD de la línea ${n}`),
    }
  })
}

function parseGuides(raw: FormDataEntryValue | null, packageCount: number) {
  const guides = parseJsonList(raw, 'guías').filter((g) => String(g.numero_guia ?? '').trim())
  if (guides.length > MAX_GUIDES) throw new ValidationError(`Máximo ${MAX_GUIDES} guías por encomienda.`)
  const seen = new Set<string>()
  return guides.map((g, i) => {
    const n = i + 1
    const numero_guia = String(g.numero_guia).trim().toUpperCase()
    if (!/^[A-Z0-9-]{3,40}$/.test(numero_guia)) throw new ValidationError(`El número de la guía ${n} no es válido.`)
    if (seen.has(numero_guia)) throw new ValidationError(`La guía ${numero_guia} está repetida.`)
    seen.add(numero_guia)
    const estado = String(g.estado ?? 'Asignada')
    if (!(GUIDE_STATUSES as readonly string[]).includes(estado)) {
      throw new ValidationError(`El estado de la guía ${n} no es válido.`)
    }
    const paqueteRaw = String(g.paquete_numero ?? '').trim()
    const paquete_numero = paqueteRaw ? Number(paqueteRaw) : null
    if (paquete_numero !== null && (!Number.isInteger(paquete_numero) || paquete_numero < 1 || paquete_numero > packageCount)) {
      throw new ValidationError(`La guía ${n} está asociada a un paquete que no existe.`)
    }
    return { numero_guia, peso: amount(g.peso, `Peso de la guía ${n}`), estado, paquete_numero }
  })
}

async function requireUser() {
  const supabase = await createClient()
  if (!supabase) return { error: 'Supabase no está conectado.' } as const
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Tu sesión expiró. Inicia sesión nuevamente.' } as const
  return { supabase, user } as const
}

const isUniqueViolation = (error: { code?: string } | null) => error?.code === '23505'

export async function createPreregistro(_prev: FormState, formData: FormData): Promise<FormState> {
  const auth = await requireUser()
  if ('error' in auth) return { error: auth.error ?? null }
  const { supabase, user } = auth

  let record
  try {
    const declaration = await collectIntakeDeclaration(formData)
    const count=Number(formData.get('cantidad_paquetes')||1)
    if(count!==1)throw new ValidationError('Solo se permite un paquete por pre-registro.')
    if (!formData.get('agencia_zoom_id')) throw new ValidationError('Selecciona una agencia ZOOM del catálogo.')
    const contact = (key: string, label: string) => limited(formData, key, { required: true, label })!
    const { direccion, ...dest } = await destination(supabase, formData)
    record = {
      remitente_nombre: contact('remitente_nombre', 'Nombre del remitente'),
      remitente_documento: contact('remitente_documento', 'Documento del remitente'),
      remitente_telefono: contact('remitente_telefono', 'Teléfono del remitente'),
      remitente_direccion: contact('remitente_direccion', 'Dirección'),
      destinatario_nombre: contact('destinatario_nombre', 'Nombre del destinatario'),
      destinatario_documento: contact('destinatario_documento', 'Documento del destinatario'),
      destinatario_telefono: contact('destinatario_telefono', 'Teléfono del destinatario'),
      ...dest,
      agencia_zoom_direccion: direccion,
      cantidad_paquetes:count,
      ...declaration,
    }
  } catch (error) {
    if (error instanceof ValidationError) return { error: error.message }
    throw error
  }

  const { error } = await supabase.from('encomienda_preregistros').insert({ ...record, user_id: user.id })
  if (isUniqueViolation(error)) return { error: 'No se pudo asignar un código único. Intenta nuevamente.' }
  if (error?.message.includes('FIVIP_PRE_LIMIT')) return {error:"Has alcanzado el máximo de 3 pre-registros activos. Cancela uno o entrega tu paquete para liberar un cupo."}
  if (error?.code === '22023') return { error: error.message }
  if (error) return { error: 'No se pudo guardar el pre-registro. Intenta nuevamente.' }

  revalidatePath('/encomiendas', 'layout')
  redirect('/encomiendas/pre-registros')
}

type ShipmentDbError = { message: string; code?: string; details?: string; hint?: string }

function shipmentFailure(table: string, stage: string, error: ShipmentDbError) {
  const { message, code, details, hint } = error
  console.error('[encomiendas] Error guardando encomienda', { table, stage, message, code, details, hint })
  return { error: `Error guardando encomienda: ${message} (Error ${stage}; public.${table})` }
}

export async function createShipment(_prev: FormState, formData: FormData): Promise<FormState> {
  const auth = await requireUser()
  if ('error' in auth) return { error: auth.error ?? null }
  const { supabase, user } = auth

  const preregistroId = String(formData.get('preregistro_id') ?? '')
  if (preregistroId && !isUuid(preregistroId)) return { error: 'El pre-registro no es válido.' }
  if (preregistroId) {
    const { data: pre, error } = await supabase
      .from('encomienda_preregistros')
      .select('estado,contenido_declarado,expires_at')
      .eq('id', preregistroId)
      .maybeSingle()
    if (error) return shipmentFailure('encomienda_preregistros', 'consultando pre-registro', error)
    if (!pre) return { error: 'El pre-registro no existe o no tienes acceso.' }
    if (pre.expires_at && new Date(pre.expires_at).getTime()<=Date.now()) return {error:'El pre-registro venció. Solicita un nuevo registro.'}
    if (pre.estado !== 'Pendiente') return { error: 'Este pre-registro ya fue convertido o anulado.' }
    const metadata=declarationMeta(pre.contenido_declarado)
    if(metadata?.kind==='electronic')return {error:'Electrónico pendiente de aprobación del transportista y cobertura. No se puede convertir todavía.'}
    if(metadata?.review==='review' && formData.get('fob_reviewed')!=='on')return {error:'Confirma la revisión de mercancía y valor FOB con el cliente.'}
  }

  let shipment
  let packages: ReturnType<typeof parsePackages>
  let content: ReturnType<typeof parseContent>
  let guides: ReturnType<typeof parseGuides>
  try {
    packages = parsePackages(formData.get('paquetes'))
    content = parseContent(formData.get('contenido'))
    guides = parseGuides(formData.get('guias'), packages.length)
    const { direccion, ...dest } = await destination(supabase, formData, error => {
      throw new ValidationError(shipmentFailure('zoom_agencias', 'consultando agencia ZOOM', error).error)
    })
    const linesTotal = content.some((l) => l.valor_usd !== null)
      ? Math.round(content.reduce((sum, l) => sum + (l.valor_usd ?? 0), 0) * 100) / 100
      : null
    const declaredTotal=amount(formData.get('valor_fob'), 'Total FOB')
    if(linesTotal!==null&&declaredTotal!==null&&Math.round(declaredTotal*100)!==Math.round(linesTotal*100))throw new ValidationError('El FOB total debe coincidir con la suma de las líneas declaradas.')
    const verifiedFob = declaredTotal ?? linesTotal
    if (verifiedFob == null || verifiedFob <= 0) throw new ValidationError('Confirma un valor FOB positivo antes de registrar.')
    const packageFob = packages.length === 1 ? [verifiedFob] : formData.getAll('fob_paquete').map((v,i) => amount(v, 'FOB paquete '+(i+1)))
    if (packageFob.length !== packages.length || packageFob.some(v => v == null || v <= 0) || packageFob.reduce<number>((sum,v) => sum+Math.round((v??0)*100),0) !== Math.round(verifiedFob*100)) {
      throw new ValidationError('Indica el FOB positivo de cada paquete. La suma debe coincidir con el FOB total.')
    }
    shipment = {
      fob_por_paquete: packageFob,
      ...parties(formData),
      ...dest,
      agencia_zoom_direccion: direccion,
      preregistro_id: preregistroId || null,
      contenido_declarado: content.map((l) => (l.cantidad ? `${l.cantidad} x ${l.descripcion}` : l.descripcion)).join('\n') || null,
      codigo_guia: guides.map((g) => g.numero_guia).join(', ') || null,
      valor_fob: verifiedFob,
      estado: oneOf(formData, 'estado', SHIPMENT_STATUSES, 'Estado de encomienda') ?? 'Recibida',
      fecha_recepcion: date(formData, 'fecha_recepcion', 'Fecha de recepción'),
      fecha_salida: date(formData, 'fecha_salida', 'Fecha de salida'),
      fecha_llegada_estimada: date(formData, 'fecha_llegada_estimada', 'Fecha estimada de llegada'),
      observaciones: limited(formData, 'observaciones'),
      ...shipmentTotals(packages),
    }
    if (preregistroId && packages.some(p=>!p.peso_fisico || !p.ancho || !p.largo || !p.alto)) {
      throw new ValidationError('Ingresa el peso y las medidas reales de todos los paquetes antes de convertir el pre-registro.')
    }
    if (formData.get('reception_qr')==='1' && (!preregistroId || !shipment.fecha_recepcion || shipment.estado!=='Recibida' || packages.some(p=>!p.peso_fisico || !p.ancho || !p.largo || !p.alto))) {
      throw new ValidationError('Confirma la recepción, fecha, peso y medidas físicas de cada paquete.')
    }
    if (shipment.fecha_salida && shipment.fecha_recepcion && shipment.fecha_salida < shipment.fecha_recepcion) {
      throw new ValidationError('La fecha de salida no puede ser anterior a la recepción.')
    }
    if (shipment.fecha_llegada_estimada && shipment.fecha_salida && shipment.fecha_llegada_estimada < shipment.fecha_salida) {
      throw new ValidationError('La llegada estimada no puede ser anterior a la salida.')
    }
  } catch (error) {
    if (error instanceof ValidationError) return { error: error.message }
    throw error
  }

  const { data: createdId, error } = await supabase.rpc('fivip_create_shipment_v6', {
    p_shipment: { ...shipment, premium_cliente: formData.get('premium_cliente') || null, kg_previstos: Number(formData.get('kg_previstos') || 0), door_confirmed: formData.get('door_confirmed') === 'on' }, p_packages: packages, p_content: content, p_guides: guides,
  })
  if (error || !createdId) return shipmentFailure('encomiendas', 'guardando encomienda y documentos', error ?? { message: 'El registro no devolvió un ID.' })

  revalidatePath('/encomiendas', 'layout')
  redirect(`/encomiendas/listado?creada=${createdId}`)
}

export async function updateShipmentStatus(_prev: FormState, formData: FormData): Promise<FormState> {
  const db=await createClient()
  if(!db) return {error:'Servicio no disponible.'}
  const {data:{user}}=await db.auth.getUser()
  if(!user) return {error:'Inicia sesión nuevamente.'}
  const id=String(formData.get('id')??'')
  const estado=String(formData.get('estado')??'')
  if(!isUuid(id)||!(SHIPMENT_STATUSES as readonly string[]).includes(estado)) return {error:'Estado inválido.'}
  if(estado==='Entregada'){
    const {data:guides,error:guideError}=await db.from('encomienda_guias').select('estado').eq('encomienda_id',id)
    if(guideError) return {error:'No se pudieron verificar las guías.'}
    if(guides?.some(g=>g.estado!=='Entregada')) return {error:'Primero confirma la entrega de cada guía.'}
  }
  const {data,error}=await db.from('encomiendas').update({estado}).eq('id',id).eq('company_id','4b3e0add-49d9-4657-9952-2ba6c3ee3c7a').select('id')
  if(error?.message?.includes('FIVIP_PAGO_PENDIENTE'))return {error:'Despacho bloqueado: registra el pago completo de la encomienda antes de confirmar.'}
  if(error||!data?.length) return {error:'No se pudo actualizar el estado o no tienes permiso.'}
  revalidatePath('/encomiendas/listado')
  revalidatePath('/cliente/encomiendas')
  revalidatePath('/empresa/encomiendas/almacen')
  return {error:null}
}
