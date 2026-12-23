'use client'
import { useActionState, useState } from 'react'
import { updateShipmentStatus } from '@/app/(app)/encomiendas/actions'
import { SHIPMENT_STATUSES } from '@/lib/encomiendas'
export function ShipmentStatusForm({id,estado}:{id:string;estado:string}){
 const [result,action,pending]=useActionState(updateShipmentStatus,{error:null})
 const [selected,setSelected]=useState(estado)
 const advancing=!['Pre-registrada','Recibida','En preparación','Devuelta'].includes(selected)&&selected!==estado
 return <form action={action} className="grid min-w-44 gap-2">
  <input type="hidden" name="id" value={id}/>
  <select aria-label="Nuevo estado de encomienda" name="estado" value={selected} onChange={e=>setSelected(e.target.value)} className="rounded-lg border bg-background px-2 py-2 text-xs" disabled={pending}>
    {SHIPMENT_STATUSES.map(s=><option key={s}>{s}</option>)}
  </select>
  {advancing&&<p role="status" className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-xs text-amber-500">Verifica el cobro antes de confirmar el estado. Puedes despachar con saldo pendiente.</p>}
  <button type="submit" disabled={pending} className="rounded-lg border px-2 py-2 text-xs font-medium">{pending?'Guardando…':'Confirmar estado'}</button>
  {result.error&&<p role="alert" className="text-xs text-destructive">{result.error}</p>}
 </form>
}
