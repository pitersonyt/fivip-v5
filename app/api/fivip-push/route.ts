import { createECDH, createPrivateKey, sign, timingSafeEqual, randomBytes, hkdfSync, createCipheriv } from 'node:crypto'
import {safeFazzilLink} from '@/lib/fazzil-links'
import {safeShipmentPaymentLink} from '@/lib/shipment-payment-links'
export const runtime = 'nodejs'

function equal(a:string,b:string){const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y)}
function b64(s:unknown){return Buffer.from(JSON.stringify(s)).toString('base64url')}
function encryptPush(payload:object, p256dh:string, auth:string){
 const ua=Buffer.from(p256dh,'base64url'),authSecret=Buffer.from(auth,'base64url')
 if(ua.length!==65||ua[0]!==4||authSecret.length!==16)throw Error('invalid push keys')
 const ecdh=createECDH('prime256v1'),as=ecdh.generateKeys(),shared=ecdh.computeSecret(ua)
 const ikm=Buffer.from(hkdfSync('sha256',shared,authSecret,Buffer.concat([Buffer.from('WebPush: info\0'),ua,as]),32))
 const salt=randomBytes(16)
 const cek=Buffer.from(hkdfSync('sha256',ikm,salt,Buffer.from('Content-Encoding: aes128gcm\0'),16))
 const nonce=Buffer.from(hkdfSync('sha256',ikm,salt,Buffer.from('Content-Encoding: nonce\0'),12))
 const plaintext=Buffer.concat([Buffer.from(JSON.stringify(payload),'utf8'),Buffer.from([2])])
 if(plaintext.length>3800)throw Error('push payload too large')
 const cipher=createCipheriv('aes-128-gcm',cek,nonce)
 const header=Buffer.alloc(21);salt.copy(header);header.writeUInt32BE(4096,16);header[20]=as.length
 return Buffer.concat([header,as,cipher.update(plaintext),cipher.final(),cipher.getAuthTag()])
}
export async function POST(req:Request){
 const secret=process.env.FIVIP_PUSH_WEBHOOK_SECRET
 if(!secret||secret.length<32)return Response.json({error:'not configured'},{status:503})
 if(!equal(req.headers.get('authorization')??'','Bearer '+secret))return Response.json({error:'unauthorized'},{status:401})
 try{
  const {endpoint,p256dh,auth,notice}=await req.json()
  if(typeof endpoint!=='string'||endpoint.length>2048)return Response.json({error:'invalid endpoint'},{status:400})
  const u=new URL(endpoint)
  if(u.protocol!=='https:'||u.username||u.password||u.port||! /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)?push\.apple\.com|([a-z0-9-]+\.)?notify\.windows\.com)$/.test(u.hostname))return Response.json({error:'invalid endpoint'},{status:400})
  const publicKey=process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY??'',privateKey=process.env.VAPID_PRIVATE_KEY??'',sub=process.env.VAPID_SUBJECT??''
  const d=Buffer.from(privateKey,'base64url'),p=Buffer.from(publicKey,'base64url')
  if(d.length!==32||p.length!==65||p[0]!==4||!/^mailto:.+@.+$/.test(sub))return Response.json({error:'invalid VAPID configuration'},{status:503})
  const ecdh=createECDH('prime256v1');ecdh.setPrivateKey(d)
  if(!ecdh.getPublicKey().equals(p))return Response.json({error:'VAPID keys do not match'},{status:503})
  const key=createPrivateKey({format:'jwk',key:{kty:'EC',crv:'P-256',x:p.subarray(1,33).toString('base64url'),y:p.subarray(33,65).toString('base64url'),d:d.toString('base64url')}})
  const unsigned=b64({typ:'JWT',alg:'ES256'})+'.'+b64({aud:u.origin,exp:Math.floor(Date.now()/1000)+3600,sub})
  const jwt=unsigned+'.'+sign('sha256',Buffer.from(unsigned),{key,dsaEncoding:'ieee-p1363'}).toString('base64url')
  const headers:Record<string,string>={Authorization:'vapid t='+jwt+', k='+publicKey,TTL:'3600',Urgency:'high'}
  let body:Uint8Array<ArrayBuffer>|string=''
  if(notice!==undefined){
   if(typeof notice?.title!=='string'||typeof notice?.body!=='string'||typeof p256dh!=='string'||typeof auth!=='string')return Response.json({error:'invalid notice'},{status:400})
   const allowed=['/cliente/tienda','/agente/tienda/pedidos','/empresa/tienda/pedidos','/cliente/tasas','/agente/tasas','/agente/comisiones','/empresa/comisiones','/empresa/control/operaciones','/cliente/solicitudes','/cliente/encomiendas','/encomiendas/pre-registros','/empresa/remesas/solicitudes','/entretenimiento/fazzil','/cliente/fazzil','/empresa/deudas','/empresa/billeteras','/agente/billetera','/agente/remesas','/remittances/historial','/clientes','/empresa']
   const payload={title:notice.title.slice(0,120),body:notice.body.slice(0,300),id:String(notice.id??'').slice(0,80),url:safeShipmentPaymentLink(notice.url)??safeFazzilLink(notice.url)??((allowed.includes(notice.url)||(typeof notice.url==='string'&&/^\/empresa\/tasas\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(notice.url)))?notice.url:'/')}
   body=Uint8Array.from(encryptPush(payload,p256dh,auth))
   headers['Content-Encoding']='aes128gcm';headers['Content-Type']='application/octet-stream'
  }
  const response=await fetch(u,{method:'POST',headers,body,redirect:'error',signal:AbortSignal.timeout(8000)})
  return Response.json({accepted:response.ok,push_status:response.status,detailed:notice!==undefined},{status:response.ok?200:502})
 }catch{return Response.json({error:'push delivery failed'},{status:502})}
}
