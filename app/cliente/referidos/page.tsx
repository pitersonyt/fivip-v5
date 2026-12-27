import {redirect} from 'next/navigation'
import {createClient} from '@/lib/supabase/server'
import {isCustomer} from '@/lib/customer-access'
export const dynamic='force-dynamic'
export default async function Page(){
 const db=await createClient();if(!db||!(await isCustomer(db)))redirect('/login')
 const {data,error}=await db.rpc('fivip_my_referral')
 const link=data?.code?'https://fivip-pro-gestion.vercel.app/registro?ref='+encodeURIComponent(data.code):null
 return <main className="min-h-dvh bg-[#101010] p-4 text-white"><div className="mx-auto max-w-md space-y-4"><a href="/cliente" className="text-[#D4AF37]">← Inicio</a><h1 className="text-2xl font-bold">Invita a tus amigos</h1>{error||!link?<p>No se pudo generar tu enlace.</p>:<section className="space-y-4 rounded-xl border border-zinc-700 bg-[#181818] p-4"><p>Comparte tu enlace personal para que tus amigos se registren.</p><p className="break-all rounded-lg bg-zinc-800 p-3 text-sm">{link}</p><a className="block rounded-lg bg-[#D4AF37] p-3 text-center font-bold text-black" href={'https://wa.me/?text='+encodeURIComponent('¡Únete a FIVIP PRO! '+link)} target="_blank" rel="noopener noreferrer">Compartir por WhatsApp</a><div className="grid grid-cols-2 gap-2"><p>Registrados <strong className="block text-2xl">{data.registered}</strong></p><p>Con remesa completada <strong className="block text-2xl">{data.completed}</strong></p></div><p className="text-xs text-zinc-400">Por ahora registramos tus invitaciones. No hay recompensas ni pagos automáticos configurados.</p></section>}</div></main>
}
