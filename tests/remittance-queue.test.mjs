import test from 'node:test'
import assert from 'node:assert/strict'
import { queuePage,queueRange,queueCount,previousLimaDay,OPEN_CUSTOMER_REQUESTS,PENDING_REMITTANCES } from '../lib/remittance-queue.ts'
test('invalid pagination safely returns first page and valid pages do not overlap',()=>{
 for(const value of [undefined,null,'0','-1','2.5','1e3','abc',[], '9999999']) assert.equal(queuePage(value),1)
 assert.equal(queuePage('3'),3);assert.deepEqual(queueRange(1),{from:0,to:29});assert.deepEqual(queueRange(2),{from:30,to:59})
})
test('a failed count is never displayed as zero',()=>{
 assert.equal(queueCount({count:0,error:null}),0);assert.equal(queueCount({count:101,error:null}),101)
 assert.equal(queueCount({count:0,error:{message:'failed'}}),null);assert.equal(queueCount({count:null,error:null}),null)
})
test('open statuses exclude unsubmitted requests and completed remittances',()=>{
 assert.deepEqual(OPEN_CUSTOMER_REQUESTS,['PENDING_REVIEW','IN_REVIEW','PROCESSING']);assert.deepEqual(PENDING_REMITTANCES,['pending_payment','payment_verified','processing'])
})
test('previous Lima day across UTC midnight and month boundaries',()=>{
 assert.equal(previousLimaDay(new Date('2026-12-21T02:00:00Z')),'2026-12-19');assert.equal(previousLimaDay(new Date('2027-01-01T05:00:00Z')),'2026-12-31')
})
