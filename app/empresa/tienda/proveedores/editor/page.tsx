import {redirect} from 'next/navigation'
import {createClient} from '@/lib/supabase/server'
import {mhPhotoBucket,mhPhotoPath,mhReferencePhoto,type MhCategory} from '@/lib/store-mh'
import {MhCatalogEditor,type EditorRow} from '@/components/store/mh-catalog-editor'
export const dynamic='force-dynamic'
export const metadata={title:'Editor MH · FIVIP STORE',robots:{index:false,follow:false}}
type Row=Omit<EditorRow,'photo'|'authorized'>&{photo_path:string|null;photo_confirmed_at:string|null;reference_photo_url:string|null}
export default async function Page(){
 const db=await createClient();if(!db)redirect('/login')
 const {data:{user},error}=await db.auth.getUser();if(error||!user?.email_confirmed_at)redirect('/login?next=/empresa/tienda/proveedores/editor')
 const role=await db.rpc('fivip_is_super_admin');if(role.error||role.data!==true)redirect('/empresa')
 const rows:Row[]=[]
 for(let start=0;;start+=500){
  const r=await db.from('fivip_store_mh_catalog').select('category,source_code,brand,model_code,color,hidden,is_cover,manual_entry,photo_path,photo_confirmed_at,reference_photo_url').order('category').order('source_code').range(start,start+499)
  if(r.error)return <p role="alert">No se pudo cargar el catálogo. <a href="/empresa/tienda/proveedores">Volver</a></p>
  rows.push(...((r.data??[]) as Row[]));if((r.data??[]).length<500)break
 }
 const paths=[...new Set(rows.filter(r=>r.photo_confirmed_at).map(r=>r.photo_path).filter((p):p is string=>!!p&&mhPhotoPath.test(p)))]
 const urls=new Map<string,string>()
 for(let i=0;i<paths.length;i+=100){
  const result=await db.storage.from(mhPhotoBucket).createSignedUrls(paths.slice(i,i+100),600)
  for(const item of result.data??[])if(item.path&&item.signedUrl)urls.set(item.path,item.signedUrl)
 }
 return <MhCatalogEditor rows={rows.map(r=>({category:r.category as MhCategory,source_code:r.source_code,brand:r.brand,model_code:r.model_code,color:r.color,hidden:r.hidden,is_cover:r.is_cover,manual_entry:r.manual_entry,photo:(r.photo_path&&urls.get(r.photo_path))||mhReferencePhoto(r.reference_photo_url),authorized:!!(r.photo_path&&urls.has(r.photo_path))}))}/>
}
