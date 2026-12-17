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
 const {data:p,error}=await db.from('customer_profiles').select('full_name,country,whatsapp,document_country,document_type,document_number').eq('id',user.id).maybeSingle()
 return <main className="min-h-dvh bg-[#101010] p-4 text-white"><div className="mx-auto max-w-xl space-y-4"><header className="flex items-center justify-between"><BrandLogo/><a href="/cliente" className="rounded-lg border border-zinc-700 px-3 py-2">Volver al inicio</a></header><h1 className="text-xl font-bold text-[#D4AF37]">Mi cuenta</h1><p className="text-sm text-zinc-400">{user.email}</p>{error||!p?<p role="alert">No se pudo cargar tu perfil.</p>:<details className="rounded-xl border border-zinc-700 p-3"><summary className="cursor-pointer font-semibold text-[#D4AF37]">Editar datos personales</summary><div className="mt-3"><CustomerProfileForm fullName={p.full_name} country={p.country} whatsapp={p.whatsapp} documentCountry={p.document_country} documentType={p.document_type} documentNumber={p.document_number}/></div></details>}<SecureSignOut><button type="submit" className="rounded-xl border border-zinc-700 px-4 py-3">Cerrar sesión / cambiar cuenta</button></SecureSignOut></div></main>
}
