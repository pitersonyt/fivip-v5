import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {adminDestinationMethods,beneficiaryExamples} from '../lib/admin-beneficiary-example.ts'

test('Peru offers Yape and bank transfer, with visible guidance before choosing a method',()=>{
 assert.deepEqual(adminDestinationMethods('PE','bank','PEN'),['Yape','Transferencia bancaria','Otro'])
 const examples=beneficiaryExamples('PE','bank','PEN','')
 assert.deepEqual(examples.map(x=>x.method),['Yape','Transferencia bancaria'])
 assert.ok(examples[0].lines.some(x=>x.includes('9XX')))
 assert.ok(examples[1].lines.some(x=>x.includes('CCI')))
})
test('only the selected destination method example is shown',()=>{
 assert.equal(beneficiaryExamples('PE','bank','PEN','Yape').length,1)
 assert.ok(beneficiaryExamples('VE','bank','VES','Pago movil')[0].lines.some(x=>x.includes('Cédula')))
 assert.equal(beneficiaryExamples('US','zelle','USD','')[0].method,'Zelle')
 assert.equal(beneficiaryExamples('EU','bank','EUR','SEPA')[0].lines[1],'IBAN: [IBAN completo]')
 assert.ok(beneficiaryExamples('AR','bank','ARS','Transferencia bancaria')[0].lines.some(x=>x.includes('CBU / CVU')))
})
test('examples are purely visual and do not prefill beneficiary details',()=>{
 const source=readFileSync(new URL('../components/remittance-details.tsx',import.meta.url),'utf8')
 assert.match(source,/const \[beneficiary, setBeneficiary\] = useState\(''\)/)
 assert.match(source,/aria-describedby="beneficiary-example"/)
 assert.match(source,/El ejemplo no se registra automáticamente/)
})
