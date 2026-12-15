import { createECDH, createPrivateKey, sign, timingSafeEqual } from 'node:crypto'
export const runtime = 'nodejs'

function equal(a:string,b:string){const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y)}
function b64(s:unknown){return Buffer.from(JSON.stringify(s)).toString('base64url')}
export async function POST(req:Request){
 const secret=process.env.FIVIP_PUSH_WEBHOOK_SECRET
 if(!secret||secret.length<32)return Response.json({error:'not configured'},{status:503})
 if(!equal(req.headers.get('authorization')??'','Bearer '+secret))return Response.json({error:'unauthorized'},{status:401})
 try{
  const {endpoint}=await req.json()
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
  const response=await fetch(u,{method:'POST',headers:{Authorization:'vapid t='+jwt+', k='+publicKey,TTL:'3600',Urgency:'high'},body:'',redirect:'error',signal:AbortSignal.timeout(8000)})
  return Response.json({accepted:response.ok,push_status:response.status},{status:response.ok?200:502})
 }catch{return Response.json({error:'push delivery failed'},{status:502})}
}
