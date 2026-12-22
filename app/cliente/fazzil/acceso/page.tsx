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
 if(id&&/^[0-9a-f-]{36}$/i.test(id)){
  const {data,error}=await db.rpc('fivip_fazzil_read_stock',{p_id:id})
  try{if(!error&&data)credentials=openAccount(data)}catch{}
 }
 return <main className="min-h-dvh bg-[#101010] p-4 text-white"><div className="mx-auto max-w-md space-y-4"><a className="text-[#D4AF37]" href="/cliente/fazzil">← Mis suscripciones</a><section className="space-y-3 rounded-xl border border-zinc-700 bg-[#181818] p-4"><h1 className="font-bold">Mi acceso FAZZIL TV</h1>{credentials?<><p className="text-xs text-zinc-400">Credenciales privadas. No las compartas.</p><div className="rounded-lg border border-zinc-700 p-3"><p className="text-xs text-zinc-400">Usuario</p><p className="break-all select-all">{credentials.username}</p></div><div className="rounded-lg border border-zinc-700 p-3"><p className="text-xs text-zinc-400">Contraseña</p><p className="break-all select-all">{credentials.password}</p></div><p className="text-sm text-zinc-300">FIVIP confirmará la fecha real de activación con el proveedor.</p></>:<p>Esta cuenta no está disponible o ya no tienes acceso.</p>}</section></div></main>
}
