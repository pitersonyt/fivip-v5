export const fazzilPlans: Record<string,string> = { PREMIUM:'FAZZIL Standard · beneficio FIVIP Premium', PERSONAL:'FAZZIL Standard', MULTI:'FAZZIL Premium', UPGRADE:'FAZZIL Premium · mejora de membresía' }
export const fazzilOffers=[
 {plan:'PERSONAL',months:1,price:4,label:'Standard · 1 mes · US$4'},
 {plan:'PERSONAL',months:3,price:12,label:'Standard · 3 meses · US$12'},
 {plan:'PERSONAL',months:7,price:24,label:'Standard · 6 + 1 gratis · US$24'},
 {plan:'MULTI',months:1,price:8,label:'Premium · 1 mes · US$8'},
 {plan:'PREMIUM',months:1,price:0,label:'Standard · incluido con FIVIP Premium'},
 {plan:'UPGRADE',months:1,price:4,label:'Premium · mejora FIVIP Premium · US$4'}
] as const
export const stockTypes=[{provider:'OLEADA',months:1,label:'Oleada · 1 mes'},{provider:'OLEADA',months:3,label:'Oleada · 3 meses'},{provider:'OLEADA',months:7,label:'Oleada · 6 + 1 meses'},{provider:'STELLA',months:1,label:'Stella · 1 mes'}] as const
export function fazzilDate(value: string) {
  return new Date(value).toLocaleString('es-PE', {timeZone:'America/Lima',dateStyle:'medium',timeStyle:'short'})
}
export function fazzilStatus(row: {status:string;expires_at:string|null;plan:string}, premium = true) {
  if(row.status==='PENDING') return 'Pendiente de revisión'
  if(row.status==='REJECTED') return 'No aprobada'
  if(row.plan==='PREMIUM'&&!premium) return 'Beneficio no vigente'
  if(row.status==='ASSIGNED')return 'Asignada · inicio por confirmar'
  return row.expires_at&&Date.parse(row.expires_at)>Date.now()?'Activación confirmada':'Vencida'
}
