import Link from 'next/link'
import { BrandLogo } from '@/components/brand-logo'
import { ShieldCheck, Users, ArrowRight, LockKeyhole } from 'lucide-react'

const portalUrl = 'https://fivip-pro-gestion.vercel.app/portal'
const bannerUrl = portalUrl + '/banner.png'
const title = 'FIVIP PRO V6 · Agentes y Administradores'
const description = 'Portal oficial de gestión FIVIP PRO. Remesas, comisiones y operaciones.'
export const metadata = {
 title: { absolute: title },
 description,
 openGraph: { type: 'website', locale: 'es_PE', siteName: 'FIVIP PRO', title, description, url: portalUrl, images: [{url: bannerUrl, width: 1200, height: 630, type: 'image/png', alt: 'FIVIP PRO V6 · Portal de agentes y administradores'}] },
 twitter: { card: 'summary_large_image', title, description, images: [bannerUrl] },
}

export default function PrivatePortal(){
 return <main className="min-h-dvh bg-[#101010] px-4 py-8 text-white">
  <div className="mx-auto flex min-h-[80dvh] max-w-3xl flex-col justify-center gap-6">
   <div className="flex justify-center"><BrandLogo/></div>
   <section className="relative overflow-hidden rounded-3xl border border-[#D4AF37]/40 bg-gradient-to-br from-[#302718] via-[#181818] to-[#101010] p-7 text-center shadow-2xl sm:p-12">
    <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full border border-[#D4AF37]/40 text-[#D4AF37]"><LockKeyhole size={30}/></div>
    <p className="text-xs font-bold tracking-[0.25em] text-[#D4AF37]">CORPORATIVO FIVIP SAC</p>
    <h1 className="mt-3 text-3xl font-bold sm:text-5xl">Portal de gestión</h1>
    <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-zinc-300 sm:text-base">Tu espacio privado para gestionar remesas, comisiones y operaciones FIVIP PRO.</p>
    <div className="mt-8 grid gap-4 sm:grid-cols-2">
     <Link href="/login" className="group flex min-h-40 flex-col items-start gap-3 rounded-2xl border border-[#D4AF37]/40 bg-[#D4AF37] p-5 text-left text-[#101010]"><Users size={28}/><span className="text-xl font-bold">Agentes</span><span className="text-sm">Remesas y billetera</span><span className="mt-auto flex w-full items-center justify-between text-sm font-bold">Ingresar <ArrowRight size={18}/></span></Link>
     <Link href="/login" className="group flex min-h-40 flex-col items-start gap-3 rounded-2xl border border-[#D4AF37]/50 bg-[#181818] p-5 text-left"><ShieldCheck size={28} className="text-[#D4AF37]"/><span className="text-xl font-bold text-[#D4AF37]">Administradores</span><span className="text-sm text-zinc-300">Control y gestión de operaciones</span><span className="mt-auto flex w-full items-center justify-between text-sm font-bold text-[#D4AF37]">Ingresar <ArrowRight size={18}/></span></Link>
    </div>
    <p className="mt-6 text-xs text-zinc-400">Usa tu cuenta autorizada. El sistema identifica automáticamente tu perfil.</p>
   </section>
   <footer className="text-center text-xs tracking-wide text-zinc-500">FIVIP PRO V6 · Acceso seguro</footer>
  </div>
 </main>
}
