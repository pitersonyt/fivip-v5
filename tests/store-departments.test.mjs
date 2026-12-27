import test from 'node:test'
import assert from 'node:assert/strict'
import ts from 'typescript'
import {readFileSync} from 'node:fs'
const load=async name=>import('data:text/javascript;base64,'+Buffer.from(ts.transpileModule(readFileSync(name,'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext}}).outputText).toString('base64'))
const {groupStoreProducts,departmentValid}=await load('lib/store.ts')
const {mhUnitCost,parseMhTariff}=await load('lib/store-mh.ts')
const tariff={base_6:20,base_12:19,base_24:18.5,base_36:18,base_50:17.5,base_100:17,xl_extra:2,gramaje_extra:2,manga_extra:5}
test('MH costs stack and unknown characteristics are not assumed',()=>{
 assert.equal(mhUnitCost(tariff,'base_6','XL',true,true),29)
 assert.equal(mhUnitCost(tariff,'base_6','M',false,false),20)
 assert.equal(mhUnitCost(tariff,'base_100','XL',true,false),21)
 assert.equal(mhUnitCost(tariff,'base_6','XL',null,true),null)
 const form=new FormData();for(const [k,v] of Object.entries(tariff))form.set(k,String(v))
 assert.deepEqual(parseMhTariff(form),tariff);form.set('xl_extra','-1');assert.equal(parseMhTariff(form),null)
})
test('group only confirmed model identifiers; preserve all SKUs, currencies and sections',()=>{
 const x={sku:'A',model_group:'g',variant_color:'Rojo',variant_size:'M',category:'Polos',department:'HOMBRE',currency:'USD'}
 const rows=[x,{...x,sku:'B',variant_color:'Azul'},{...x,sku:'C',department:'MUJER'},{...x,sku:'D',currency:'PEN'},{...x,sku:'E'},{...x,sku:'F',model_group:null}]
 const groups=groupStoreProducts(rows)
 assert.equal(groups.length,5);assert.equal(groups[0][1].length,2)
 assert.equal(groups.flatMap(x=>x[1]).length,rows.length)
 assert.equal(departmentValid('NINO'),true);assert.equal(departmentValid('toString'),false)
})
test('published catalog retains sale availability controls and does not expose MH costs',()=>{
 const sql=readFileSync('supabase/migrations/20261227202404_fivip_store_departments_grouped_models_mh_tariffs.sql','utf8')
 assert.match(sql,/coalesce\(src.department,p.department\) department/)
 assert.match(sql,/src.stock>src.reserved/)
 assert.match(sql,/REVOKE ALL ON public.fivip_store_mh_tariffs FROM PUBLIC,anon,authenticated/)
 assert.match(sql,/ENABLE ROW LEVEL SECURITY/)
})
