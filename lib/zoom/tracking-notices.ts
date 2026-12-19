import type { ZoomHistorySummary, ZoomMilestone } from './normalize-zoom-events'

export const ZOOM_NOTIFICATION_TYPES = {
  caracas: 'zoom_arrived_caracas',
  pickup: 'zoom_pickup_available',
  delivered: 'zoom_delivered',
} as const
export type ZoomNotice = {
  milestone: ZoomMilestone
  eventType: typeof ZOOM_NOTIFICATION_TYPES[ZoomMilestone]
  title: string
  body: string
  occurredAt: string
}
type SummaryByGuide = { guide: string; summary: ZoomHistorySummary }

/** Planifica avisos de la encomienda completa, no de cada movimiento.
 * Registrar los eventType enviados con unicidad por encomienda en la base.
 * Para importaciones históricas, trackingStartedAt debe ser la fecha de
 * activación para no notificar eventos anteriores como novedades.
 * Si falta una guía o su historial no fue verificado, no concluir que
 * todos los paquetes alcanzaron un hito.
 */
export function planZoomNotices(input: {
  shipmentCode: string
  expectedPackages: number
  histories: readonly SummaryByGuide[]
  trackingStartedAt: string
  alreadyNotified: readonly ZoomMilestone[]
}): ZoomNotice[] {
  const {shipmentCode, expectedPackages, histories, trackingStartedAt, alreadyNotified}=input
  const start=Date.parse(trackingStartedAt)
  if (!Number.isFinite(start) || !Number.isInteger(expectedPackages) || expectedPackages<1 ||
      histories.length!==expectedPackages || histories.some(h=>!h.guide.trim()) ||
      new Set(histories.map(h=>h.guide)).size!==expectedPackages) return []
  const summaries=histories.map(h=>h.summary)
  const allDelivered=summaries.every(s=>s.state==='Entregada' && !!s.milestones.delivered)
  const allReady=summaries.every(s=>(s.state==='Disponible para retirar' && !!s.milestones.pickup) ||
                                    (s.state==='Entregada' && !!s.milestones.delivered))
  const allCaracas=summaries.every(s=>!!s.milestones.caracas)
  const make=(milestone:ZoomMilestone,title:string,body:string,events:(string|undefined)[]):ZoomNotice[]=>{
    if (alreadyNotified.includes(milestone) || events.some(e=>!e || !Number.isFinite(Date.parse(e)))) return []
    const occurred=Math.max(...events.map(e=>Date.parse(e!)))
    if (occurred<start) return []
    return [{milestone,eventType:ZOOM_NOTIFICATION_TYPES[milestone],title,body,occurredAt:new Date(occurred).toISOString()}]
  }
  // No enviar avisos de retiro o llegada obsoletos si el lote ya fue retirado.
  if (allDelivered) return make('delivered','Encomienda entregada · '+shipmentCode,
    'ZOOM confirmó la entrega de todos los paquetes de tu encomienda.',
    summaries.map(s=>s.milestones.delivered?.occurredAt))
  if (allReady) {
    const offices=[...new Set(summaries.filter(s=>s.state!=='Entregada').map(s=>s.pickupOffice).filter(Boolean))]
    const suffix=offices.length?' Oficina(s): '+offices.join(', ')+'.':' Consulta las oficinas confirmadas en el detalle.'
    return make('pickup','Encomienda disponible para retirar · '+shipmentCode,
      'ZOOM confirmó que los paquetes pendientes están disponibles para retirar.'+suffix,
      summaries.map(s=>s.milestones.pickup?.occurredAt??s.milestones.delivered?.occurredAt))
  }
  if (allCaracas) return make('caracas','Tu encomienda llegó a Caracas · '+shipmentCode,
    'ZOOM confirmó el procesamiento en Caracas de todos los paquetes de tu encomienda.',
    summaries.map(s=>s.milestones.caracas?.occurredAt))
  return []
}
