'use server'
import {createClient} from '@/lib/supabase/server'
import {redirect} from 'next/navigation'
import {revalidatePath} from 'next/cache'
import {parseMhSnapshot,parseMhTariff,mhCode,mhCategories} from '@/lib/store-mh'
const path='/empresa/tienda/proveedores'
export async function importMhSnapshot(form:FormData){
 const db=await createClient();if(!db)redirect('/login')
 const {data:{user},error}=await db.auth.getUser();if(error||!user?.email_confirmed_at)redirect('/login')
 const role=await db.rpc('fivip_is_super_admin');if(role.error||role.data!==true)redirect('/empresa')
 const category=String(form.get('category')??'')
 const rows=parseMhSnapshot(String(form.get('snapshot')??''),category)
 if(!rows||form.get('verified')!=='on')redirect(path+'?resultado=invalid')
 const result=await db.from('fivip_store_mh_catalog').upsert(rows,{onConflict:'category,source_code'})
 if(result.error)redirect(path+'?resultado=error')
 revalidatePath(path)
 redirect(path+'?'+new URLSearchParams({category,resultado:'saved',count:String(rows.length)}))
}

async function adminDb(){
 const db=await createClient();if(!db)redirect('/login')
 const {data:{user},error}=await db.auth.getUser();if(error||!user?.email_confirmed_at)redirect('/login')
 const r=await db.rpc('fivip_is_super_admin');if(r.error||r.data!==true)redirect('/empresa')
 return db
}
export async function saveMhTariff(form:FormData){
 const db=await adminDb(),values=parseMhTariff(form)
 if(!values)redirect(path+'?resultado=invalid')
 const r=await db.from('fivip_store_mh_tariffs').update(values).eq('id',true).select('id').single()
 revalidatePath(path);redirect(path+'?resultado='+(r.error?'error':'tariff_saved'))
}
export async function saveMhModel(form:FormData){
 const db=await adminDb(),v=(k:string)=>String(form.get(k)??'').trim()
 const category=v('category'),source_code=v('source_code'),model_code=v('model_code'),color=v('color'),heavy=v('gramaje'),long=v('manga')
 if(!Object.hasOwn(mhCategories,category)||!mhCode.test(source_code)||!model_code||model_code.length>40||!color||color.length>40||!['yes','no','unknown'].includes(heavy)||!['yes','no','unknown'].includes(long)||form.get('verified')!=='on')redirect(path+'?resultado=invalid')
 const bool=(s:string)=>s==='unknown'?null:s==='yes'
 const r=await db.from('fivip_store_mh_catalog').update({model_code,color,gramaje_20_01:bool(heavy),manga_larga:bool(long)}).eq('category',category).eq('source_code',source_code).select('source_code').single()
 revalidatePath(path);redirect(path+'?'+new URLSearchParams({category,q:source_code,resultado:r.error?'error':'model_saved'}))
}
