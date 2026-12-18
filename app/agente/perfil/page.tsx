import {redirect} from 'next/navigation'
import {ArrowLeft,UserCircle,LogOut} from 'lucide-react'
import {createClient} from '@/lib/supabase/server'
import {BrandLogo} from '@/components/brand-logo'
import {SecureSignOut} from '@/components/secure-sign-out'
import {SubmitButton} from '@/components/ui/submit-button'
import {BeneficiaryAgenda,type SavedBeneficiary} from '@/components/agent-beneficiaries'
import type {Channel} from '@/components/agent-remittance-form'
const field='mt-1 w-full rounded-xl border border-zinc-700 bg-[#101010] p-3 text-white'
const countries=[['PE','Perú'],['VE','Venezuela'],['CL','Chile'],['CO','Colombia'],['AR','Argentina'],['EC','Ecuador'],['MX','México'],['US','Estados Unidos'],['ES','España'],['PA','Panamá'],['CR','Costa Rica'],['BR','Brasil'],['UY','Uruguay'],['BO','Bolivia'],['DO','República Dominicana'],['OTHER','Otro']]
async function access(){
 const db=await createClient();if(!db)throw Error('Servicio no disponible')
 const {data:{user}}=await db.auth.getUser();if(!user)redirect('/login')
 const {data,error}=await db.rpc('fivip_my_agent_access')
 const agent=data?.[0];if(error||!agent||agent.agent_status!=='active')redirect('/agente')
 return {db,user,agent}
}
async function save(form:FormData){
 'use server'
 const {db}=await access()
 const v=(name:string)=>String(form.get(name)??'').trim()
 const country=v('country')==='OTHER'?v('other_country').toUpperCase():v('country')
 if(!/^[A-Z]{2}$/.test(country)||!/^\+[1-9][0-9]{6,14}$/.test(v('whatsapp')))redirect('/agente/perfil?resultado=invalido')
 const {error}=await db.rpc('fivip_save_my_agent_profile',{p_name:v('full_name'),p_country:country,p_whatsapp:v('whatsapp'),p_doc_type:v('document_type'),p_doc_number:v('document_number')})
 redirect('/agente/perfil?resultado='+(error?'error':'guardado'))
}
export default async function Page({searchParams}:{searchParams:Promise<{resultado?:string}>}){
 const {db,user,agent}=await access();const {resultado}=await searchParams
 const [p,b,c]=await Promise.all([
 db.from('fivip_agent_profiles').select('full_name,country,whatsapp,document_type,document_number').eq('agent_id',agent.agent_id).maybeSingle(),
 db.from('fivip_agent_beneficiaries').select('id,destination_id,alias,holder,method,fields').eq('agent_id',agent.agent_id).order('updated_at',{ascending:false}),
 db.rpc('fivip_agent_international_channels')])
 const profile=p.data,known=countries.some(([v])=>v===profile?.country)
 return <main className="fivip-responsive min-h-dvh bg-[#101010] p-4 text-white sm:p-8"><div className="mx-auto max-w-2xl space-y-5">
 <header className="flex items-center justify-between gap-3"><BrandLogo/><a href="/agente" className="flex items-center gap-2 text-sm text-[#D4AF37]"><ArrowLeft size={18}/>Inicio</a></header>
 <h1 className="text-2xl font-bold text-[#D4AF37]">Mi perfil</h1>
 <section className="flex items-center gap-3 rounded-xl border border-zinc-700 bg-[#181818] p-4"><UserCircle size={42} className="shrink-0 text-[#D4AF37]"/><div className="min-w-0"><p className="font-bold">{agent.display_name}</p><p className="break-all text-sm text-zinc-400">{user.email}</p><p className="text-sm text-green-400">Agente activo · Comisión general {agent.commission_pct??'—'}%</p></div></section>
 {resultado&&<p role="status" className="rounded-xl border border-zinc-700 p-3 text-sm">{resultado==='guardado'?'Perfil actualizado correctamente.':resultado==='invalido'?'Revisa el país y el número de WhatsApp internacional.':'No se pudo guardar el perfil. Revisa tus datos.'}</p>}
 {p.error?<p role="alert" className="text-amber-300">No se pudo cargar el perfil.</p>:<details open={!profile} className="rounded-xl border border-zinc-700 bg-[#181818] p-4"><summary className="cursor-pointer font-bold text-[#D4AF37]">Datos personales y de contacto</summary><form action={save} className="mt-4 space-y-3">
 <label className="block text-sm">Nombre completo<input name="full_name" className={field} required minLength={3} maxLength={150} defaultValue={profile?.full_name??agent.display_name}/></label>
 <label className="block text-sm">País de residencia<select name="country" required className={field} defaultValue={profile?.country?(known?profile.country:'OTHER'):''}><option value="">Seleccionar país</option>{countries.map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>
 <label className="block text-sm">Si elegiste Otro, código del país (2 letras)<input name="other_country" className={field} maxLength={2} pattern="[A-Za-z]{2}" defaultValue={profile&&!known?profile.country:''} placeholder="Ej. IT"/></label>
 <label className="block text-sm">WhatsApp internacional<input name="whatsapp" className={field} type="tel" required pattern="[+][1-9][0-9]{6,14}" defaultValue={profile?.whatsapp??''} placeholder="+519XXXXXXXX"/></label>
 <label className="block text-sm">Tipo de documento<input name="document_type" className={field} required minLength={2} maxLength={30} defaultValue={profile?.document_type??''} placeholder="DNI, cédula, pasaporte..."/></label>
 <label className="block text-sm">Número de documento<input name="document_number" className={field} required minLength={3} maxLength={40} defaultValue={profile?.document_number??''}/></label>
 <p className="text-xs text-zinc-400">El correo de acceso, el nombre comercial y la comisión asignada no cambian desde este formulario.</p>
 <SubmitButton label="Guardar perfil" pendingLabel="Guardando..." className="w-full rounded-xl bg-[#D4AF37] p-3 font-bold text-black"/>
 </form></details>}
 {b.error||c.error?<p role="alert" className="text-amber-300">No se pudo cargar la agenda de beneficiarios.</p>:<BeneficiaryAgenda channels={(c.data??[]) as Channel[]} initial={(b.data??[]) as SavedBeneficiary[]}/>}
 <SecureSignOut><button type="submit" className="flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-700 p-3 text-sm"><LogOut size={18}/>Cerrar sesión</button></SecureSignOut>
 </div></main>
}
