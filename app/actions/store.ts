'use server'
import {redirect} from 'next/navigation'
import {revalidatePath} from 'next/cache'
import {createClient} from '@/lib/supabase/server'
import {companyId,storeUUID,storeSlug,storeCurrencies,departmentValid} from '@/lib/store'
import {randomUUID} from 'node:crypto'
import {parseVariantBatch,maxPhotoBytes} from '@/lib/store-variants'
const value=(f:FormData,k:string)=>String(f.get(k)??'').trim()
type Mode='admin'|'agent'
const base=(m:Mode)=>m==='admin'?'/empresa/tienda':'/agente/tienda'
async function guard(mode:Mode){
 const db=await createClient();if(!db)redirect('/login')
 const {data:{user},error}=await db.auth.getUser();if(error||!user||!user.email_confirmed_at)redirect('/login')
 if(mode==='admin'){const a=await db.rpc('fivip_is_super_admin');if(a.error||a.data!==true)redirect('/empresa');return {db,agent:null}}
 const a=await db.rpc('fivip_my_agent_access')
 const agent=(a.data??[]).find((x:{agent_status:string;company_id:string})=>x.agent_status==='active'&&x.company_id===companyId)
 if(a.error||!agent)redirect('/agente')
 return {db,agent:agent.agent_id as string}
}
function done(mode:Mode,store:string|null,result:string):never{
 const path=base(mode)
 revalidatePath(path);revalidatePath('/tienda')
 redirect(path+'?'+new URLSearchParams({...(store?{tienda:store}:{}),resultado:result}).toString())
}
async function upload(db:NonNullable<Awaited<ReturnType<typeof createClient>>>,store:string,file:FormDataEntryValue|null){
 if(!(file instanceof File)||!file.size)return null
 const suffix:Record<string,string>={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}
 if(!suffix[file.type]||file.size>921600)throw Error('image')
 const path=store+'/'+randomUUID()+'.'+suffix[file.type]
 const r=await db.storage.from('fivip-store-images').upload(path,file,{contentType:file.type,upsert:false})
 if(r.error)throw Error('image')
 return path
}
export async function createStore(mode:Mode,form:FormData){
 const {db,agent}=await guard(mode)
 const name=value(form,'name'),slug=value(form,'slug').toLowerCase(),owner=mode==='agent'?agent:value(form,'agent_id')
 if(!owner||!storeUUID.test(owner)||!storeSlug.test(slug)||name.length<3||name.length>90)done(mode,null,'invalid')
 const r=await db.rpc('fivip_store_create',{p_agent:owner,p_slug:slug,p_name:name})
 if(r.error||!r.data)done(mode,null,'create_error')
 done(mode,String(r.data),'created')
}
export async function saveStore(mode:Mode,form:FormData){
 const {db}=await guard(mode);const id=value(form,'store_id')
 if(!storeUUID.test(id))done(mode,null,'invalid')
 const name=value(form,'name'),description=value(form,'description'),whatsapp=value(form,'whatsapp').replace(/^\+/,'')
 if(name.length<3||name.length>90||description.length>400||(whatsapp&&!/^[1-9][0-9]{7,14}$/.test(whatsapp)))done(mode,id,'invalid')
 const current=await db.from('fivip_storefronts').select('id,slug').eq('id',id).maybeSingle()
 if(current.error||!current.data)done(mode,null,'denied')
 let logo:string|null=null
 try{logo=await upload(db,id,form.get('logo'))}catch{done(mode,id,'image_error')}
 const r=await db.from('fivip_storefronts').update({name,description,whatsapp:whatsapp||null,...(logo?{logo_path:logo}:{})}).eq('id',id).select('id').single()
 if(r.error)done(mode,id,'save_error')
 revalidatePath('/tienda/'+current.data.slug)
 done(mode,id,'saved')
}
export async function publishStore(form:FormData){
 const {db}=await guard('admin');const id=value(form,'store_id'),publish=value(form,'published')
 if(!storeUUID.test(id)||!['true','false'].includes(publish))done('admin',null,'invalid')
 const current=await db.from('fivip_storefronts').select('slug').eq('id',id).maybeSingle()
 if(!current.data||current.error)done('admin',null,'denied')
 const r=await db.rpc('fivip_store_publish',{p_store:id,p_published:publish==='true'})
 if(r.error||r.data!==true)done('admin',id,'save_error')
 revalidatePath('/tienda/'+current.data.slug)
 done('admin',id,publish==='true'?'published':'unpublished')
}
export async function saveProduct(mode:Mode,form:FormData){
 const {db}=await guard(mode),id=value(form,'store_id'),product=value(form,'product_id')
 if(!storeUUID.test(id)||(product&&!storeUUID.test(product)))done(mode,null,'invalid')
 const current=await db.from('fivip_storefronts').select('id,slug').eq('id',id).maybeSingle()
 if(!current.data||current.error)done(mode,null,'denied')
 const sku=value(form,'sku'),name=value(form,'name'),category=value(form,'category'),variant=value(form,'variant'),description=value(form,'description'),currency=value(form,'currency'),fulfillment=value(form,'fulfillment'),stockStr=value(form,'stock'),costStr=value(form,'cost'),priceStr=value(form,'price')
 const department=value(form,'department')||'GENERAL'
 if(!departmentValid(department))done(mode,id,'invalid')
 const validNum=(s:string)=>/^\d+(?:\.\d{1,2})?$/.test(s)&&Number(s)<1e12
 if(!sku||sku.length>60||name.length<2||name.length>120||!category||category.length>60||variant.length>100||description.length>600||!storeCurrencies.includes(currency as typeof storeCurrencies[number])||!['OWN','ON_ORDER'].includes(fulfillment)||!validNum(costStr)||!validNum(priceStr)||Number(priceStr)<=0||!/^\d+$/.test(stockStr)||Number(stockStr)>1000000)done(mode,id,'invalid')
 if(product){const check=await db.from('fivip_store_products').select('id').eq('id',product).eq('store_id',id).maybeSingle();if(check.error||!check.data)done(mode,id,'denied')}
 let image:string|null=null
 try{image=await upload(db,id,form.get('image'))}catch{done(mode,id,'image_error')}
 const record={sku,name,category,department,variant,description,currency,cost:Number(costStr),price:Number(priceStr),stock:fulfillment==='ON_ORDER'?0:Number(stockStr),fulfillment,active:form.get('active')==='on',...(image?{image_path:image}:{})}
 const q=product?db.from('fivip_store_products').update(record).eq('id',product).eq('store_id',id):db.from('fivip_store_products').insert({...record,store_id:id})
 const r=await q.select('id').single()
 if(r.error)done(mode,id,'product_error')
 revalidatePath('/tienda/'+current.data.slug)
 done(mode,id,'saved')
}

