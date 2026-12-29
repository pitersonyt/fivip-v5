import {redirect} from 'next/navigation'
import {ArrowLeft,Search} from 'lucide-react'
import {createClient} from '@/lib/supabase/server'
import {mhCategories,mhBrandLabel,mhBrandPresets,mhIsFresh,mhPhotoBucket,mhPhotoPath,mhReferencePhoto,type MhCategory} from '@/lib/store-mh'
import {MhPreviewCard,type MhPreviewVariant} from '@/components/store/mh-preview-card'
export const dynamic='force-dynamic'
export const metadata={title:'Vista privada MH · FIVIP STORE',robots:{index:false,follow:false}}
const path='/empresa/tienda/proveedores/vista'
type Row={category:MhCategory;source_code:string;brand:string;available_sizes:string[];checked_at:string;model_code:string|null;color:string|null;gramaje_20_01:boolean|null;manga_larga:boolean|null;photo_path:string|null;photo_confirmed_at:string|null;reference_photo_url:string|null;is_cover:boolean}
export default async function Page({searchParams}:{searchParams:Promise<{category?:string;brand?:string;q?:string;page?:string}>}){
 const db=await createClient();if(!db)redirect('/login')
 const {data:{user},error}=await db.auth.getUser();if(error||!user?.email_confirmed_at)redirect('/login?next='+encodeURIComponent(path))
 const role=await db.rpc('fivip_is_super_admin');if(role.error||role.data!==true)redirect('/empresa')
 const query=await searchParams,brand=query.brand===undefined?null:query.brand.slice(0,60),category=query.category&&Object.hasOwn(mhCategories,query.category)?query.category as MhCategory:'',q=(query.q??'').trim().slice(0,80),search=q.toLocaleLowerCase('es')
 const rows:Row[]=[];let result:{error:unknown}={error:null}
 for(let start=0;;start+=500){const batch=await db.from('fivip_store_mh_catalog').select('category,source_code,brand,available_sizes,checked_at,model_code,color,gramaje_20_01,manga_larga,photo_path,photo_confirmed_at,reference_photo_url,is_cover').eq('hidden',false).order('category').order('source_code').range(start,start+499);if(batch.error){result={error:batch.error};break}rows.push(...((batch.data??[]) as Row[]));if((batch.data??[]).length<500)break}
 // Explicitly verified groups only. Never infer grouping from similar code names.
 const groups=new Map<string,Row[]>()
 for(const row of rows){if(category&&row.category!==category||brand!==null&&row.brand!==brand)continue;const key=row.model_code&&row.color?JSON.stringify([row.category,row.brand,'group',row.model_code]):JSON.stringify([row.category,'sku',row.source_code]);const list=groups.get(key)??[];list.push(row);groups.set(key,list)}
 for(const list of groups.values())list.sort((a,b)=>Number(b.is_cover)-Number(a.is_cover))
 const filtered=[...groups.entries()].filter(([,list])=>!search||list.some(row=>[row.source_code,row.model_code,row.color,row.brand,mhCategories[row.category]].join(' ').toLocaleLowerCase('es').includes(search)))
 const size=24,pages=Math.max(1,Math.ceil(filtered.length/size)),page=Math.min(pages,Math.max(1,Math.floor(Number(query.page)||1))),visible=filtered.slice((page-1)*size,page*size)
 const paths=[...new Set(visible.flatMap(([,list])=>list.map(r=>r.photo_path).filter((v):v is string=>!!v&&mhPhotoPath.test(v))))]
 const signed=paths.length?await db.storage.from(mhPhotoBucket).createSignedUrls(paths,600):null
 const signedUrls=new Map((signed?.data??[]).filter(v=>v.path&&v.signedUrl).map(v=>[v.path!,v.signedUrl]))
 const variant=(r:Row):MhPreviewVariant=>{const approved=r.photo_path?signedUrls.get(r.photo_path):null;return {code:r.source_code,color:r.color,photo:approved??mhReferencePhoto(r.reference_photo_url),approved:!!approved&&!!r.photo_confirmed_at,availableSizes:r.available_sizes,fresh:mhIsFresh(r.checked_at),heavy:r.gramaje_20_01,long:r.manga_larga}}
 const href=(cat:string,n=1)=>path+'?'+new URLSearchParams({category:cat,q,page:String(n),...(brand===null?{}:{brand})})
 const brands=[...new Set([...mhBrandPresets,...rows.map(r=>r.brand).filter(Boolean)])].sort();const brandHref=(b:string|null)=>path+'?'+new URLSearchParams({category,q,...(b===null?{}:{brand:b})});
 const count=rows.filter(r=>mhReferencePhoto(r.reference_photo_url)||r.photo_path).length
 return <main className="min-h-dvh bg-[#faf9f7] text-stone-900 [color-scheme:light]"><div className="mx-auto max-w-6xl space-y-5 px-4 pb-10 sm:px-8">
 <header className="flex items-center gap-3 border-b border-stone-200 py-5"><a href="/empresa/tienda/proveedores" aria-label="Volver a proveedores" className="rounded-full p-2"><ArrowLeft size={22}/></a><div className="flex-1 text-center"><p className="text-lg font-semibold tracking-[0.2em]">FIVIP <span className="font-normal">STORE</span></p><p className="text-xs text-stone-500">Vista privada · Hombres</p></div><div className="w-10"/></header>
 <div><a href="/empresa/tienda/proveedores/editor" className="float-right rounded-lg bg-[#d4af37] px-4 py-2 text-sm font-bold text-black">Editar catálogo</a><h1 className="text-2xl font-semibold">Camisas de hombre</h1><p className="mt-1 text-sm text-stone-600">{result.error?'No se pudo consultar el catálogo.':count+' referencias con foto · '+rows.length+' registros'}</p></div>
 <p className="rounded-xl border border-[#e9dfca] bg-[#f5efe1] p-3 text-sm text-stone-700">Revisión interna. Las imágenes de referencia no están publicadas ni aprobadas para venta. No se muestran precios o disponibilidad definitivos.</p>
 <section className="space-y-2"><h2 className="font-semibold">Marcas</h2><nav className="flex flex-wrap gap-2" aria-label="Marcas">{[null,'',...brands].map(b=><a href={brandHref(b)} key={b===null?'all':b||'unknown'} aria-current={b===brand?'page':undefined} className={'rounded-full border px-4 py-2 text-xs font-medium '+(b===brand?'border-[#e9dfca] bg-[#eee4d3]':'border-stone-200 bg-white')}>{b===null?'Todas':mhBrandLabel(b)} ({rows.filter(r=>b===null||r.brand===b).length})</a>)}</nav></section>
 <form action={path} className="flex gap-2 rounded-full border border-stone-200 bg-white px-4 py-1.5"><input name="category" type="hidden" value={category}/>{brand!==null&&<input name="brand" type="hidden" value={brand}/>}<input name="q" defaultValue={q} placeholder="Buscar modelo, código o color" className="min-w-0 flex-1 bg-transparent py-2 text-sm outline-none" aria-label="Buscar modelo"/><button aria-label="Buscar" className="px-2 text-stone-600"><Search size={20}/></button></form>
 <nav aria-label="Cortes" className="flex gap-2 overflow-x-auto pb-1">{[['','Todos'],...Object.entries(mhCategories)].map(([key,label])=><a href={href(key)} key={key} aria-current={key===category?'page':undefined} className={'shrink-0 rounded-full border px-4 py-2 text-xs font-medium '+(key===category?'border-[#e9dfca] bg-[#eee4d3]':'border-stone-200 bg-white')}>{label}</a>)}</nav>
 {result.error?<p role="alert" className="text-sm text-red-700">No se pudo cargar la vista privada.</p>:!visible.length?<p className="rounded-xl border border-stone-200 bg-white p-5">No hay coincidencias.</p>:<div className="grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-4">{visible.map(([key,list])=><MhPreviewCard key={key} category={list[0].category} name={(list[0].brand?mhBrandLabel(list[0].brand)+' · ':'')+(list[0].model_code&&list[0].color?list[0].model_code:list[0].source_code)} variants={list.map(variant)}/>)}</div>}
 <div className="flex items-center justify-between gap-2 border-t border-stone-200 pt-4">{page>1?<a className="rounded-lg border border-stone-300 px-3 py-2 text-sm" href={href(category,page-1)}>Anterior</a>:<span/>}<span className="text-xs text-stone-600">Página {page} de {pages} · {filtered.length} fichas</span>{page<pages?<a className="rounded-lg border border-stone-300 px-3 py-2 text-sm" href={href(category,page+1)}>Siguiente</a>:<span/>}</div></div></main>
}
