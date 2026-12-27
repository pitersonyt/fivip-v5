import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
const sql=read('supabase/migrations/20261227151805_fivip_store_shared_wholesale_stock.sql')
test('wholesale sources are central, linked offers never copy physical stock',()=>{
 assert.match(sql,/source_product_id uuid REFERENCES public\.fivip_store_products/)
 assert.match(sql,/source_product_id<>id AND fulfillment='ON_ORDER' AND stock=0 AND reserved=0/)
 assert.match(sql,/CREATE UNIQUE INDEX store_one_wholesale_offer/)
 assert.match(sql,/central\.agent_id IS NULL/)
 assert.match(sql,/BEFORE INSERT OR UPDATE ON public\.fivip_store_products/)
})
test('seller must accept current wholesale price and can only manage own storefront',()=>{
 assert.match(sql,/NOT fivip_store_private\.can_manage\(s\.agent_id\)/)
 assert.match(sql,/p_price<p\.wholesale_price/)
 assert.match(sql,/p\.cost=src\.wholesale_price AND p\.currency=src\.currency/)
 const c=sql.split('CREATE OR REPLACE FUNCTION public.fivip_store_public_catalog')[1].split('REVOKE ALL ON FUNCTION')[0]
 assert.match(c,/SELECT p\.sku,coalesce\(src\.name,p\.name\)/)
 assert.match(c,/CASE WHEN src\.stock>src\.reserved THEN 'ON_ORDER'/)
 assert.doesNotMatch(c,/SELECT [^\n]*p\.cost[, ]/)
})
test('shared source row locking and reservations prevent double sales and release unpaid cancellations',()=>{
 assert.match(sql,/ORDER BY p\.source_product_id LOOP/)
 assert.match(sql,/FOR UPDATE OF pr/)
 assert.match(sql,/src\.stock-src\.reserved<i\.quantity/)
 assert.match(sql,/SET reserved=reserved\+i\.quantity/)
 assert.match(sql,/NEW\.status='CANCELLED' AND OLD\.status IN/)
 assert.match(sql,/SET reserved=reserved-i\.quantity/)
})
test('wholesale receipt and dispatch require administrator, verified customer payment and no duplicate dispatch',()=>{
 assert.match(sql,/public\.fivip_is_super_admin\(\) IS DISTINCT FROM true/)
 assert.match(sql,/p_action='verify' AND f\.status='RESERVED' AND o\.status='PAID'/)
 assert.match(sql,/p_action='dispatch' AND f\.status='WHOLESALE_PAID' AND o\.status='PAID'/)
 assert.match(sql,/SET stock=stock-i\.quantity,reserved=reserved-i\.quantity/)
 assert.match(sql,/NEW\.status='DELIVERED'[\s\S]*status<>'DISPATCHED'/)
 assert.doesNotMatch(sql,/INSERT INTO public\.(fivip_bank_transactions|fivip_remittances|fivip_debts)/)
})
test('wholesale allocations and prices are restricted to manager of seller store',()=>{
 assert.match(sql,/ALTER TABLE public\.fivip_store_wholesale_fulfillments ENABLE ROW LEVEL SECURITY/)
 assert.match(sql,/CREATE POLICY wholesale_fulfillment_read[\s\S]*EXISTS\(SELECT 1 FROM public\.fivip_storefronts s WHERE s\.id=store_id\)/)
 assert.match(read('components/store/orders.tsx'),/buyer\?'':',fivip_store_order_costs/)
 assert.match(read('components/store/orders.tsx'),/Espera el despacho mayorista/)
})
