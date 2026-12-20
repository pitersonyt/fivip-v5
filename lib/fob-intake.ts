import 'server-only'
import {ValidationError} from '@/lib/form-utils'
import {collectDeclaration, declarationMeta} from '@/lib/preregistro-declaration'
import {groupDeclaration,encodeSmart,electronicDeclaration,type FobConfig} from '@/lib/fob-declaration'
import {loadFobConfig} from '@/lib/fob-server'
function readRows(form:FormData,prefix:string){
 if(form.get(prefix+'declaration_mode')!=='smart'||form.get(prefix+'fob_confirmed')!=='on')throw new ValidationError('Agrupa y confirma la declaración de cada paquete.')
 try{return JSON.parse(String(form.get(prefix+'smart_rows')??'')) as unknown}catch{throw new ValidationError('Revisa la declaración de mercancía.')}
}
export async function collectIntakeDeclaration(form:FormData){
 const mode=form.get('declaration_mode')
 if(mode==='electronic')return electronicDeclaration(form)
 if(mode!=='smart')return collectDeclaration(form)
 const grouped=groupDeclaration(readRows(form,''),await loadFobConfig())
 return encodeSmart(grouped.rows,grouped.meta,grouped.total)
}
export async function prepareAuthenticatedPackages(form:FormData){
 let raw:unknown
 try{raw=JSON.parse(String(form.get('packages')??''))}catch{throw new ValidationError('Revisa los datos de los paquetes.')}
 if(!Array.isArray(raw)||raw.length<1||raw.length>10)throw new ValidationError('Registra de 1 a 10 paquetes.')
 const key=process.env.FIVIP_GUEST_INTAKE_KEY
 if(!key)throw new ValidationError('Servicio de declaración no disponible.')
 const electronic=form.get('declaration_mode')==='electronic'
 if(electronic&&raw.length!==1)throw new ValidationError('Registra un solo dispositivo por paquete y guía.')
 const config:FobConfig|null=electronic?null:await loadFobConfig()
 const detail:ReturnType<typeof groupDeclaration>['meta']['detail']=[]
 let electronicResult:ReturnType<typeof electronicDeclaration>|undefined
 const packages=raw.map((r,i)=>{
  const dimensions=Object.fromEntries(['peso','ancho','largo','alto'].map(k=>{
   const v=Number(r?.[k]);if(!Number.isFinite(v)||v<=0||v>500||Math.abs(v*100-Math.round(v*100))>1e-6)throw new ValidationError('Revisa las medidas y peso de cada paquete.');return [k,v]}))
  if(electronic){
   electronicResult=electronicDeclaration(form)
   const meta=declarationMeta(electronicResult.contenido_declarado)!
   return {...dimensions,fob:electronicResult.valor_fob,contenido:meta.detail[0].descripcion}
  }
  const grouped=groupDeclaration(readRows(form,'pkg_'+i+'_'),config!)
  detail.push(...grouped.meta.detail.map(r=>({...r,paquete:i+1})))
  if(grouped.total>100000)throw new ValidationError('El FOB de un paquete supera el límite permitido.')
  const summary=grouped.meta.detail.map(r=>r.cantidad+' × '+r.descripcion).join(', ')
  return {...dimensions,fob:grouped.total,contenido:summary.length>200?summary.slice(0,196)+' ...':summary}
 })
 let declaration:ReturnType<typeof electronicDeclaration>|undefined=electronicResult
 if(!declaration){
  const grouped=groupDeclaration(detail,config!)
  const meta={...grouped.meta,detail}
  declaration=encodeSmart(grouped.rows,meta,grouped.total)
 }
 return {packages,details:{smart_declaration:declaration.contenido_declarado,declaration_key:key}}
}
