export const fazzilPlans: Record<string,string> = { PREMIUM: 'Beneficio Premium', PERSONAL: 'Personal · 1 dispositivo', MULTI: 'Multi · hasta 3 dispositivos' }
export function fazzilDate(value: string) {
  return new Date(value).toLocaleString('es-PE', {timeZone:'America/Lima',dateStyle:'medium',timeStyle:'short'})
}
export function fazzilStatus(row: {status:string;expires_at:string|null;plan:string}, premium = true) {
  if(row.status==='PENDING') return 'Pendiente de activación'
  if(row.status==='REJECTED') return 'No aprobada'
  if(row.plan==='PREMIUM'&&!premium) return 'Beneficio no vigente'
  return row.expires_at&&Date.parse(row.expires_at)>Date.now()?'Activación confirmada':'Vencida'
}
