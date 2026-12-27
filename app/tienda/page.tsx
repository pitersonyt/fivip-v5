import {Store,ArrowRight,ShoppingBag} from 'lucide-react'
import {createClient} from '@/lib/supabase/server'
import {supabaseUrl} from '@/lib/supabase/config'
import {storeImageUrl,storeDepartments,departmentValid, type PublicStore} from '@/lib/store'
export const dynamic='force-dynamic'
export const metadata={title:'FIVIP STORE · Tiendas',description:'Descubre las tiendas y catálogos de FIVIP.'}
export default async function Page({searchParams}:{searchParams:Promise<{seccion?:string}>}){
 const q=await searchParams,department=q.seccion&&departmentValid(q.seccion)?q.seccion:''
 const db=await createClient(),result=db?await db.rpc('fivip_store_public_catalog',{p_slug:null}):null
 const stores:PublicStore[]=result?.data?.stores??[]
 return <main className="min-h-dvh bg-[#faf9f7] p-4 text-stone-900 [color-scheme:light] sm:p-8"><div className="mx-auto max-w-6xl space-y-6">
 <header className="flex items-center justify-between gap-3 border-b border-stone-200 pb-5"><a href="/tienda" className="text-lg font-semibold tracking-[0.22em]">FIVIP <span className="font-normal">STORE</span></a><a className="text-sm text-[#8b692c]" href="/portal">FIVIP PRO →</a></header>
 <section className="rounded-2xl border border-stone-200 bg-white p-6 sm:p-10"><ShoppingBag className="text-[#8b692c]" size={38}/><h1 className="mt-3 text-3xl font-semibold sm:text-5xl">Encuentra tu estilo</h1><p className="mt-2 max-w-xl text-stone-600">Explora las tiendas, agrega productos al carrito y solicita tu pedido.</p><a href="/cliente/tienda" className="mt-4 inline-block rounded-lg border border-stone-300 px-4 py-2 text-sm font-bold text-[#8b692c]">Mis pedidos</a></section>
 <nav aria-label="Departamentos" className="grid grid-cols-3 gap-3">{Object.entries(storeDepartments).filter(([k])=>k!=='GENERAL').map(([k,v])=><a key={k} href={'/tienda?seccion='+k} className={'rounded-xl border p-4 text-center text-sm font-semibold sm:text-lg '+(department===k?'border-[#e9dfca] bg-[#eee4d3] text-stone-900':'border-stone-200 bg-white')}>{k==='HOMBRE'?'Hombres':k==='NINO'?'Niños':v}</a>)}</nav>
 <h2 className="text-xl font-bold">{department?'Tiendas · '+storeDepartments[department]:'Tiendas disponibles'}</h2>{result?.error||!result?<p role="alert">El catálogo no está disponible por el momento.</p>:!stores.length?<section className="rounded-2xl border border-stone-200 bg-white p-8 text-center"><Store className="mx-auto mb-3 text-[#8b692c]" size={36}/><h3 className="font-bold">Próximamente</h3><p className="mt-2 text-sm text-stone-600">Estamos preparando nuestros catálogos.</p></section>:<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{stores.map(s=>{const logo=storeImageUrl(supabaseUrl,s.logo_path);return <a href={'/tienda/'+s.slug+(department?'?seccion='+department:'')} key={s.slug} className="flex items-center gap-4 rounded-2xl border border-stone-200 bg-white p-5"><div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#f0efec]">{logo?<img src={logo} alt="" className="h-full w-full object-cover"/>:<Store className="text-[#8b692c]" size={30}/>}</div><div className="min-w-0 flex-1"><h3 className="font-bold">{s.name}</h3><p className="mt-1 text-sm text-stone-600 line-clamp-2">{s.description||'Ver catálogo'}</p></div><ArrowRight className="shrink-0 text-[#8b692c]" size={19}/></a>})}</div>}
 </div></main>
}
