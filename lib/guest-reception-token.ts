import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto'
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
function secret() {
  const key=process.env.FIVIP_GUEST_INTAKE_KEY
  if(!key || key.length!==64) throw Error('Servicio no disponible')
  return createHmac('sha256',key).update('FIVIP guest reception QR v1').digest()
}
export function guestReceptionToken(id:string) {
  if(!uuid.test(id)) throw Error('Referencia inválida')
  const iv=randomBytes(12), cipher=createCipheriv('aes-256-gcm',secret(),iv)
  const encrypted=Buffer.concat([cipher.update(id.toLowerCase(),'utf8'),cipher.final()])
  return 'FIVIP-G1-'+Buffer.concat([iv,cipher.getAuthTag(),encrypted]).toString('base64url')
}
export function openGuestReceptionToken(encrypted:string) {
  try {
    const bytes=Buffer.from(encrypted,'base64url')
    if(bytes.length!==64 || bytes.toString('base64url')!==encrypted) return null
    const decipher=createDecipheriv('aes-256-gcm',secret(),bytes.subarray(0,12))
    decipher.setAuthTag(bytes.subarray(12,28))
    const id=Buffer.concat([decipher.update(bytes.subarray(28)),decipher.final()]).toString('utf8')
    return uuid.test(id)?id:null
  }catch{return null}
}
