const pattern=/^\/(cliente|empresa)\/encomiendas\/pagos\?id=([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i
export function safeShipmentPaymentLink(value:unknown,audience?:'manager'|'customer'):string|null{
 if(typeof value!=='string')return null
 const m=pattern.exec(value)
 if(!m)return null
 const role=m[1].toLowerCase()==='empresa'?'manager':'customer'
 if(audience&&role!==audience)return null
 return '/'+m[1].toLowerCase()+'/encomiendas/pagos?id='+m[2]
}
