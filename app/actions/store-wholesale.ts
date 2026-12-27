'use server'
import {redirect} from 'next/navigation'
import {revalidatePath} from 'next/cache'
import {createClient} from '@/lib/supabase/server'
import {storeUUID,storeCurrencies} from '@/lib/store'
const v=(f:FormData,k:string)=>String(f.get(k)??'').trim()
type Mode='admin'|'agent'
const base=(mode:Mode)=>mode==='admin'?'/empresa/tienda':'/agente/tienda'
async function dbSession(){const db=await createClient();if(!db)redirect('/login');const {data:{user}}=await db.auth.getUser();if(!user?.email_confirmed_at)redirect('/login');return db}
const currency=(s:string)=>storeCurrencies.includes(s as typeof storeCurrencies[number])
const price=(s:string)=>/^\d{1,12}(?:\.\d{1,2})?$/.test(s)&&Number(s)>0&&Number(s)<1e12
function done(mode:Mode,store:string,result:string):never{revalidatePath('/tienda');revalidatePath(base(mode));revalidatePath(base(mode)+'/mayorista');redirect(base(mode)+'/mayorista?'+new URLSearchParams({tienda:store,resultado:result}))}
export async function configureWholesale(form:FormData){
 const db=await dbSession(),id=v(form,'product'),store=v(form,'store'),enabled=v(form,'enabled')==='true',p=v(form,'price'),s=v(form,'suggested'),c=v(form,'currency')
 if(!storeUUID.test(id)||!storeUUID.test(store)||(enabled&&(!price(p)||!price(s)||!currency(c))))done('admin',store,'invalid')
 const r=await db.rpc('fivip_store_wholesale_config_v2',{p_product:id,p_enabled:enabled,p_price:enabled?Number(p):null,p_suggested:enabled?Number(s):null,p_currency:enabled?c:null})
 if(v(form,'return_inventory')==='true'){revalidatePath('/tienda');revalidatePath('/empresa/tienda');revalidatePath('/empresa/tienda/mayorista');redirect('/empresa/tienda?'+new URLSearchParams({tienda:store,resultado:r.error||r.data!==true?'wholesale_error':'saved'}))}
 done('admin',store,r.error||r.data!==true?'error':'saved')
}
export async function setWholesaleOffer(mode:Mode,form:FormData){
 const db=await dbSession(),store=v(form,'store'),source=v(form,'source'),active=v(form,'active')==='true',p=v(form,'price'),c=v(form,'currency'),wc=v(form,'expected_currency'),wp=v(form,'expected_cost')
 if(!storeUUID.test(store)||!storeUUID.test(source)||(active&&(!price(p)||!currency(c)||!currency(wc)||!price(wp))))done(mode,store,'invalid')
 const r=await db.rpc('fivip_store_wholesale_offer_v2',{p_store:store,p_source:source,p_price:active?Number(p):null,p_active:active,p_retail_currency:active?c:null,p_expected_cost:active?Number(wp):null,p_expected_currency:active?wc:null})
 done(mode,store,r.error?'error':'saved')
}
export async function fulfillWholesale(form:FormData){
 const db=await dbSession(),id=v(form,'id'),action=v(form,'action')
 let note=v(form,'note')
 if(!storeUUID.test(id)||!['instructions','verify','dispatch'].includes(action))redirect('/empresa/tienda/pedidos?resultado=error')
 if(action==='dispatch'||action==='verify'){
  if(form.get('verified')!=='on')redirect('/empresa/tienda/pedidos?resultado=verify#pedido-'+id)
  if(action==='dispatch')note='DESPACHO_FISICO'
 }
 const r=await db.rpc('fivip_store_wholesale_fulfill',{p_order:id,p_action:action,p_note:note})
 revalidatePath('/empresa/tienda/pedidos');revalidatePath('/agente/tienda/pedidos');revalidatePath('/tienda')
 redirect('/empresa/tienda/pedidos?resultado='+(r.error||r.data!==true?'error':'ok')+'#pedido-'+id)
}
