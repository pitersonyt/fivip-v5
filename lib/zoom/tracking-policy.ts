/** Política de consultas ZOOM. No realiza llamadas ni envía notificaciones por sí sola.
 * El adaptador oficial y el cron deben habilitarse solo tras validar el acceso real.
 */
export const ZOOM_TRACKING_POLICY = {
  timeZone: 'America/Lima',
  rounds: ['08:00', '14:00', '20:00'],
  fullSweepAt: '20:00',
  sampleSize: 2,
} as const

export type ZoomRound = typeof ZOOM_TRACKING_POLICY.rounds[number]
export type ZoomGuide = {
  guide: string
  /** Identificador persistido de manifiesto/lote. Nunca inferir por destinatario. */
  batchId: string | null
  /** Solo estados reales, normalizados desde ZOOM. */
  lastStatus: string | null
  /** UTC ISO del último rastreo exitoso. */
  lastCheckedAt: string | null
  terminal: boolean
}
export type ZoomObservation = {
  guide: string
  status: string
  /** Una observación válida del proveedor; errores no se convierten en estados. */
  observedAt: string
}
export type ZoomRoundResult = {
  attempts: number
  observations: ZoomObservation[]
  errors: string[]
  expandedBatches: string[]
}

/** Se consulta por lotes. Las guías no agrupadas se tratan por separado.
 * Rotación: primero las guías nunca consultadas, luego las más antiguas.
 * El barrido de las 20:00 impide perder cambios individuales.
 * No propaga estados de una guía a otras ni deduce una entrega.
 */
export async function runZoomTrackingRound(
  guides: readonly ZoomGuide[],
  round: ZoomRound,
  fetchGuide: (guide: string) => Promise<ZoomObservation>,
): Promise<ZoomRoundResult> {
  if (!ZOOM_TRACKING_POLICY.rounds.includes(round)) throw new Error('Ronda no autorizada')
  const result: ZoomRoundResult = { attempts: 0, observations: [], errors: [], expandedBatches: [] }
  const groups = new Map<string, ZoomGuide[]>()
  const seen = new Set<string>()
  for (const item of guides) {
    if (item.terminal || !item.guide.trim() || seen.has(item.guide)) continue
    seen.add(item.guide)
    const key = item.batchId ? 'batch:' + item.batchId : 'guide:' + item.guide
    const group = groups.get(key) ?? []
    group.push(item)
    groups.set(key, group)
  }

  async function observe(item: ZoomGuide): Promise<boolean> {
    result.attempts++
    try {
      const observation = await fetchGuide(item.guide)
      if (observation.guide !== item.guide || !observation.status.trim() || !Number.isFinite(Date.parse(observation.observedAt))) {
        throw new Error('Respuesta de seguimiento inválida')
      }
      result.observations.push(observation)
      return item.lastStatus !== null && observation.status !== item.lastStatus
    } catch {
      result.errors.push(item.guide)
      return false
    }
  }
  for (const [key, group] of groups) {
    const ordered = [...group].sort((a,b) =>
      (Date.parse(a.lastCheckedAt ?? '') || 0) - (Date.parse(b.lastCheckedAt ?? '') || 0)
      || a.guide.localeCompare(b.guide))
    if (round === ZOOM_TRACKING_POLICY.fullSweepAt) {
      for (const item of ordered) await observe(item)
      continue
    }
    const sample = ordered.slice(0, ZOOM_TRACKING_POLICY.sampleSize)
    let changed = false
    for (const item of sample) {
      if (await observe(item)) changed = true
    }
    if (changed && ordered.length > sample.length) {
      result.expandedBatches.push(key)
      for (const item of ordered.slice(sample.length)) await observe(item)
    }
  }
  return result
}
