import { createClient } from '@/lib/supabase/server'
import {loadDispatchPayments} from '@/lib/shipment-dispatch-payment'

export type PartyData = {
  delivery_mode?: string
  delivery_address?: string | null
  remitente_nombre: string
  remitente_documento: string | null
  remitente_telefono: string | null
  remitente_direccion: string | null
  remitente_ciudad: string | null
  remitente_pais: string | null
  remitente_email: string | null
  destinatario_nombre: string
  destinatario_documento: string | null
  destinatario_telefono: string | null
  destinatario_estado: string | null
  destinatario_ciudad: string | null
  agencia_zoom: string | null
  agencia_zoom_id?: string | null
  destinatario_observaciones: string | null
}

export type Preregistro = PartyData & {
  expires_at?: string
  registered_agent_id?: string|null
  agent_client_id?: string|null
  user_id?: string
  customer_packages?: {peso:number|null; ancho:number|null; largo:number|null; alto:number|null; fob:number; contenido:string}[] | null
  id: string
  codigo_env: string | null
  cantidad_paquetes: number | null
  contenido_declarado: string | null
  valor_fob: number | null
  observaciones: string | null
  estado: string
  encomienda_id: string | null
  created_at: string
}

export type Shipment = PartyData & {
  id: string
  codigo: string
  codigo_env: string | null
  preregistro_id: string | null
  valor_fob: number | null
  estado: string
  fecha_recepcion: string | null
  fecha_salida: string | null
  fecha_llegada_estimada: string | null
  observaciones: string | null
  cantidad_paquetes: number
  peso_fisico_total: number
  peso_volumetrico_total: number
  peso_facturable_total: number
  premium_kg?: number
  tarifa_usd_kg?: number | null
  importe_cobro_usd?: number | null
  flete_usd?: number | null
  flete_pen?: number | null
  cargo_fob_usd?: number | null
  cargo_fob_pen?: number | null
  fob_por_paquete?: number[] | null
  tipo_cambio_pen_base?: number | null
  margen_cambio_pct?: number | null
  tipo_cambio_pen_cobro?: number | null
  importe_cobro_pen?: number | null
  tipo_cambio_pen_referencia_at?: string | null
  tipo_cambio_pen_fuente?: string | null
  revisado: boolean
  agencia_zoom_direccion?: string | null
  created_at: string
}

export type ShipmentPackage = {
  numero: number
  ancho: number | null
  largo: number | null
  alto: number | null
  peso_fisico: number
  peso_volumetrico: number | null
  peso_facturable: number | null
}

export type ContentLine = {
  linea: number
  descripcion: string
  cantidad: number | null
  marca?: string | null
  valor_usd?: number | null
}

export type Guide = {
  numero_guia: string
  peso: number | null
  estado: string
  paquete_numero: number | null
}

export type ShipmentDocument = {
  shipment: Shipment
  paquetes: ShipmentPackage[]
  contenido: ContentLine[]
  guias: Guide[]
}

type Result<T> = { data: T; error: string | null }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const isUuid = (value: string | null | undefined): value is string => Boolean(value && UUID.test(value))

const LOAD_ERROR = 'No se pudieron cargar los datos. Verifica que la migración de Encomiendas esté aplicada.'

export type ShipmentQuoteRate = { reference: number; referenceAt: string; source: string | null }

export async function getShipmentQuoteRate(): Promise<ShipmentQuoteRate | null> {
  const supabase = await createClient()
  if (!supabase) return null
  const { data, error } = await supabase
    .from('fivip_fx_routes')
    .select('reference_per_usdt,reference_at,reference_source')
    .eq('company_id', '4b3e0add-49d9-4657-9952-2ba6c3ee3c7a')
    .eq('country_code', 'PE')
    .eq('currency_code', 'PEN')
    .eq('payment_channel', 'general')
    .eq('active', true)
    .gt('reference_per_usdt', 0)
    .not('reference_at', 'is', null)
    .order('reference_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  const reference = Number(data?.reference_per_usdt)
  if (error || !data?.reference_at || !Number.isFinite(reference) || reference <= 0) return null
  return { reference, referenceAt: data.reference_at, source: data.reference_source ?? null }
}

export async function listPreregistros(): Promise<Result<Preregistro[]>> {
  const supabase = await createClient()
  if (!supabase) return { data: [], error: null }
  const { data, error } = await supabase
    .from('encomienda_preregistros')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200)
  return { data: (data as Preregistro[] | null) ?? [], error: error ? LOAD_ERROR : null }
}

