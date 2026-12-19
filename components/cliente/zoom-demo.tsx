'use client'

import { useState } from 'react'
import { Bell, ChevronDown } from 'lucide-react'
import { DownloadShipmentReceipt } from '@/components/cliente/download-shipment-receipt'
import { createClient } from '@/lib/supabase/client'

export function ZoomDemo() {
  const [expanded,setExpanded]=useState(false)
  const [status,setStatus]=useState('En tránsito')
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  async function notify(event:'zoom_demo_pickup'|'zoom_demo_delivered'){
    setBusy(true)
    setMessage('')
    try {
      const {data,error}=await createClient().rpc('fivip_zoom_demo_notice',{p_event:event})
      if(error) throw error
      setStatus(event==='zoom_demo_pickup'?'Disponible para retirar':'Entregada')
      setExpanded(true)
      window.dispatchEvent(new Event('fivip:notifications-refresh'))
      setMessage(data?'Aviso de prueba solicitado. Revisa la campana y este dispositivo.':'El aviso ya está en tu campana. Activa las notificaciones del dispositivo o espera 10 segundos para repetir la prueba.')
    } catch {setMessage('No se pudo generar el aviso. Inténtalo de nuevo.')}
    finally {setBusy(false)}
  }
  return <section className="grid gap-3 rounded-2xl border border-[#D4AF37]/60 bg-[#202020] p-4">
    <p className="text-xs font-bold uppercase tracking-wide text-[#D4AF37]">Demostración privada · Sin envío real</p>
    <h2 className="font-bold">SUC-DEMO-00001 · Paquete 1</h2>
    <p className="text-sm text-zinc-300">Cumaná, Sucre · {status}</p>
    <button type="button" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)} className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-4 text-sm font-bold text-black">Consultar en ZOOM <ChevronDown size={18}/></button>
    {expanded&&<div className="grid gap-3 rounded-xl border border-zinc-700 bg-[#151515] p-3">
      <p className="text-xs text-zinc-400">Seguimiento simulado · Datos de ejemplo</p>
      <ol className="space-y-3 border-l border-[#D4AF37]/50 pl-4 text-sm">
        <li className="font-semibold text-[#D4AF37]">{status}</li>
        <li>Recibido por ZOOM</li>
        <li>Guía creada</li>
      </ol>
    </div>}
    <DownloadShipmentReceipt demo />
    <div className="grid gap-2 border-t border-zinc-700 pt-3">
      <p className="flex items-center gap-2 text-sm font-semibold"><Bell size={16}/> Probar notificaciones</p>
      <button type="button" disabled={busy} onClick={()=>void notify('zoom_demo_pickup')} className="min-h-11 rounded-lg border border-zinc-600 px-3 text-sm disabled:opacity-50">Simular disponible para retirar</button>
      <button type="button" disabled={busy} onClick={()=>void notify('zoom_demo_delivered')} className="min-h-11 rounded-lg border border-zinc-600 px-3 text-sm disabled:opacity-50">Simular entrega confirmada</button>
      {message&&<p role="status" className="text-xs leading-relaxed text-zinc-300">{message}</p>}
    </div>
  </section>
}
