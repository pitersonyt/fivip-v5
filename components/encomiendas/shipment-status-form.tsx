'use client'
import { useActionState } from 'react'
import { updateShipmentStatus } from '@/app/(app)/encomiendas/actions'
import { SHIPMENT_STATUSES } from '@/lib/encomiendas'
export function ShipmentStatusForm({id,estado}:{id:string;estado:string}){
 const [result,action,pending]=useActionState(updateShipmentStatus,{error:null})
 return <form action={action} className="grid min-w-44 gap-2">
  <input type="hidden" name="id" value={id}/>
  <select aria-label="Nuevo estado de encomienda" name="estado" defaultValue={estado} className="rounded-lg border bg-background px-2 py-2 text-xs" disabled={pending}>
    {SHIPMENT_STATUSES.map(s=><option key={s}>{s}</option>)}
  </select>
  <button type="submit" disabled={pending} className="rounded-lg border px-2 py-2 text-xs font-medium">{pending?'Guardando…':'Confirmar estado'}</button>
  {result.error&&<p role="alert" className="text-xs text-destructive">{result.error}</p>}
 </form>
}
