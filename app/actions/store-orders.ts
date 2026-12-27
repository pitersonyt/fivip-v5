'use server'
import {createClient} from '@/lib/supabase/server'
import {storeSlug,storeUUID} from '@/lib/store'
import {redirect} from 'next/navigation'
import {revalidatePath} from 'next/cache'
import {randomUUID} from 'node:crypto'
const paths={buyer:'/cliente/tienda',agent:'/agente/tienda/pedidos',admin:'/empresa/tienda/pedidos'} as const
type Mode=keyof typeof paths
const v=(f:FormData,k:string)=>String(f.get(k)??'').trim()
async function session(){const db=await createClient();if(!db)return null;const {data:{user},error}=await db.auth.getUser();return !error&&user?.email_confirmed_at?{db,user}:null}
export async function sendStoreOrder(slug:string,key:string,items:unknown,note:string):Promise<{id?:string;error?:string}>{
 if(!storeSlug.test(slug)||!storeUUID.test(key)||!Array.isArray(items)||items.length<1||items.length>30||typeof note!=='string'||note.length>500)return {error:'Revisa el pedido.'}
 const s=await session();if(!s)return {error:'Inicia sesión con tu cuenta FIVIP para pedir.'}
 const r=await s.db.rpc('fivip_store_order_create',{p_slug:slug,p_key:key,p_items:items,p_note:note})
 if(r.error?.message.includes('Usa una moneda mayorista por pedido'))return {error:'Los productos seleccionados requieren pedidos separados por moneda mayorista.'}
 if(r.error||!r.data)return {error:'No se pudo solicitar. Verifica tu perfil, precio, disponibilidad y pedidos pendientes.'}
 revalidatePath(paths.buyer);return {id:String(r.data)}
}
function done(mode:Mode,id:string,result:string):never{for(const path of Object.values(paths))revalidatePath(path);redirect(paths[mode]+'?resultado='+result+'#pedido-'+id)}
export async function changeStoreOrder(mode:Mode,form:FormData){
 if(!Object.hasOwn(paths,mode))redirect('/cliente')
 const id=v(form,'id'),action=v(form,'action');if(!storeUUID.test(id))redirect(paths[mode])
 const s=await session();if(!s)redirect('/login')
 let note=v(form,'note')
 if(action==='proof'){
  if(mode!=='buyer')done(mode,id,'error')
  const file=form.get('proof'),ext:Record<string,string>={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','application/pdf':'pdf'}
  if(!(file instanceof File)||!file.size||file.size>921600||!ext[file.type])done(mode,id,'file')
  const check=await s.db.from('fivip_store_orders').select('id').eq('id',id).eq('customer_id',s.user.id).eq('status','AWAITING_PAYMENT').maybeSingle()
  if(!check.data||check.error)done(mode,id,'error')
  note=id+'/'+randomUUID()+'.'+ext[file.type]
  const upload=await s.db.storage.from('fivip-store-proofs').upload(note,file,{contentType:file.type,upsert:false})
  if(upload.error)done(mode,id,'file')
 }
 if(action==='paid'&&form.get('verified')!=='on')done(mode,id,'verify')
 if(action==='paid')note='VERIFICADO'
 if(action==='cancel'&&form.get('verified')!=='on')done(mode,id,'verify')
 if(action==='cancel')note='SIN_ABONO'
 const res=await s.db.rpc('fivip_store_order_transition',{p_id:id,p_action:action,p_text:note})
 done(mode,id,res.error||res.data!==true?'error':'ok')
}
