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
  if(row.status==='CANCELLED')return 'Anulada por el cliente'
  if(row.status==='REJECTED') return 'No aprobada'
  if(row.plan==='PREMIUM'&&!premium) return 'Beneficio no vigente'
  if(row.status==='ASSIGNED')return 'Asignada · inicio por confirmar'
  return row.expires_at&&Date.parse(row.expires_at)>Date.now()?'Activación confirmada':'Vencida'
}

export type FazzilPrice={country_code:string;currency:string;standard_month:number;premium_month:number;active:boolean}
export type FazzilMethod={id:string;currency:string;method:string;label:string;holder:string|null;details:string;instructions:string|null}
export type FazzilOptions={country:string|null;country_code:string;price:FazzilPrice|null;methods:FazzilMethod[];stock:Record<string,number>}
export type FazzilSelection={plan:string;months:number;price:number;label:string}
export function localFazzilPrice(offer:FazzilSelection,price:FazzilPrice|null) {
 if(!price)return null
 if(offer.plan==='PREMIUM')return 0
 if(offer.plan==='MULTI')return Number(price.premium_month)
 if(offer.plan==='UPGRADE')return Math.round(Number(price.premium_month)*50)/100
 return Math.round(Number(price.standard_month)*(offer.months===7?6:offer.months)*100)/100
}
export function fazzilMoney(amount:number,currency:string) {
 return new Intl.NumberFormat('es-PE',{maximumFractionDigits:2,minimumFractionDigits:0}).format(amount)+' '+currency
}
export const fazzilCountryNames:Record<string,string>={PE:'Perú',VE:'Venezuela',CO:'Colombia',CL:'Chile',US:'Estados Unidos',EU:'Europa',AR:'Argentina',MX:'México',EC:'Ecuador',PA:'Panamá',CR:'Costa Rica'}
