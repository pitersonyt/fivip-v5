import test from 'node:test'
import assert from 'node:assert/strict'
import ts from 'typescript'
import {readFileSync} from 'node:fs'
const transpile=s=>ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.ESNext}}).outputText
const uri=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64')
const store=uri(transpile(readFileSync('lib/store.ts','utf8')))
const {parseVariantBatch}=await import(uri(transpile(readFileSync('lib/store-variants.ts','utf8')).replace("from './store'",'from '+JSON.stringify(store))))
function form(overrides={}){
 const f=new FormData()
 for(const [k,v] of Object.entries({model:'BL-001',name:'Blusa',category:'Blusas',currency:'USD',cost:'5',price:'10',color_count:'2',size_count:'2',color_0:'Beige',color_1:'Negro',size_0:'S',size_1:'XL',stock_0_0:'3',stock_0_1:'0',stock_1_0:'4',stock_1_1:'',price_1:'12',cost_1:'6',wholesale_enabled:'on',wholesale_currency:'USD',wholesale_price:'8',suggested_price:'10',wholesale_1:'9',suggested_1:'12',...overrides}))f.set(k,v)
 return f
}
test('creates distinct SKU and stock for existing variants, skips blank but keeps zero',()=>{
 const b=parseVariantBatch(form(),true)
 assert.equal(b.rows.length,3)
 const xl=b.rows.find(r=>r.sku==='BL-001-BEIGE-XL')
 assert.equal(xl.stock,0);assert.equal(xl.price,12);assert.equal(xl.cost,6);assert.equal(xl.wholesale_price,9)
 assert.equal(b.rows.find(r=>r.sku==='BL-001-NEGRO-S').stock,4)
 assert.equal(b.rows.reduce((s,r)=>s+r.stock,0),7)
 assert.equal(b.wholesaleCurrency,'USD')
})
test('reject duplicate color/size tokens, unauthorized wholesale, malformed and loss-making wholesale',()=>{
 for(const o of [{color_1:'Béige'},{size_1:'s'},{stock_0_0:'-1'},{stock_0_0:'1.2'},{price_1:'0'},{wholesale_1:'4'},{suggested_1:'7'},{color_count:'7'},{model:'BL 1'}])assert.equal(parseVariantBatch(form(o),true),null)
 assert.equal(parseVariantBatch(form(),false),null)
 const agent=parseVariantBatch(form({wholesale_enabled:'off'}),false);assert.equal(agent.wholesaleCurrency,null)
 assert.equal(agent.rows[0].wholesale_price,null)
})
test('allows a different settlement currency without nominal conversion',()=>{
 assert.equal(parseVariantBatch(form({wholesale_currency:'COP',wholesale_price:'20000',suggested_price:'30000',wholesale_1:'25000',suggested_1:'35000'}),true).wholesaleCurrency,'COP')
})
test('RPC retains RLS, only calls existing wholesale guard and does not upsert',()=>{
 const sql=readFileSync('supabase/migrations/20261227160057_fivip_store_atomic_variant_registration.sql','utf8')
 assert.match(sql,/SECURITY INVOKER/)
 assert.match(sql,/can_manage\(owner_id\)/)
 assert.match(sql,/fivip_store_wholesale_config_v2/)
 assert.doesNotMatch(sql,/ON CONFLICT|SECURITY DEFINER/)
 assert.match(sql,/FROM PUBLIC,anon/)
})
