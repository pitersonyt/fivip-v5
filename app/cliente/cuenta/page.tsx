import {UserCircle,LogOut,Pencil,ArrowLeft} from 'lucide-react'
import {redirect} from 'next/navigation'
import {BrandLogo} from '@/components/brand-logo'
import {createClient} from '@/lib/supabase/server'
import {isCustomer} from '@/lib/customer-access'
import {CustomerProfileForm} from '@/components/cliente/profile-form'
import {SecureSignOut} from '@/components/secure-sign-out'
export const dynamic='force-dynamic'
export default async function AccountPage(){
 const db=await createClient()
 if(!db||!(await isCustomer(db)))redirect('/login')
 const {data:{user}}=await db.auth.getUser()
 if(!user)redirect('/login')
 const {data:p,error}=await db.from('customer_profiles').select('full_name,country,whatsapp,document_country,document_type,document_number,shipping_address').eq('id',user.id).maybeSingle()
 return <main className="min-h-dvh bg-[#101010] px-4 pt-5 pb-32 text-white"><div className="mx-auto max-w-xl space-y-4">
 <header className="flex flex-wrap items-center justify-between gap-3"><BrandLogo/><a href="/cliente" className="flex min-h-11 items-center gap-2 rounded-lg border border-zinc-700 px-3 py-2 text-sm"><ArrowLeft size={18}/> Inicio</a></header>
 <h1 className="text-xl font-bold text-[#D4AF37]">Mi cuenta</h1>
 <section className="flex items-center gap-3 rounded-xl border border-zinc-700 bg-[#181818] p-4"><UserCircle size={36} className="shrink-0 text-[#D4AF37]"/><div className="min-w-0"><p className="break-words font-bold">{p?.full_name??'Cliente FIVIP'}</p><p className="break-all text-sm text-zinc-400">{user.email}</p></div></section>
 <section className="rounded-xl border border-zinc-700 bg-[#181818] p-4"><SecureSignOut><button type="submit" className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-red-500/60 bg-red-950/40 px-4 py-3 font-bold text-red-300"><LogOut size={20}/> Cerrar sesión / Cambiar cuenta</button></SecureSignOut></section>
 {error||!p?<p role="alert">No se pudo cargar tu perfil.</p>:<details className="rounded-xl border border-zinc-700 bg-[#181818] p-4"><summary className="cursor-pointer font-semibold text-[#D4AF37]"><Pencil size={16} className="mr-2 inline"/> Editar datos personales</summary><p className="mt-2 text-xs text-zinc-400">Cambiar nombre, documento, país, celular o dirección para encomiendas.</p><div className="mt-3"><CustomerProfileForm fullName={p.full_name} country={p.country} whatsapp={p.whatsapp} documentCountry={p.document_country} documentType={p.document_type} documentNumber={p.document_number} shippingAddress={p.shipping_address}/></div></details>}
 <a href="/cliente/membresia" className="flex min-h-12 items-center justify-between rounded-xl border border-zinc-700 bg-[#181818] p-4">Mi membresía y beneficios <span className="text-[#D4AF37]">→</span></a>
 <a href="/cliente/solicitudes" className="flex min-h-12 items-center justify-between rounded-xl border border-zinc-700 bg-[#181818] p-4">Mis remesas y comprobantes <span className="text-[#D4AF37]">→</span></a>
 </div></main>
}
