'use server'
import {createClient} from '@/lib/supabase/server'
import {redirect} from 'next/navigation'
import {revalidatePath} from 'next/cache'
import {parseMhSnapshot} from '@/lib/store-mh'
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
