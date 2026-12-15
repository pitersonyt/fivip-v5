import {redirect} from 'next/navigation'
import {createClient} from '@/lib/supabase/server'
import {BrandLogo} from '@/components/brand-logo'
import NotificationBell from '@/components/notification-bell'
export default async function Layout({children}:{children:React.ReactNode}){
 const db=await createClient();if(!db)throw Error('Servicio no disponible')
 const {data:{user}}=await db.auth.getUser();if(!user)redirect('/login')
 const access=await db.rpc('fivip_can_manage_company',{p_company_id:'4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'})
 if(access.error||access.data!==true)redirect('/empresa')
 return <main className="fivip-responsive dark min-h-dvh bg-[#101010] text-white"><header className="border-b border-zinc-800 bg-[#181818] print:hidden"><div className="mx-auto max-w-7xl grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 py-3 sm:flex sm:flex-wrap sm:justify-between sm:p-4"><BrandLogo/><nav aria-label="Navegación de remesas" className="order-3 col-span-2 grid grid-cols-3 gap-2 text-center text-xs font-medium text-[#D4AF37] sm:order-none sm:flex sm:flex-wrap sm:gap-3 sm:text-sm [&>a]:flex [&>a]:min-h-11 [&>a]:items-center [&>a]:justify-center [&>a]:rounded-lg [&>a]:border [&>a]:border-zinc-700 [&>a]:px-2"><a href="/empresa/remesas">← Remesas</a><a href="/empresa/remesas/nueva">Nueva remesa</a><a href="/empresa/remesas/historial">Historial</a><a href="/empresa/remesas/solicitudes">Solicitudes</a></nav><NotificationBell/></div></header><div className="mx-auto max-w-7xl min-w-0 px-3 py-4 sm:p-6">{children}</div></main>
}
