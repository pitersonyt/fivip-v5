import {redirect} from 'next/navigation'
import {createClient} from '@/lib/supabase/server'
import {isCustomer} from '@/lib/customer-access'
import {openAccount} from '@/lib/fazzil-crypto'
export const dynamic='force-dynamic'
export default async function Page({searchParams}:{searchParams:Promise<{id?:string}>}){
 const db=await createClient()
 if(!db||!(await isCustomer(db)))redirect('/login')
 const {id}=await searchParams
 let credentials:{username:string;password:string}|null=null
 let plan:string|null=null
 if(id&&/^[0-9a-f-]{36}$/i.test(id)){
  const [{data,error},req]=await Promise.all([db.rpc('fivip_fazzil_read_stock',{p_id:id}),db.from('fazzil_requests').select('plan').eq('id',id).maybeSingle()])
  plan=req.data?.plan??null
  try{if(!error&&data)credentials=openAccount(data)}catch{}
 }
 const stella=plan==='MULTI'||plan==='UPGRADE'
 return <main className="min-h-dvh bg-[#101010] p-4 text-white"><div className="mx-auto max-w-md space-y-4"><a className="text-[#D4AF37]" href="/cliente/fazzil">← Mis suscripciones</a><section className="space-y-3 rounded-xl border border-zinc-700 bg-[#181818] p-4"><h1 className="font-bold">Mi acceso FAZZIL TV</h1>{credentials?<><p className="text-xs text-zinc-400">Credenciales privadas. No las compartas.</p><div className="rounded-lg border border-zinc-700 p-3"><p className="text-xs text-zinc-400">Usuario</p><p className="break-all select-all">{credentials.username}</p></div><div className="rounded-lg border border-zinc-700 p-3"><p className="text-xs text-zinc-400">Contraseña</p><p className="break-all select-all">{credentials.password}</p></div><p className="text-sm text-zinc-300">FIVIP confirmará la fecha real de activación con el proveedor.</p>
 <section className="space-y-3 border-t border-zinc-700 pt-4"><h2 className="text-lg font-bold text-[#D4AF37]">Cómo instalar e ingresar</h2>
 <p className="text-sm">Tu aplicación: <strong>{stella?'Stella TV':'Oleada TV'}</strong></p>
 <ol className="list-decimal space-y-2 pl-5 text-sm"><li>En Android TV o TV Box, abre la aplicación Downloader e introduce el código <strong>{stella?'6277541':'7548486'}</strong>. Instala solo desde los enlaces autorizados por FIVIP.</li><li>En tu celular Android, {stella?<a className="text-[#D4AF37] underline" href="https://bit.ly/4bg5tgE" target="_blank" rel="noopener noreferrer">abre el enlace de Stella TV</a>:<a className="text-[#D4AF37] underline" href="https://aftv.news/4221609" target="_blank" rel="noopener noreferrer">abre el enlace de Oleada TV</a>} y sigue las instrucciones.</li><li>Abre la app, selecciona iniciar sesión e introduce exactamente el usuario y la contraseña de arriba. No crees una cuenta nueva.</li><li>Busca la programación de tu país y disfruta tu plan.</li></ol>
 {!stella&&<a className="block rounded-lg border border-[#D4AF37]/50 p-3 text-center text-[#D4AF37]" href="https://www.oleada-tv.online/" target="_blank" rel="noopener noreferrer">Acceder desde navegador</a>}
 <a href="https://wa.me/51903471428" target="_blank" rel="noopener noreferrer" className="block rounded-lg border border-zinc-700 p-3 text-center text-sm">Ayuda con iPhone, Smart TV, Roku o instalación</a></section></>:<p>Esta cuenta no está disponible o ya no tienes acceso.</p>}</section></div></main>
}
