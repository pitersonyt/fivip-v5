import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
const sql=read('supabase/migrations/20261227143002_fivip_operations_safety_profit_referrals.sql')
test('expiry affects only new quotes and leaves late proof possible',()=>{
 assert.match(sql,/ADD COLUMN IF NOT EXISTS quote_expires_at timestamptz;/)
 assert.match(sql,/SET DEFAULT \(now\(\)\+interval '30 minutes'\)/)
 assert.doesNotMatch(sql,/UPDATE public\.fivip_customer_remittance_requests/)
 const payment=read('components/cliente/customer-payment.tsx')
 assert.match(payment,/No realices un nuevo depósito/)
 assert.match(payment,/fivip_submit_customer_payment/)
})
test('audit is read only for authorized managers; no raw proof or banking details',()=>{
 assert.match(sql,/ENABLE ROW LEVEL SECURITY/)
 assert.match(sql,/GRANT SELECT ON public\.fivip_operation_audit TO authenticated/)
 assert.match(sql,/fivip_can_manage_company\(company_id\)/)
 assert.doesNotMatch(sql,/GRANT (?:INSERT|UPDATE|DELETE|ALL) ON public\.fivip_operation_audit/)
})
test('receipt warning and expiry are advisory, preserve existing payment component',()=>{
 assert.match(sql,/s2\.metadata->>'eTag'=s\.metadata->>'eTag'/)
 const page=read('app/empresa/remesas/(operacion)/solicitudes/page.tsx')
 assert.match(page,/Posible captura duplicada/)
 assert.match(page,/<CustomerRequestProcess/)
})
test('referrals reject own code and do not grant money',()=>{
 assert.match(sql,/inviter=u/)
 assert.match(sql,/created_at>=now\(\)-interval '24 hours'/)
 assert.match(sql,/ON CONFLICT DO NOTHING/)
 assert.doesNotMatch(sql,/INSERT INTO public\.(?:points|fivip_remittances|fivip_bank_transactions)/)
})
test('new client screens explicitly allowlisted and guard customer session',()=>{
 for(const route of ['historial','referidos']){
 assert.match(read('proxy.ts'),new RegExp('/cliente/'+route))
 assert.match(read('app/cliente/'+route+'/page.tsx'),/await isCustomer\(db\)/)
 }
})
