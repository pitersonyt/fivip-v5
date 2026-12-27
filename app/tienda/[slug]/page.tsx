import {notFound} from 'next/navigation'
import {ArrowLeft,Search,ShoppingBag} from 'lucide-react'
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
 const categories=[...new Set(sectionProducts.map(p=>p.category))].sort((a,b)=>a.localeCompare(b,'es'))
 const visible=sectionProducts.filter(p=>(!category||p.category===category)&&(!q||[p.name,p.sku,p.variant,p.category,p.model_group,p.variant_color,p.variant_size].join(' ').toLowerCase().includes(q)))
 const matchedGroups=new Set(visible.filter(p=>p.model_group).map(p=>[p.model_group,p.department??'GENERAL',p.category,p.currency].join('|')))
 const display=sectionProducts.filter(p=>visible.includes(p)||(p.model_group&&matchedGroups.has([p.model_group,p.department??'GENERAL',p.category,p.currency].join('|'))&&(!category||p.category===category)))
 const logo=storeImageUrl(supabaseUrl,store.logo_path)
 const db=await createClient(),auth=await db?.auth.getUser(),uid=auth?.data.user?.email_confirmed_at?auth.data.user.id:null
 const profile=uid?await db?.from('customer_profiles').select('id').eq('id',uid).maybeSingle():null
 const href=(section:string,cat:string,search:string)=>{const p=new URLSearchParams();if(section)p.set('seccion',section);if(cat)p.set('categoria',cat);if(search)p.set('q',search);return '/tienda/'+slug+(p.size?'?'+p.toString():'')}
 return <main className="min-h-dvh bg-[#faf9f7] text-stone-900 [color-scheme:light]"><div className="mx-auto max-w-6xl space-y-5 px-4 pb-12 sm:px-8">
 <header className="flex items-center justify-between gap-3 border-b border-stone-200 py-5"><a href="/tienda" aria-label="Todas las tiendas" className="rounded-full p-2 hover:bg-stone-100"><ArrowLeft size={22}/></a><div className="min-w-0 text-center"><a href="/tienda" className="text-lg font-semibold tracking-[0.22em] sm:text-2xl">FIVIP <span className="font-normal">STORE</span></a></div><a href="#carrito" aria-label="Ir al carrito" className="rounded-full p-2 text-[#8b692c] hover:bg-stone-100"><ShoppingBag size={22}/></a></header>
 <section className="flex items-center gap-3">{logo&&<img src={logo} alt="" className="h-12 w-12 rounded-full object-cover"/>}<div className="min-w-0"><h1 className="text-2xl font-semibold sm:text-3xl">{store.name}</h1>{store.description&&<p className="mt-1 text-sm text-stone-600">{store.description}</p>}</div></section>
 <form action={'/tienda/'+slug} className="flex gap-2 rounded-full border border-stone-200 bg-white px-4 py-1.5"><input type="hidden" name="seccion" value={department}/><input type="hidden" name="categoria" value={category}/><input name="q" defaultValue={query.q?.slice(0,100)??''} placeholder="Buscar prendas o productos" className="min-w-0 flex-1 bg-transparent py-2 text-sm outline-none placeholder:text-stone-500" aria-label="Buscar productos"/><button className="rounded-full px-2 text-stone-600" aria-label="Buscar"><Search size={20}/></button></form>
 <nav aria-label="Secciones" className="flex justify-between gap-2 border-b border-stone-200">{[['','Todo'],...Object.entries(storeDepartments).filter(([key])=>key!=='GENERAL')].map(([key,label])=><a key={key} href={href(key,'',q)} aria-current={department===key?'page':undefined} className={'grow border-b-2 px-2 pb-3 text-center text-sm font-medium '+(department===key?'border-[#a78037] text-stone-900':'border-transparent text-stone-600')}>{key==='HOMBRE'?'Hombres':key==='NINO'?'Niños':label}</a>)}</nav>
 <nav aria-label="Categorías" className="flex gap-2 overflow-x-auto pb-1">{['',...categories].map(cat=><a key={cat} href={href(department,cat,q)} aria-current={cat===category?'page':undefined} className={'shrink-0 rounded-full border px-4 py-2 text-xs font-medium sm:text-sm '+(cat===category?'border-[#e9dfca] bg-[#eee4d3] text-stone-900':'border-stone-200 bg-white text-stone-700')}>{cat||'Todos'}</a>)}</nav>
 <Cart store={store} products={products} visible={display} base={supabaseUrl} canBuy={!!profile?.data}/>
 </div></main>
}
