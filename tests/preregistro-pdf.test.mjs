import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {PDFDocument} from 'pdf-lib'
import {createPreregistroPDF,receiptFilename} from '../lib/preregistro-pdf.ts'
import {accountReceptionToken} from '../lib/reception-token.ts'
import {guestReceptionToken} from '../lib/guest-reception-token.ts'

process.env.FIVIP_GUEST_INTAKE_KEY='a'.repeat(64)
const id='85a4b39d-bc18-44b7-9c44-a8a87952e08e'
const logo=await readFile(new URL('../public/fivip-icon-512.png',import.meta.url))
for(const [name,token,validityDays] of [['cuenta',accountReceptionToken(id),14],['público',guestReceptionToken(id),7]]){
 test('genera PDF A4 de pre-registro '+name,async()=>{
  const bytes=await createPreregistroPDF(token,{reference:'PRUEBA-123',sender:'MARÍA JOSÉ',destination:'Cumaná, Venezuela',delivery:'ZOOM',packages:2,expiresAt:'2026-12-27T15:00:00Z',validityDays},logo)
  const pdf=await PDFDocument.load(bytes)
  assert.equal(pdf.getPageCount(),1)
  assert.equal(pdf.getPage(0).getWidth(),595.28)
  assert.equal(pdf.getPage(0).getHeight(),841.89)
  assert.ok(bytes.length>1000)
 })
}
test('no acepta el código privado de cancelación como QR',async()=>{
 await assert.rejects(()=>createPreregistroPDF(id,{validityDays:7}),/QR de recepción inválido/)
})
test('nombre del archivo utiliza referencia, nunca token completo',()=>{
 assert.equal(receiptFilename('FIVIP/123'),'FIVIP-PRE-FIVIP-123.pdf')
 assert.equal(receiptFilename(null),'FIVIP-PRE-registro.pdf')
})
