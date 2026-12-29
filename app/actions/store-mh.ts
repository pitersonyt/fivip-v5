'use server'
import {createClient} from '@/lib/supabase/server'
import {redirect} from 'next/navigation'
import {randomUUID} from 'node:crypto'
import {revalidatePath} from 'next/cache'
import {parseMhSnapshot,parseMhTariff,mhCode,mhCategories,mhPhotoBucket,mhPhotoBytes,mhPhotoPath,isMhJpeg} from '@/lib/store-mh'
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
 revalidatePath(path);revalidatePath(path+'/vista');revalidatePath(path+'/editor')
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
 revalidatePath(path);revalidatePath(path+'/vista');revalidatePath(path+'/editor');redirect(path+'?resultado='+(r.error?'error':'tariff_saved'))
}
export async function saveMhModel(form:FormData){
 const db=await adminDb(),v=(k:string)=>String(form.get(k)??'').trim()
 const category=v('category'),source_code=v('source_code'),model_code=v('model_code'),color=v('color'),heavy=v('gramaje'),long=v('manga')
 if(!Object.hasOwn(mhCategories,category)||!mhCode.test(source_code)||!model_code||model_code.length>40||!color||color.length>40||!['yes','no','unknown'].includes(heavy)||!['yes','no','unknown'].includes(long)||form.get('verified')!=='on')redirect(path+'?resultado=invalid')
 const bool=(s:string)=>s==='unknown'?null:s==='yes'
 const r=await db.from('fivip_store_mh_catalog').update({model_code,color,is_cover:false,gramaje_20_01:bool(heavy),manga_larga:bool(long)}).eq('category',category).eq('source_code',source_code).select('source_code').single()
 revalidatePath(path);revalidatePath(path+'/vista');revalidatePath(path+'/editor');redirect(path+'?'+new URLSearchParams({category,q:source_code,resultado:r.error?'error':'model_saved'}))
}

export async function saveMhPhoto(form:FormData):Promise<{ok:boolean;skipped?:boolean;message:string}>{
 const db=await adminDb(),category=String(form.get('category')??''),code=String(form.get('source_code')??''),file=form.get('photo')
 const bad=(message:string)=>({ok:false,message})
 if(!Object.hasOwn(mhCategories,category)||!mhCode.test(code)||form.get('authorized')!=='yes'||!(file instanceof File)||file.type!=='image/jpeg'||file.size>mhPhotoBytes||!isMhJpeg(new Uint8Array(await file.arrayBuffer())))return bad('Foto o código inválido. Usa una imagen autorizada.')
 const existing=await db.from('fivip_store_mh_catalog').select('photo_path').eq('category',category).eq('source_code',code).maybeSingle()
 if(existing.error||!existing.data)return bad('Código no encontrado en este corte.')
 const previous=existing.data.photo_path as string|null
 if(previous&&form.get('replace')!=='yes')return {ok:true,skipped:true,message:'Ya tiene foto; se conservó.'}
 const objectPath=category+'/'+randomUUID()+'.jpg'
 const storage=db.storage.from(mhPhotoBucket)
 const uploaded=await storage.upload(objectPath,file,{contentType:'image/jpeg',upsert:false,cacheControl:'60'})
 if(uploaded.error)return bad('No se pudo guardar la foto.')
 let update=db.from('fivip_store_mh_catalog').update({photo_path:objectPath,photo_confirmed_at:new Date().toISOString()}).eq('category',category).eq('source_code',code)
 update=previous?update.eq('photo_path',previous):update.is('photo_path',null)
 const saved=await update.select('source_code').maybeSingle()
 if(saved.error||!saved.data){await storage.remove([objectPath]);return bad('El registro cambió o no se pudo asociar. Intenta nuevamente.')}
 if(previous&&mhPhotoPath.test(previous))await storage.remove([previous])
 revalidatePath(path);revalidatePath(path+'/vista');revalidatePath(path+'/editor')
 return {ok:true,message:'Foto guardada.'}
}

export async function editMhCatalog(input:{action:string;category:string;codes:string[];model?:string;colors?:Record<string,string>;cover?:string;verified?:boolean}):Promise<{ok:boolean;message:string}>{
 const db=await adminDb()
 const bad=(message:string)=>({ok:false,message})
 if(!input||!['group','ungroup','hide','show','cover','add'].includes(input.action)||!Object.hasOwn(mhCategories,input.category)||!Array.isArray(input.codes)||input.codes.length<1||input.codes.length>100||new Set(input.codes).size!==input.codes.length||input.codes.some(c=>typeof c!=='string'||c!==c.trim()||!mhCode.test(c)))return bad('Selección inválida.')
 if(input.action==='group'&&(input.verified!==true||typeof input.model!=='string'||!input.model.trim()||input.model.trim().length>40||input.codes.some(c=>typeof input.colors?.[c]!=='string'||!input.colors[c].trim()||input.colors[c].trim().length>40)))return bad('Confirma el modelo y cada color.')
 const colors=input.action==='group'?Object.fromEntries(input.codes.map(c=>[c,input.colors![c].trim()])):{}
 const r=await db.rpc('fivip_mh_edit_catalog',{p_action:input.action,p_category:input.category,p_codes:input.codes,p_model:input.action==='group'?input.model!.trim():null,p_colors:colors,p_cover:input.action==='group'&&input.cover?input.cover:null})
 if(r.error)return bad(r.error.code==='P0001'?r.error.message:'No se pudo guardar. Actualiza e intenta nuevamente.')
 revalidatePath(path);revalidatePath(path+'/vista');revalidatePath(path+'/editor')
 return {ok:true,message:'Cambios guardados · '+r.data+' referencia(s).'}
}

export async function setMhBrand(input:{category:string;codes:string[];brand:string}):Promise<{ok:boolean;message:string}>{
 const db=await adminDb()
 if(!input||!Object.hasOwn(mhCategories,input.category)||typeof input.brand!=='string'||input.brand.trim().length>60||!Array.isArray(input.codes)||input.codes.length<1||input.codes.length>100||new Set(input.codes).size!==input.codes.length||input.codes.some(c=>typeof c!=='string'||c!==c.trim()||!mhCode.test(c)))return {ok:false,message:'Selección o marca inválida.'}
 const r=await db.rpc('fivip_mh_set_brand',{p_category:input.category,p_codes:input.codes,p_brand:input.brand.trim().toUpperCase()})
 if(r.error)return {ok:false,message:r.error.code==='P0001'?r.error.message:'No se pudo asignar la marca.'}
 revalidatePath(path);revalidatePath(path+'/vista');revalidatePath(path+'/editor')
 return {ok:true,message:'Marca guardada · '+r.data+' referencia(s).'}
}