export async function getPreregistro(id: string | undefined) {
  if (!isUuid(id)) return null
  const supabase = await createClient()
  if (!supabase) return null
  const { data } = await supabase.from('encomienda_preregistros').select('*').eq('id', id).maybeSingle()
  return (data as Preregistro | null) ?? null
}

export async function listShipments(): Promise<Result<Shipment[]>> {
  const supabase = await createClient()
  if (!supabase) return { data: [], error: null }
  const { data, error } = await supabase
    .from('encomiendas')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200)
  return { data: (data as Shipment[] | null) ?? [], error: error ? LOAD_ERROR : null }
}

export async function getShipmentDocument(id: string): Promise<ShipmentDocument | null> {
  if (!isUuid(id)) return null
  const supabase = await createClient()
  if (!supabase) return null

  const [shipment, paquetes, contenido, guias] = await Promise.all([
    supabase.from('encomiendas').select('*').eq('id', id).maybeSingle(),
    supabase.from('encomienda_paquetes').select('*').eq('encomienda_id', id).order('numero'),
    supabase.from('encomienda_contenido').select('*').eq('encomienda_id', id).order('linea'),
    supabase.from('encomienda_guias').select('*').eq('encomienda_id', id).order('created_at'),
  ])
  if (!shipment.data) return null

  return {
    shipment: shipment.data as Shipment,
    paquetes: (paquetes.data as ShipmentPackage[] | null) ?? [],
    contenido: (contenido.data as ContentLine[] | null) ?? [],
    guias: (guias.data as Guide[] | null) ?? [],
  }
}

export type GuideRecord = Guide & { id: string; encomienda_id: string; created_at: string }

const ASSIGNABLE_COLUMNS =
  'id, codigo, codigo_env, remitente_nombre, destinatario_nombre, agencia_zoom, cantidad_paquetes, peso_facturable_total, fecha_salida, fecha_llegada_estimada, created_at'

export type AssignableShipment = Pick<
  Shipment,
  | 'id'
  | 'codigo'
  | 'codigo_env'
  | 'remitente_nombre'
  | 'destinatario_nombre'
  | 'agencia_zoom'
  | 'cantidad_paquetes'
  | 'peso_facturable_total'
  | 'fecha_salida'
  | 'fecha_llegada_estimada'
  | 'created_at'
>

export type GuidesOverview = { guides: GuideRecord[]; shipments: AssignableShipment[] }

const loadFailure = (table: string, operation: string, error: { message: string; code?: string }) =>
  `Error cargando ${table === 'encomienda_guias' ? 'guías ZOOM' : 'encomiendas'}: ${error.message}${
    error.code ? ` [${error.code}]` : ''
  } (${operation}; public.${table})`

export async function getGuidesOverview(): Promise<Result<GuidesOverview>> {
  const empty: GuidesOverview = { guides: [], shipments: [] }
  const supabase = await createClient()
  if (!supabase) return { data: empty, error: null }

  const [guides, shipments] = await Promise.all([
    supabase
      .from('encomienda_guias')
      .select('id, encomienda_id, numero_guia, peso, estado, paquete_numero, created_at')
      .order('created_at', { ascending: false })
      .limit(500),
    supabase.from('encomiendas').select(ASSIGNABLE_COLUMNS).order('created_at', { ascending: false }).limit(500),
  ])
  if (guides.error) return { data: empty, error: loadFailure('encomienda_guias', 'SELECT', guides.error) }
  if (shipments.error) return { data: empty, error: loadFailure('encomiendas', 'SELECT', shipments.error) }

  const guideList = (guides.data as GuideRecord[] | null) ?? []
  const shipmentList = (shipments.data as AssignableShipment[] | null) ?? []
  const known = new Set(shipmentList.map((s) => s.id))
  const missing = [...new Set(guideList.map((g) => g.encomienda_id).filter((id) => !known.has(id)))]
  if (missing.length) {
    const { data, error } = await supabase.from('encomiendas').select(ASSIGNABLE_COLUMNS).in('id', missing)
    if (error) return { data: empty, error: loadFailure('encomiendas', 'SELECT', error) }
    shipmentList.push(...((data as AssignableShipment[] | null) ?? []))
  }

  return { data: { guides: guideList, shipments: shipmentList }, error: null }
}

