import assert from 'node:assert/strict'
import test from 'node:test'
import {classifyMembership,renewalCutoff,remainingMembershipDays} from '../lib/membership-status.ts'
const now=new Date('2026-12-21T13:00:00Z')
const plan=(expires_at,status='ACTIVE',plan_code='PREMIUM')=>({expires_at,status,plan_code})
test('expired at exact moment; seven-day boundary is inclusive',()=>{
 assert.equal(classifyMembership(plan(now.toISOString()),now),'expired')
 assert.equal(classifyMembership(plan('2026-12-28T13:00:00Z'),now),'expiring')
 assert.equal(classifyMembership(plan('2026-12-28T13:00:00.001Z'),now),'active')
 assert.equal(renewalCutoff(now),'2026-12-28T13:00:00.000Z')
})
test('inactive and standard never shown as active',()=>{
 assert.equal(classifyMembership(plan('2027-01-01T00:00:00Z','CANCELLED'),now),'inactive')
 assert.equal(classifyMembership(plan(null),now),'inactive')
 assert.equal(classifyMembership(plan(null,'ACTIVE','STANDARD'),now),'standard')
 assert.equal(classifyMembership(null,now),'unknown'); assert.equal(classifyMembership(plan('invalid'),now),'unknown')
})
test('days remaining are rounded up without negative or invented dates',()=>{
 assert.equal(remainingMembershipDays('2026-12-21T13:00:01Z',now),1)
 assert.equal(remainingMembershipDays('2026-12-21T12:59:59Z',now),0)
 assert.equal(remainingMembershipDays(null,now),null)
})
