'use client'
import { useActionState, useState } from 'react'
import { updateShipmentStatus } from '@/app/(app)/encomiendas/actions'
import { SHIPMENT_STATUSES } from '@/lib/encomiendas'
export function ShipmentStatusForm({id,estado,paid}:{id:string;estado:string;paid:boolean}){
 const [result,action,pending]=useActionState(updateShipmentStatus,{error:null})
 const [selected,setSelected]=useState(estado)
 const advancing=!['Pre-registrada','Recibida','En preparación','Devuelta'].includes(selected)&&selected!==estado
 const blocked=advancing&&!paid
 return <form action={action} className="grid min-w-44 gap-2">
  <input type="hidden" name="id" value={id}/>
  <select aria-label="Nuevo estado de encomienda" name="estado" value={selected} onChange={e=>setSelected(e.target.value)} className="rounded-lg border bg-background px-2 py-2 text-xs" disabled={pending}>
    {SHIPMENT_STATUSES.map(s=><option key={s}>{s}</option>)}
  </select>
  {blocked&&<p role="alert" className="rounded-md border border-red-500/40 bg-red-500/10 p-2 text-xs text-red-400">Despacho bloqueado. Registra el pago completo antes de confirmar. <a className="underline" href={'/empresa/encomiendas?envio='+id}>Registrar pago</a></p>}
  {advancing&&paid&&<p className="text-xs text-green-400">Pago completo verificado.</p>}
  <button type="submit" disabled={pending||blocked} className="rounded-lg border px-2 py-2 text-xs font-medium">{pending?'Guardando…':'Confirmar estado'}</button>
  {result.error&&<p role="alert" className="text-xs text-destructive">{result.error}</p>}
 </form>
}
