const uuid='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
export function shipmentControlToken(id:string,packageNumber:number){
 if(!new RegExp('^'+uuid+'$','i').test(id)||!Number.isInteger(packageNumber)||packageNumber<1||packageNumber>9999)throw Error('Referencia de paquete inválida.')
 return 'FIVIP-S1-'+id.toLowerCase()+'-'+packageNumber
}
export function parseShipmentControlToken(value:string){
 const m=new RegExp('^FIVIP-S1-('+uuid+')-([1-9][0-9]{0,3})$','i').exec(value.trim())
 return m?{id:m[1].toLowerCase(),packageNumber:Number(m[2])}:null
}
