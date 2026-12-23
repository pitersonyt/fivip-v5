import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import QRCode from 'qrcode'
import jsQR from 'jsqr'
import {accountReceptionToken,parseReceptionToken} from '../lib/reception-token.ts'
import {guestReceptionToken,openGuestReceptionToken} from '../lib/guest-reception-token.ts'
const require=createRequire(import.meta.url)
const {PNG}=createRequire(require.resolve('qrcode'))('pngjs')
const id='85a4b39d-bc18-44b7-9c44-a8a87952e08e'
process.env.FIVIP_GUEST_INTAKE_KEY='a'.repeat(64)
test('account identifier is non navigational and strict',()=>{
  assert.deepEqual(parseReceptionToken(accountReceptionToken(id)),{kind:'account',id})
  assert.equal(parseReceptionToken('https://example.com/'+id),null)
  assert.equal(parseReceptionToken('FIVIP-P1-nonsense'),null)
})
test('guest QR never reveals cancellation UUID and authenticates ciphertext',()=>{
  const first=guestReceptionToken(id),second=guestReceptionToken(id)
  assert.notEqual(first,second);assert.ok(!first.includes(id))
  const parsed=parseReceptionToken(first)
  assert.equal(openGuestReceptionToken(parsed.encrypted),id)
  const changed=(parsed.encrypted[0]==='A'?'B':'A')+parsed.encrypted.slice(1)
  assert.equal(openGuestReceptionToken(changed),null)
})
for(const token of [accountReceptionToken(id),guestReceptionToken(id)]) test('local QR encode and decode round trip',async()=>{
  const png=PNG.sync.read(await QRCode.toBuffer(token,{width:260,margin:4,errorCorrectionLevel:'M'}))
  assert.equal(jsQR(new Uint8ClampedArray(png.data),png.width,png.height).data,token)
})

test('control label QR identifies only the registered shipment and package',async()=>{
 const {shipmentControlToken,parseShipmentControlToken}=await import('../lib/shipment-control-token.ts')
 const token=shipmentControlToken(id,2)
 assert.deepEqual(parseShipmentControlToken(token),{id,packageNumber:2})
 assert.equal(parseShipmentControlToken(token+'-fake'),null)
 assert.equal(parseShipmentControlToken('https://example.com/'+token),null)
 assert.equal(parseReceptionToken(token),null)
 const png=PNG.sync.read(await QRCode.toBuffer(token,{width:260,margin:4,errorCorrectionLevel:'M'}))
 assert.equal(jsQR(new Uint8ClampedArray(png.data),png.width,png.height).data,token)
})
