/** Official ZOOM getInfoTracking adapter. Server-only callers; no automatic status writes. */
export type ZoomTrackingConfig = { endpoint: string; customerCode: string }
export type ProviderTrackingEvent = { code: number; status: string; date: string; time: string | null }
export type ProviderTrackingResult = { events: ProviderTrackingEvent[]; checkedAt: string }

export function getZoomTrackingConfig(env: Record<string, string | undefined>): ZoomTrackingConfig | null {
  const endpoint = env.ZOOM_TRACKING_ENDPOINT?.trim()
  const customerCode = env.ZOOM_CUSTOMER_CODE?.trim()
  if (!endpoint || !customerCode || !/^\d{1,20}$/.test(customerCode)) return null
  try {
    const url = new URL(endpoint)
    // The documented sandbox is never a valid source for live FIVIP shipments.
    if (url.protocol !== 'https:' || !(url.hostname === 'zoom.red' || url.hostname.endsWith('.zoom.red')) ||
        url.hostname === 'sandbox.zoom.red' || url.username || url.password || url.port || url.search || url.hash ||
        !url.pathname.endsWith('/getInfoTracking')) return null
    return { endpoint: url.href, customerCode }
  } catch { return null }
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : null
}
function validDate(date: unknown): date is string {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false
  const parsed = Date.parse(date + 'T00:00:00Z')
  return Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0,10) === date
}
export function parseZoomTrackingResponse(raw: unknown, guide: string, customerCode: string): ProviderTrackingEvent[] {
  const data = record(raw)
  if (!data || data.codrespuesta !== 'COD_000' || !Array.isArray(data.entidadRespuesta) ||
      data.entidadRespuesta.length === 0 || data.entidadRespuesta.length > 1000) throw new Error('Sin historial verificable de ZOOM')
  return data.entidadRespuesta.map(value => {
    const row = record(value)
    if (!row || String(row.guia) !== guide || String(row.codigo_cliente) !== customerCode ||
        typeof row.descripcion_estatus !== 'string' || !row.descripcion_estatus.trim() || row.descripcion_estatus.length > 250 ||
        !(typeof row.codigo_estatus === 'number' && Number.isSafeInteger(row.codigo_estatus) && row.codigo_estatus >= 0) ||
        !validDate(row.fecha)) throw new Error('Respuesta ZOOM no verificable')
    // Missing hours must stay missing; don't fabricate an event timestamp.
    const time = typeof row.hora === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(row.hora) ? row.hora : null
    // Never expose the receiver, reference, account code or raw response.
    return { code: row.codigo_estatus, status: row.descripcion_estatus.trim(), date: row.fecha, time }
  })
}
export async function fetchZoomTracking(config: ZoomTrackingConfig, guide: string, fetcher: typeof fetch = fetch): Promise<ProviderTrackingResult> {
  if (!/^\d{1,20}$/.test(guide)) throw new Error('Guía inválida')
  const safe = getZoomTrackingConfig({ ZOOM_TRACKING_ENDPOINT: config.endpoint, ZOOM_CUSTOMER_CODE: config.customerCode })
  if (!safe) throw new Error('Configuración ZOOM pendiente')
  const url = new URL(safe.endpoint)
  url.searchParams.set('tipo_busqueda','1')
  url.searchParams.set('codigo',guide)
  url.searchParams.set('codigo_cliente',safe.customerCode)
  const response = await fetcher(url,{ method:'GET', headers:{Accept:'application/json'}, cache:'no-store', redirect:'error', signal:AbortSignal.timeout(10000) })
  if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) throw new Error('Respuesta ZOOM inválida')
  const raw = await response.text()
  if (raw.length > 500_000) throw new Error('Respuesta ZOOM demasiado extensa')
  return { events:parseZoomTrackingResponse(JSON.parse(raw),guide,safe.customerCode), checkedAt:new Date().toISOString() }
}
