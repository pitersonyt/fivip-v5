'use server'
import {createClient} from '@/lib/supabase/server'
import {revalidatePath} from 'next/cache'
import {redirect} from 'next/navigation'
export async function cancelShipping(form:FormData){
 const db=await createClient(),id=String(form.get('id')??''),mode=String(form.get('mode')??'customer'),path=mode==='agent'?'/agente/encomiendas':mode==='admin'?'/encomiendas/pre-registros':'/cliente/encomiendas';
 if(!db||!/^\w{8}-\w{4}-\w{4}-\w{4}-\w{12}$/.test(id)||form.get('confirm')!=='on')redirect(path+'?cancel=error');
 const r=await db.rpc('fivip_cancel_preregistro',{p_id:id});revalidatePath(path);revalidatePath('/encomiendas/pre-registros');redirect(path+'?cancel='+(r.error||r.data!==true?'error':'ok'))
}