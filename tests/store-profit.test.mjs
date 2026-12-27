import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import ts from 'typescript'
const source=readFileSync('lib/store-profit.ts','utf8')
const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext}})
const {unitGrossProfit}=await import('data:text/javascript;base64,'+Buffer.from(outputText).toString('base64'))
test('separate gross wholesale and retail profitability as margin over revenue',()=>{
 assert.deepEqual(unitGrossProfit(5,'USD',8,'USD'),{profit:3,margin:37.5})
 assert.deepEqual(unitGrossProfit(5,'USD',10,'USD'),{profit:5,margin:50})
 assert.deepEqual(unitGrossProfit(8,'USD',10,'USD'),{profit:2,margin:20})
})
test('do not fake profits across currencies or for incomplete amounts',()=>{
 assert.equal(unitGrossProfit(8,'USD',45000,'COP'),null)
 assert.equal(unitGrossProfit(8,'USD',8,'USDT'),null)
 assert.equal(unitGrossProfit(8,'USD',0,'USD'),null)
 assert.equal(unitGrossProfit(8,'USD',0.001,'USD'),null)
 assert.equal(unitGrossProfit(NaN,'USD',8,'USD'),null)
 assert.deepEqual(unitGrossProfit(8,'USD',4,'USD'),{profit:-4,margin:-100})
 assert.equal(unitGrossProfit(0.1,'USD',0.3,'USD').profit,0.2)
})
test('private inventory contains wholesale, retail and cost settings without new stock',()=>{
 const inventory=readFileSync('components/store/manage.tsx','utf8')
 assert.match(inventory,/admin&&!selected.agent_id&&p.fulfillment==='OWN'/)
 assert.match(inventory,/returnInventory/)
 assert.match(inventory,/product\?\.currency\?\?\(store.agent_id\?'PEN':'USD'\)/)
})
