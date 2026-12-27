import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
const sql=read('supabase/migrations/20261227144936_fivip_store_independent_catalogs.sql')
test('private storefront and inventory use RLS, scoped to active assigned agent',()=>{
 assert.match(sql,/ALTER TABLE public\.fivip_storefronts ENABLE ROW LEVEL SECURITY/)
 assert.match(sql,/ALTER TABLE public\.fivip_store_products ENABLE ROW LEVEL SECURITY/)
 assert.match(sql,/a\.id=p_agent AND a\.user_id=auth\.uid\(\) AND a\.status='active'/)
 assert.match(sql,/CREATE POLICY product_edit[\s\S]*WITH CHECK/)
 assert.match(sql,/CREATE UNIQUE INDEX fivip_store_product_sku ON public\.fivip_store_products\(store_id,/)
})
test('agent cannot publish, reassign own store, or move inventory',()=>{
 assert.match(sql,/GRANT UPDATE\(name,description,whatsapp,logo_path\) ON public\.fivip_storefronts/)
 assert.match(sql,/GRANT UPDATE\(sku,name,category,variant,description,currency,cost,price,stock,fulfillment,active,image_path\) ON public\.fivip_store_products/)
 assert.match(sql,/public\.fivip_is_super_admin\(\) IS DISTINCT FROM true/)
 assert.match(sql,/published boolean NOT NULL DEFAULT false/)
})
test('public catalog allowlists only published, active products and omits cost and exact stock',()=>{
 let catalog=sql.split('CREATE FUNCTION public.fivip_store_public_catalog')[1].split('REVOKE ALL ON FUNCTION public.fivip_store_public_catalog')[0]
 assert.match(catalog,/WHERE s\.published/)
 assert.match(catalog,/WHERE store_id=s\.id AND active/)
 assert.match(catalog,/CASE WHEN fulfillment='ON_ORDER'/)
 assert.doesNotMatch(catalog,/\bcost\b/)
 assert.doesNotMatch(catalog,/SELECT \*/)
 assert.match(sql,/REVOKE ALL ON public\.fivip_storefronts,public\.fivip_store_products FROM PUBLIC,anon,authenticated/)
})
test('public routes narrow and admin / agent permission guards remain',()=>{
 const proxy=read('proxy.ts')
 assert.match(proxy,/pathname === '\/tienda'/)
 assert.match(read('components/store/manage.tsx'),/fivip_is_super_admin/)
 assert.match(read('app/actions/store.ts'),/fivip_my_agent_access/)
 assert.match(read('app/actions/store.ts'),/\.eq\('id',product\)\.eq\('store_id',id\)/)
})
test('catalog image paths are scoped with bounded size and do not accept arbitrary URLs',()=>{
 assert.match(sql,/bucket_id='fivip-store-images'/)
 assert.match(sql,/s\.id::text=\(storage\.foldername\(name\)\)\[1\]/)
 assert.match(read('app/actions/store.ts'),/file\.size>921600/)
 assert.match(read('lib/store.ts'),/storeImagePath\.test\(path\)/)
})
test('no orders or financial operations created in first phase',()=>{
 assert.doesNotMatch(sql,/INSERT INTO public\.(fivip_remittances|fivip_bank_transactions|fivip_store_orders)/)
 assert.match(read('app/tienda/[slug]/page.tsx'),/no realiza cobros ni reserva stock/)
})
