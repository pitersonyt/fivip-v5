export type ShippingRecipient={
 id:string
 name:string
 document_number:string
 phone:string
 region:string
 city:string
 agency_id:string|null
 delivery_mode:'AGENCY'|'DOOR'
 delivery_address:string|null
}
export function defaultSenderAddress(country:string|null|undefined){
 const name=country?.trim().toLocaleUpperCase('es')??''
 const normalized=name.normalize('NFD').replace(/[\u0300-\u036f]/g,'')
 return normalized==='PERU'||normalized==='PE'?'LIMA-PERU':name
}
