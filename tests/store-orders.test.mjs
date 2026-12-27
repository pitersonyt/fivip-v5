import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
const sql=read('supabase/migrations/20261227150318_fivip_store_orders_payment_reservations.sql')
test('orders and proof contents cannot be publicly read or directly updated',()=>{
 assert.match(sql,/ALTER TABLE public\.fivip_store_orders ENABLE ROW LEVEL SECURITY/)
 assert.match(sql,/REVOKE ALL ON public\.fivip_store_orders,public\.fivip_store_order_items,public\.fivip_store_order_costs FROM PUBLIC,anon,authenticated/)
 assert.match(sql,/customer_id=\(SELECT auth\.uid\(\)\) OR EXISTS/)
 assert.match(sql,/'fivip-store-proofs','fivip-store-proofs',false/)
 assert.match(sql,/owner_id=uid::text/)
})
test('price and stock are determined atomically on the server; repeated creation is idempotent',()=>{
 assert.match(sql,/UNIQUE\(customer_id,request_key\)/)
 assert.match(sql,/pg_advisory_xact_lock/)
 assert.match(sql,/p\.price<>\(x->>'price'\)::numeric/)
 assert.match(sql,/stock-p\.reserved<qty/)
 assert.match(sql,/reserved>=0 AND reserved<=stock/)
})
test('reservation is separate from actual stock; payment requires proof and manager verification',()=>{
 assert.match(sql,/p_action='accept' AND mgr AND o\.status='REQUESTED'/)
 assert.match(sql,/SET reserved=reserved\+i\.quantity/)
 assert.match(sql,/p_action='paid' AND mgr AND o\.status='REVIEW' AND o\.proof_path IS NOT NULL AND note='VERIFICADO'/)
 assert.match(sql,/SET stock=stock-i\.quantity,reserved=reserved-i\.quantity/)
 assert.match(sql,/p_action='deliver' AND mgr AND o\.status='PAID'/)
})
test('customer and store manager links use existing application routes and notice handlers',()=>{
 assert.match(read('proxy.ts'),/'\/cliente\/tienda'/)
 for(const p of ['public/fivip-sw.js','app/api/fivip-push/route.ts','components/pwa-receiver.tsx']) assert.match(read(p),/'\/agente\/tienda\/pedidos','\/empresa\/tienda\/pedidos'/)
 assert.match(read('components/notification-bell.tsx'),/store_order_/)
 assert.match(read('components/cliente/customer-notices.tsx'),/store_order_/)
})
test('no automatic bank ledger entries or money movements',()=>{
 assert.doesNotMatch(sql,/INSERT INTO public\.(fivip_remittances|fivip_bank_transactions)/)
 assert.match(read('components/store/orders.tsx'),/Verifiqué el abono real y completo/)
})
