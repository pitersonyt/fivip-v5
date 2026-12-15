import {redirect} from 'next/navigation'
import {createClient} from '@/lib/supabase/server'
import {BrandLogo} from '@/components/brand-logo'
import NotificationBell from '@/components/notification-bell'
export default async function Layout({children}:{children:React.ReactNode}){
 const db=await createClient();if(!db)throw Error('Servicio no disponible')
 const {data:{user}}=await db.auth.getUser();if(!user)redirect('/login')
 const access=await db.rpc('fivip_can_manage_company',{p_company_id:'4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'})
 if(access.error||access.data!==true)redirect('/empresa')
 return <main className="dark min-h-dvh bg-[#101010] text-white"><header className="border-b border-zinc-800 bg-[#181818] print:hidden"><div className="mx-auto max-w-7xl flex flex-wrap items-center gap-3 p-4 justify-between"><BrandLogo/><nav className="flex flex-wrap gap-3 text-sm text-[#D4AF37]"><a href="/empresa/remesas">← Remesas</a><a href="/empresa/remesas/nueva">Nueva remesa</a><a href="/empresa/remesas/historial">Historial</a></nav><NotificationBell/></div></header><div className="mx-auto max-w-7xl p-4 sm:p-6">{children}</div></main>
}
