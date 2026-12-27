import Link from 'next/link'
import { BrandLogo } from '@/components/brand-logo'
import { ShieldCheck, ArrowRight, UserPlus, ArrowLeftRight, Package, Wallet, Download } from 'lucide-react'

const portalUrl = 'https://fivip-pro-gestion.vercel.app/portal'
const bannerUrl = portalUrl + '/banner.png?v=2'
const title = 'FIVIP PRO V6 · Acceso global'
const description = 'Remesas, encomiendas y servicios. Una sola cuenta para clientes, agentes y administradores.'
export const metadata = {
 title: { absolute: title },
 description,
 openGraph: { type:'website',locale:'es_PE',siteName:'FIVIP PRO',title,description,url:portalUrl,images:[{url:bannerUrl,width:1200,height:630,type:'image/png',alt:'FIVIP PRO V6 · Acceso global'}] },
 twitter: { card:'summary_large_image',title,description,images:[bannerUrl] },
}
export default function Portal(){
 return <main className="min-h-dvh bg-[#101010] px-4 py-8 text-white">
  <div className="mx-auto flex min-h-[80dvh] max-w-3xl flex-col justify-center gap-6">
   <div className="flex justify-center"><BrandLogo/></div>
   <section className="relative overflow-hidden rounded-3xl border border-[#D4AF37]/40 bg-gradient-to-br from-[#302718] via-[#181818] to-[#101010] p-7 text-center shadow-2xl sm:p-12">
    <p className="text-xs font-bold tracking-[0.25em] text-[#D4AF37]">CORPORATIVO FIVIP SAC</p>
    <h1 className="mt-4 text-3xl font-bold sm:text-5xl">Bienvenido a FIVIP PRO</h1>
    <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-zinc-300 sm:text-base">Todos tus servicios en una sola aplicación.</p>
    <div className="my-7 grid grid-cols-3 gap-2 text-xs text-zinc-300 sm:text-sm">
     <div className="rounded-xl border border-zinc-700 p-3"><ArrowLeftRight className="mx-auto mb-2 text-[#D4AF37]"/>Remesas</div>
     <div className="rounded-xl border border-zinc-700 p-3"><Package className="mx-auto mb-2 text-[#D4AF37]"/>Encomiendas</div>
     <div className="rounded-xl border border-zinc-700 p-3"><Wallet className="mx-auto mb-2 text-[#D4AF37]"/>Servicios</div>
    </div>
    <div className="mx-auto grid max-w-md gap-3">
     <Link href="/instalar" className="flex min-h-14 items-center justify-center gap-3 rounded-xl bg-[#D4AF37] p-4 font-bold text-[#101010]"><Download size={21}/> Instalar aplicación · Gratis</Link>
     <Link href="/login" className="flex min-h-14 items-center justify-center gap-3 rounded-xl border border-[#D4AF37]/60 p-4 font-bold text-[#D4AF37]">Iniciar sesión <ArrowRight size={20}/></Link>
     <Link href="/tienda" className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-zinc-700 p-3 text-sm font-semibold text-[#D4AF37]">Ver FIVIP STORE</Link>
     <Link href="/registro" className="flex min-h-14 items-center justify-center gap-3 rounded-xl border border-[#D4AF37]/60 p-4 font-bold text-[#D4AF37]"><UserPlus size={20}/> Crear mi cuenta</Link>
    </div>
    <p className="mt-5 text-xs text-zinc-400">Clientes · Agentes · Administradores</p>
    <p className="mt-2 text-xs text-zinc-400">El sistema reconoce automáticamente tu perfil autorizado.</p>
   </section>
   <footer className="flex items-center justify-center gap-2 text-xs tracking-wide text-zinc-400"><ShieldCheck size={16} className="text-[#D4AF37]"/> FIVIP PRO V6 · Acceso seguro</footer>
  </div>
 </main>
}
