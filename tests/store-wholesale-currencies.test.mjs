import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const sql=readFileSync('supabase/migrations/20261227154855_fivip_store_distinct_wholesale_retail_currencies.sql','utf8')
const ui=readFileSync('components/store/wholesale-prices.tsx','utf8')
test('wholesale default USD and currency changes require fresh amounts',()=>{
 assert.match(ui,/initialCurrency\?\?'USD'/)
 assert.match(ui,/setCurrency\(c\);setPrice\(''\)/)
 assert.match(ui,/expected_currency/)
})
test('provider settlement is independent from retail and accepted price is checked',()=>{
 assert.match(sql,/p_expected_cost IS DISTINCT FROM p.wholesale_price/)
 assert.match(sql,/p_expected_currency IS DISTINCT FROM p.wholesale_currency/)
 assert.match(sql,/VALUES\(NEW.id,NEW.store_id,settlement_currency,amount\)/)
 assert.match(sql,/Usa una moneda mayorista por pedido/)
})
test('costs preserve currencies without combining nominal amounts',()=>{
 assert.match(sql,/mixed_currency=EXISTS/)
 assert.match(sql,/cost_breakdown=\(SELECT jsonb_object_agg/)
})
