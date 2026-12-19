/** Traduce únicamente eventos explícitos observados en ZOOM.
 * No usa la ciudad de una agencia intermedia como confirmación de retiro.
 * No ejecuta consultas, modifica registros ni envía notificaciones.
 */
export type ZoomHistoryEvent = {
  sequence: number
  status: string
  city: string
  office: string
  occurredAt: string // Marca temporal del proveedor, con zona horaria.
}
export type ZoomMilestone = 'caracas' | 'pickup' | 'delivered'
export type ZoomGuideState = 'Asignada' | 'Registrada en Caracas' | 'En tránsito' | 'En agencia ZOOM' | 'Disponible para retirar' | 'Entregada'
export type ZoomHistorySummary = {
  state: ZoomGuideState
  milestones: Partial<Record<ZoomMilestone, ZoomHistoryEvent>>
  pickupOffice: string | null
  latestEvent: ZoomHistoryEvent | null
}
function normalize(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase()
}
export function summarizeZoomHistory(events: readonly ZoomHistoryEvent[]): ZoomHistorySummary {
  const sorted = events.filter(e => Number.isInteger(e.sequence) && Number.isFinite(Date.parse(e.occurredAt)))
    .slice().sort((a,b) => a.sequence-b.sequence)
  const milestones: ZoomHistorySummary['milestones'] = {}
  let state: ZoomGuideState = 'Asignada'
  let pickupOffice: string | null = null
  for (const event of sorted) {
    const status=normalize(event.status)
    const city=normalize(event.city)
    if (state === 'Entregada') continue
    if (status.startsWith('ENTREGADO AL CLIENTE')) {
      milestones.delivered ??= event
      state='Entregada'
    } else if (status === 'DISPONIBLE PARA EL RETIRO EN TAQUILLA' && event.office.trim()) {
      milestones.pickup ??= event
      state='Disponible para retirar'
      pickupOffice=event.office
    } else if (state !== 'Disponible para retirar') {
      if (status === 'ENVIO PROCESADO EN ORIGEN' && city === 'CARACAS') {
        milestones.caracas ??= event
        if (state === 'Asignada') state='Registrada en Caracas'
      } else if (status.startsWith('RECIBIDO EN LA TAQUILLA DESTINO')) {
        state='En agencia ZOOM'
      } else if (status === 'EN TRANSITO A SU DESTINO' || status === 'DESPACHADO AL LUGAR DE ENTREGA' || status === 'PROCESADO EN LA SUCURSAL DE DESTINO') {
        state='En tránsito'
      }
    }
  }
  return {state,milestones,pickupOffice,latestEvent:sorted.at(-1)??null}
}