export type ManifestRow = Shipment & { contenido_declarado?: string | null; guias: string[]; paquetes?: ShipmentPackage[]; contenido?: ContentLine[] }

export type Manifest = {
  fecha_salida: string | null
  fechas_disponibles: string[]
  rows: ManifestRow[]
  dispatchBlocked?: string[]
  totales: {
    encomiendas: number
    paquetes: number
    peso_fisico: number
    peso_volumetrico: number
    peso_facturable: number
    fob: number
  }
}

const round2 = (n: number) => Math.round(n * 100) / 100

export async function getManifest(requestedDate?: string): Promise<Result<Manifest>> {
  const empty: Manifest = {
    fecha_salida: null,
    fechas_disponibles: [],
    rows: [],
    totales: { encomiendas: 0, paquetes: 0, peso_fisico: 0, peso_volumetrico: 0, peso_facturable: 0, fob: 0 },
  }
  const supabase = await createClient()
  if (!supabase) return { data: empty, error: null }

  const { data: dates, error: datesError } = await supabase
    .from('encomiendas')
    .select('fecha_salida')
    .not('fecha_salida', 'is', null)
    .order('fecha_salida', { ascending: false })
    .limit(500)
  if (datesError) return { data: empty, error: LOAD_ERROR }

  const fechas = [...new Set((dates ?? []).map((d) => d.fecha_salida as string))]
  const fecha =
    requestedDate && /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) ? requestedDate : (fechas[0] ?? null)
  if (!fecha) return { data: { ...empty, fechas_disponibles: fechas }, error: null }

  const { data: shipments, error, count } = await supabase
    .from('encomiendas')
    .select('*',{count:'exact'})
    .eq('company_id','4b3e0add-49d9-4657-9952-2ba6c3ee3c7a')
    .eq('fecha_salida', fecha)
    .neq('estado','Pre-registrada')
    .neq('estado','Devuelta')
    .order('created_at')
  if (error || count!==shipments?.length) return { data: empty, error: LOAD_ERROR }

  const list = (shipments as Shipment[] | null) ?? []
  const ids = list.map((s) => s.id)
  const payments=await loadDispatchPayments(ids)
  const dispatchBlocked=list.filter(s=>payments.get(s.id)?.ready!==true).map(s=>s.codigo_env??s.codigo)
  const batches: string[][]=[]
  for(let i=0;i<ids.length;i+=15) batches.push(ids.slice(i,i+15))
  const details=await Promise.all(batches.map(batch=>Promise.all([
    supabase.from('encomienda_guias').select('encomienda_id,numero_guia').in('encomienda_id',batch),
    supabase.from('encomienda_paquetes').select('encomienda_id,numero,ancho,largo,alto,peso_fisico,peso_volumetrico,peso_facturable').in('encomienda_id',batch).order('numero'),
    supabase.from('encomienda_contenido').select('encomienda_id,linea,descripcion,marca,cantidad,valor_usd').in('encomienda_id',batch).order('linea'),
  ])))
  if(details.some(group=>group.some(result=>result.error)))return {data:empty,error:LOAD_ERROR}
  const guias=details.flatMap(group=>group[0].data??[])
  const paquetes=details.flatMap(group=>group[1].data??[])
  const contenido=details.flatMap(group=>group[2].data??[])
  const rows: ManifestRow[] = list.map((s) => ({
    ...s,
    guias: guias.filter(g=>g.encomienda_id===s.id).map(g=>g.numero_guia),
    paquetes: paquetes.filter(g=>g.encomienda_id===s.id) as ShipmentPackage[],
    contenido: contenido.filter(g=>g.encomienda_id===s.id) as ContentLine[],
  }))
  const sum = (pick: (r: ManifestRow) => number | null) => round2(rows.reduce((acc, r) => acc + Number(pick(r) ?? 0), 0))

  return {
    data: {
      fecha_salida: fecha,
      fechas_disponibles: fechas,
      rows,
      dispatchBlocked,
      totales: {
        encomiendas: rows.length,
        paquetes: sum((r) => r.cantidad_paquetes),
        peso_fisico: sum((r) => r.peso_fisico_total),
        peso_volumetrico: sum((r) => r.peso_volumetrico_total),
        peso_facturable: sum((r) => r.peso_facturable_total),
        fob: sum((r) => r.valor_fob),
      },
    },
    error: null,
  }
}
