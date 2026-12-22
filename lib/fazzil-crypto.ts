import 'server-only'
import {createCipheriv,createDecipheriv,createHmac,randomBytes} from 'node:crypto'
function key(){
 const raw=process.env.FAZZIL_INVENTORY_KEY
 const parsed=raw?Buffer.from(raw,'base64'):null
 if(!parsed||parsed.length!==32)throw new Error('Cifrado de inventario no configurado')
 return parsed
}
export function inventoryReady(){ try{key();return true}catch{return false} }
export function sealAccount(provider:string,username:string,password:string){
 const k=key(),iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',k,iv)
 const body=Buffer.concat([cipher.update(JSON.stringify({username,password}),'utf8'),cipher.final()])
 return {cipher:[iv,cipher.getAuthTag(),body].map(x=>x.toString('base64')).join('.'),digest:createHmac('sha256',k).update(provider+':'+username.trim().toLowerCase()).digest('hex')}
}
export function openAccount(value:string):{username:string;password:string}{
 const [iv,tag,body]=value.split('.').map(x=>Buffer.from(x,'base64'))
 const decipher=createDecipheriv('aes-256-gcm',key(),iv)
 decipher.setAuthTag(tag)
 const data=JSON.parse(Buffer.concat([decipher.update(body),decipher.final()]).toString('utf8'))
 if(typeof data.username!=='string'||typeof data.password!=='string')throw Error('Cuenta no disponible')
 return data
}
