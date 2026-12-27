import {Store,ArrowRight,ShoppingBag} from 'lucide-react'
import {createClient} from '@/lib/supabase/server'
import {supabaseUrl} from '@/lib/supabase/config'
import {storeImageUrl,storeDepartments,departmentValid, type PublicStore} from '@/lib/store'
import {BrandLogo} from '@/components/brand-logo'
export const dynamic='force-dynamic'
export const metadata={title:'FIVIP STORE · Tiendas',description:'Descubre las tiendas y catálogos de FIVIP.'}
export default async function Page({searchParams}:{searchParams:Promise<{seccion?:string}>}){
 const q=await searchParams,department=q.seccion&&departmentValid(q.seccion)?q.seccion:''
 const db=await createClient(),result=db?await db.rpc('fivip_store_public_catalog',{p_slug:null}):null
 const stores:PublicStore[]=result?.data?.stores??[]
 return <main className="min-h-dvh bg-[#101010] p-4 text-white sm:p-8"><div className="mx-auto max-w-6xl space-y-6">
 <header className="flex justify-between gap-3"><BrandLogo/><a className="text-sm text-[#D4AF37]" href="/portal">FIVIP PRO →</a></header>
 <section className="rounded-3xl border border-[#D4AF37]/40 bg-gradient-to-br from-[#302718] to-[#171717] p-6 sm:p-10"><ShoppingBag className="text-[#D4AF37]" size={38}/><h1 className="mt-3 text-3xl font-bold sm:text-5xl">FIVIP STORE</h1><p className="mt-2 max-w-xl text-zinc-300">Explora las tiendas, agrega productos al carrito y solicita tu pedido.</p><a href="/cliente/tienda" className="mt-4 inline-block rounded-lg border border-[#D4AF37]/50 px-4 py-2 text-sm font-bold text-[#D4AF37]">Mis pedidos</a></section>
 <nav aria-label="Departamentos" className="grid grid-cols-3 gap-3">{Object.entries(storeDepartments).filter(([k])=>k!=='GENERAL').map(([k,v])=><a key={k} href={'/tienda?seccion='+k} className={'rounded-2xl border p-5 text-center text-lg font-bold '+(department===k?'border-[#D4AF37] bg-[#292216] text-[#D4AF37]':'border-zinc-700 bg-[#181818]')}>{v}</a>)}</nav>
 <h2 className="text-xl font-bold">{department?'Tiendas · '+storeDepartments[department]:'Tiendas disponibles'}</h2>{result?.error||!result?<p role="alert">El catálogo no está disponible por el momento.</p>:!stores.length?<section className="rounded-2xl border border-zinc-700 bg-[#181818] p-8 text-center"><Store className="mx-auto mb-3 text-[#D4AF37]" size={36}/><h3 className="font-bold">Próximamente</h3><p className="mt-2 text-sm text-zinc-400">Estamos preparando nuestros catálogos.</p></section>:<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{stores.map(s=>{const logo=storeImageUrl(supabaseUrl,s.logo_path);return <a href={'/tienda/'+s.slug+(department?'?seccion='+department:'')} key={s.slug} className="flex items-center gap-4 rounded-2xl border border-zinc-700 bg-[#181818] p-5"><div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#292216]">{logo?<img src={logo} alt="" className="h-full w-full object-cover"/>:<Store className="text-[#D4AF37]" size={30}/>}</div><div className="min-w-0 flex-1"><h3 className="font-bold">{s.name}</h3><p className="mt-1 text-sm text-zinc-400 line-clamp-2">{s.description||'Ver catálogo'}</p></div><ArrowRight className="shrink-0 text-[#D4AF37]" size={19}/></a>})}</div>}
 </div></main>
}
