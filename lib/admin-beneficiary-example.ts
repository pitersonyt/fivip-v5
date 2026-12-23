// Examples are instructional only. Never populate a transfer with sample data.
export function adminDestinationMethods(country:string,channel:string,currency:string):string[]{
 if(channel==='zelle')return ['Zelle']
 if(channel==='paypal')return ['PayPal']
 if(currency==='USDT')return ['Transferencia USDT']
 if(currency==='VES')return ['Pago movil','Transferencia bancaria']
 if(country==='PE')return ['Yape','Transferencia bancaria','Otro']
 if(country==='CO')return ['Llave Bre-B','Transferencia bancaria','Otro']
 if(country==='CR')return ['SINPE','Transferencia bancaria','Otro']
 if(country==='EU')return ['SEPA','Transferencia bancaria','Otro']
 return ['Transferencia bancaria','Otro']
}

export function beneficiaryExample(country:string,method:string):string[]{
 const titular='Titular: [nombre completo]'
 switch(method){
  case 'Yape':return [titular,'Celular afiliado a Yape: 9XX XXX XXX']
  case 'Plin':return [titular,'Celular afiliado a Plin: 9XX XXX XXX']
  case 'Pago movil':return ['Banco (código y nombre): [banco]',titular,'Cédula: V-XXXXXXXX','Celular afiliado: 04XX XXXXXXX']
  case 'Zelle':return [titular,'Correo o celular asociado a Zelle: [dato]']
  case 'PayPal':return [titular,'Correo de PayPal: [correo]']
  case 'Transferencia USDT':return ['Red: [red acordada con el beneficiario]','Dirección de billetera: [dirección completa]']
  case 'Llave Bre-B':return [titular,'Tipo de llave: [celular, documento, correo o llave alfanumérica]','Llave Bre-B: [llave del beneficiario]']
  case 'SINPE':return [titular,'Teléfono afiliado a SINPE Móvil: XXXX XXXX']
  case 'SEPA':return [titular,'IBAN: [IBAN completo]','Banco: [nombre del banco si corresponde]']
  case 'Transferencia bancaria':
   if(country==='VE')return ['Banco: [nombre del banco]',titular,'Cédula: V-XXXXXXXX','Cuenta: [20 dígitos]']
   if(country==='PE')return ['Banco: [nombre del banco]',titular,'DNI / CE: [documento]','Cuenta o CCI: [número completo]','Tipo de cuenta: [ahorros o corriente]']
   if(country==='AR')return ['Banco / billetera: [nombre]',titular,'CBU / CVU o alias: [dato]','CUIL / CUIT: [si corresponde]']
   if(country==='CL')return ['Banco: [nombre del banco]',titular,'RUT: [documento]','Tipo y número de cuenta: [dato]']
   if(country==='MX')return ['Banco: [nombre del banco]',titular,'CLABE: [18 dígitos]']
   if(country==='CO')return ['Banco: [nombre del banco]',titular,'Cédula: [documento]','Tipo y número de cuenta: [dato]']
   return ['Banco: [nombre del banco]',titular,'Documento: [número]','Tipo y número de cuenta: [dato]']
  default:return [titular,'Método de recepción: [servicio o entidad]','Cuenta / identificador: [dato de recepción]']
 }
}

export function beneficiaryExamples(country:string,channel:string,currency:string,method:string){
 const methods=adminDestinationMethods(country,channel,currency)
 return (method&&methods.includes(method)?[method]:methods.filter(m=>m!=='Otro').slice(0,2)).map(m=>({
  method:m,
  title:m==='Pago movil'?'Pago móvil':m,
  lines:beneficiaryExample(country,m)
 }))
}
