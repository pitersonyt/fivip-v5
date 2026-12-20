'use client'
import { useState } from 'react'
import { consultOfficialZoom } from '@/app/(app)/encomiendas/guias-zoom/tracking-action'
import type { ProviderTrackingResult } from '@/lib/zoom/official-tracking'

export function ZoomApiCheck({ configured, guides }: { configured:boolean; guides:{id:string;numero_guia:string}[] }) {
  const [id,setId] = useState('')
  const [loading,setLoading] = useState(false)
  const [result,setResult] = useState<ProviderTrackingResult|null>(null)
  const [error,setError] = useState('')
  async function consult() {
    if (!id || loading) return
    setLoading(true);setError('');setResult(null)
    try { const response=await consultOfficialZoom(id);setResult(response.data);setError(response.error??'') }
    catch {setError('No se pudo consultar ZOOM. Intenta más tarde.')}
    finally {setLoading(false)}
  }
  return <section className="grid gap-3 rounded-xl border bg-card p-4">
    <h2 className="font-semibold">API oficial ZOOM</h2>
    {!configured ? <p className="text-sm text-muted-foreground">Pendiente de configuración: código de cliente y URL autorizada de producción. El rastreo web sigue disponible.</p> : <>
      <p className="text-sm text-muted-foreground">Verifica una guía registrada. Esta consulta no cambia estados ni envía notificaciones.</p>
      <div className="flex flex-wrap gap-2"><select aria-label="Guía registrada" value={id} disabled={loading} onChange={e=>{setId(e.target.value);setResult(null);setError('')}} className="min-h-11 rounded-lg border bg-background px-3 text-sm"><option value="">Seleccionar guía</option>{guides.map(g=><option key={g.id} value={g.id}>{g.numero_guia}</option>)}</select><button type="button" disabled={!id||loading} onClick={consult} className="min-h-11 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">{loading?'Consultando…':'Probar API'}</button></div>
      {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
      {result&&<div role="status" className="grid gap-2 text-sm"><p>Respuesta verificada · {result.events.length} movimientos</p><ul className="grid gap-1">{result.events.map((event,i)=><li key={i} className="rounded border p-2"><strong>{event.status}</strong> · {event.date}{event.time?' '+event.time:''}</li>)}</ul></div>}
    </>}
  </section>
}
