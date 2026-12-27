import {notFound} from 'next/navigation'
import {ArrowLeft,Store,Search} from 'lucide-react'
import {createClient} from '@/lib/supabase/server'
import {supabaseUrl} from '@/lib/supabase/config'
import Cart from '@/components/store/cart'
import {storeSlug,storeImageUrl,storeBase,storeDepartments,departmentValid,type PublicProduct,type PublicStore} from '@/lib/store'
export const dynamic='force-dynamic'
type Props={params:Promise<{slug:string}>;searchParams:Promise<{q?:string;categoria?:string;seccion?:string}>}
async function getCatalog(slug:string){if(!storeSlug.test(slug))return null;const db=await createClient();if(!db)return null;const res=await db.rpc('fivip_store_public_catalog',{p_slug:slug});return res.error?null:res.data as {store:PublicStore;products:PublicProduct[]}|null}
export async function generateMetadata({params}:Props){const {slug}=await params,c=await getCatalog(slug);return c?.store?{title:c.store.name+' · FIVIP STORE',description:c.store.description||'Catálogo de productos',openGraph:{title:c.store.name+' · FIVIP STORE',description:c.store.description||'Catálogo de productos',url:storeBase+'/'+slug,images:[storeImageUrl(supabaseUrl,c.store.logo_path)??'https://fivip-pro-gestion.vercel.app/portal/banner.png?v=2']}}:{title:'FIVIP STORE'}}
export default async function Page({params,searchParams}:Props){
 const {slug}=await params,catalog=await getCatalog(slug)
 if(!catalog?.store)notFound()
 const {store,products}=catalog,query=await searchParams,q=(query.q??'').slice(0,100).toLowerCase().trim(),category=(query.categoria??'').slice(0,60)
 const department=query.seccion&&departmentValid(query.seccion)?query.seccion:''
 const sectionProducts=products.filter(p=>!department||(p.department??'GENERAL')===department)
 const categories=[...new Set(sectionProducts.map(p=>p.category))],visible=sectionProducts.filter(p=>(!category||p.category===category)&&(!q||[p.name,p.sku,p.variant,p.category].join(' ').toLowerCase().includes(q)))
 const matchedGroups=new Set(visible.filter(p=>p.model_group).map(p=>p.model_group))
 const display=sectionProducts.filter(p=>visible.includes(p)||(p.model_group&&matchedGroups.has(p.model_group)&&(!category||p.category===category)))
 const logo=storeImageUrl(supabaseUrl,store.logo_path)
 const db=await createClient(),auth=await db?.auth.getUser(),uid=auth?.data.user?.email_confirmed_at?auth.data.user.id:null
 const profile=uid?await db?.from('customer_profiles').select('id').eq('id',uid).maybeSingle():null
 return <main className="min-h-dvh bg-[#101010] p-4 text-white sm:p-8"><div className="mx-auto max-w-6xl space-y-5">
 <a href="/tienda" className="inline-flex items-center gap-2 text-[#D4AF37] text-sm"><ArrowLeft size={17}/> Todas las tiendas</a>
 <header className="flex items-center gap-4 rounded-3xl border border-[#D4AF37]/40 bg-gradient-to-br from-[#302718] to-[#181818] p-5 sm:p-8"><div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-zinc-800">{logo?<img src={logo} alt="" className="h-full w-full object-cover"/>:<Store className="text-[#D4AF37]" size={36}/>}</div><div><h1 className="text-2xl font-bold sm:text-4xl">{store.name}</h1>{store.description&&<p className="mt-2 text-zinc-300">{store.description}</p>}</div></header>
 <nav aria-label="Secciones" className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[['','Todo'],...Object.entries(storeDepartments).filter(([key])=>key!=='GENERAL')].map(([key,label])=><a key={key} href={'/tienda/'+slug+(key?'?seccion='+key:'')} className={'rounded-xl border p-3 text-center font-bold '+(department===key?'border-[#D4AF37] bg-[#292216] text-[#D4AF37]':'border-zinc-700 bg-[#181818]')}>{label}</a>)}</nav>
 <form className="flex flex-wrap gap-2"><input type="hidden" name="seccion" value={department}/><input name="q" defaultValue={query.q?.slice(0,100)??''} placeholder="Buscar producto" className="min-w-40 flex-1 rounded-lg border border-zinc-700 bg-[#181818] p-3"/><select name="categoria" defaultValue={category} aria-label="Categoría" className="rounded-lg border border-zinc-700 bg-[#181818] p-3"><option value="">Todas las categorías</option>{categories.map(cat=><option key={cat}>{cat}</option>)}</select><button className="rounded-lg bg-[#D4AF37] px-4 font-bold text-black" aria-label="Buscar"><Search size={20}/></button></form>
 <Cart store={store} products={products} visible={display} base={supabaseUrl} canBuy={!!profile?.data}/>
 </div></main>
}
