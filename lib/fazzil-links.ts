const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const linkPattern=/^\/(entretenimiento|cliente)\/fazzil\?solicitud=([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i
export function validFazzilRequestId(value:unknown):value is string{return typeof value==='string'&&uuidPattern.test(value)}
export function fazzilRequestLink(audience:'manager'|'customer',id:unknown){
 const path=audience==='manager'?'/entretenimiento/fazzil':'/cliente/fazzil'
 return validFazzilRequestId(id)?path+'?solicitud='+id:path
}
export function safeFazzilLink(value:unknown,audience?:'manager'|'customer'):string|null{
 if(typeof value!=='string')return null
 const m=linkPattern.exec(value)
 if(!m||!validFazzilRequestId(m[2]))return null
 const role=m[1].toLowerCase()==='entretenimiento'?'manager':'customer'
 if(audience&&audience!==role)return null
 return fazzilRequestLink(role,m[2])
}
