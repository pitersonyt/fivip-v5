import type {Metadata} from 'next'
import Link from 'next/link'
import {Bell,ArrowRight,UserPlus,ShieldCheck} from 'lucide-react'
import {BrandLogo} from '@/components/brand-logo'
import PwaInstallGuide from '@/components/pwa-install-guide'
import PushToggle from '@/components/push-toggle'
import {createClient} from '@/lib/supabase/server'
export const dynamic='force-dynamic'
const url='https://fivip-pro-gestion.vercel.app/instalar'
const title='Instala FIVIP PRO gratis'
const description='Descarga e instala FIVIP PRO desde tu navegador. Activa las notificaciones para recibir tasas, remesas y encomiendas.'
export const metadata:Metadata={title:{absolute:title},description,openGraph:{title,description,url,type:'website',siteName:'FIVIP PRO',locale:'es_PE',images:[{url:'https://fivip-pro-gestion.vercel.app/portal/banner.png?v=2',width:1200,height:630}]},twitter:{card:'summary_large_image',title,description,images:['https://fivip-pro-gestion.vercel.app/portal/banner.png?v=2']}}
export default async function Page(){
 const db=await createClient(),auth=db?await db.auth.getUser():null
 const signedIn=Boolean(!auth?.error&&auth?.data.user?.email_confirmed_at)
 return <main className="min-h-dvh bg-[#101010] px-4 py-7 text-white"><div className="mx-auto max-w-xl space-y-5">
 <header className="flex items-center justify-between gap-3"><BrandLogo/><Link href="/portal" className="text-sm text-[#D4AF37]">Volver al portal</Link></header>
 <section className="pt-2 text-center"><img src="/fivip-app-v3-192.png" width={88} height={88} className="mx-auto mb-4 rounded-2xl" alt="Icono de FIVIP PRO"/><h1 className="text-3xl font-bold">Instala FIVIP PRO</h1><p className="mx-auto mt-2 max-w-md text-sm text-zinc-300">Remesas, encomiendas y FAZZIL TV en tu celular o computadora.</p></section>
 <PwaInstallGuide/>
 <section className="space-y-4 rounded-2xl border border-[#D4AF37]/40 bg-[#181818] p-5"><h2 className="flex items-center gap-2 text-lg font-bold"><Bell size={21} className="text-[#D4AF37]"/> Activa tus notificaciones</h2>
 <p className="text-sm text-zinc-300">Recibe las tasas actualizadas, avisos de remesas y novedades de tus encomiendas. Tú decides si las activas.</p>
 {signedIn?<><PushToggle/><p className="text-xs text-zinc-400">Si tienes la app instalada en iPhone, activa los avisos desde el icono de FIVIP PRO.</p><Link href="/login" className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#D4AF37] font-bold text-black">Abrir mi cuenta <ArrowRight size={18}/></Link></>:<><ol className="space-y-2 text-sm text-zinc-300"><li>1. Abre la app instalada e inicia sesión o crea tu cuenta.</li><li>2. Pulsa la campana de notificaciones y activa los avisos de este dispositivo.</li><li>3. Acepta el permiso del navegador y, si quieres, envía una notificación de prueba.</li></ol><div className="grid gap-2 sm:grid-cols-2"><Link href="/login" className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#D4AF37] font-bold text-black">Iniciar sesión <ArrowRight size={18}/></Link><Link href="/registro" className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[#D4AF37]/60 font-bold text-[#D4AF37]"><UserPlus size={18}/> Crear cuenta</Link></div></>}
 </section>
 <footer className="flex items-center justify-center gap-2 text-xs text-zinc-400"><ShieldCheck size={16} className="text-[#D4AF37]"/> FIVIP PRO · Instalación oficial desde esta web</footer>
 </div></main>
}