export async function saveVariantBatch(mode:Mode,form:FormData){
 const {db,agent}=await guard(mode),id=value(form,'store_id')
 if(!storeUUID.test(id))done(mode,null,'invalid')
 const current=await db.from('fivip_storefronts').select('id,slug,agent_id').eq('id',id).maybeSingle()
 if(!current.data||current.error||(mode==='agent'&&current.data.agent_id!==agent))done(mode,null,'denied')
 const batch=parseVariantBatch(form,mode==='admin'&&current.data.agent_id===null)
 if(!batch)done(mode,id,'variants_invalid')
 const colors=[...new Set(batch.rows.map(r=>r.colorIndex))]
 const files=colors.map(i=>form.get('photo_'+i))
 if(files.some(f=>f instanceof File&&f.size>0&&(f.size>maxPhotoBytes||!['image/jpeg','image/png','image/webp'].includes(f.type))))done(mode,id,'variants_photo')
 // Preflight avoids uploading duplicates; the unique index remains the atomic race guard.
 const existing=await db.from('fivip_store_products').select('sku').eq('store_id',id).in('sku',batch.rows.map(r=>r.sku))
 if(existing.error||existing.data?.length)done(mode,id,'variants_error')
 const images=new Map<number,string|null>()
 try{for(let i=0;i<colors.length;i++)images.set(colors[i],await upload(db,id,files[i]))}catch{done(mode,id,'variants_photo')}
 const rows=batch.rows.map(({colorIndex,...row})=>({...row,image_path:images.get(colorIndex)??null}))
 const r=await db.rpc('fivip_store_create_variants',{p_store:id,p_rows:rows,p_wholesale_currency:batch.wholesaleCurrency})
 if(r.error||r.data!==rows.length)done(mode,id,'variants_error')
 revalidatePath('/tienda/'+current.data.slug)
 revalidatePath(base(mode)+'/mayorista')
 done(mode,id,'variants_saved')
}
