import type { Metadata } from 'next'
import { BrandLogo } from '@/components/brand-logo'
import { GuestCancel } from '@/components/encomiendas/guest-cancel'
import { PreregistroForm } from '@/components/encomiendas/preregistro-form'
import type { ZoomAgencyOption } from '@/components/encomiendas/party-fields'
import { createClient } from '@/lib/supabase/server'

export const dynamic='force-dynamic'
export const metadata:Metadata={
 title:'Pre-registro de encomiendas Perú a Venezuela',
 description:'Registra los datos de tu encomienda FIVIP sin crear una cuenta.',
 robots:{index:false,follow:false},
 openGraph:{title:'Pre-registro de encomiendas | FIVIP PRO',description:'Completa tus datos y declara tu mercancía. Sin necesidad de crear una cuenta.',url:'https://fivip-pro-gestion.vercel.app/pre-registro',images:['https://fivip-pro-gestion.vercel.app/social-card.png?v=3']},
}

export default async function Page(){
 const db=await createClient()
 const key=process.env.FIVIP_GUEST_INTAKE_KEY
 let agencies:ZoomAgencyOption[]=[]
 let failed=true
 if(db&&key){
   const {data,error}=await db.rpc('fivip_guest_intake',{p_key:key,p_payload:null,p_ip_hash:null})
   if(!error&&Array.isArray(data)&&data.length){agencies=data as ZoomAgencyOption[];failed=false}
 }
 return <main className="dark min-h-dvh bg-[#101010] px-4 py-6 text-white sm:py-10">
   <div className="mx-auto grid max-w-3xl gap-5">
     <div className="flex items-center justify-between gap-3"><BrandLogo/><a href="/portal" className="text-sm text-[#D4AF37]">Inicio FIVIP</a></div>
     <header className="rounded-2xl border border-[#D4AF37]/40 bg-[#201c13] p-5">
       <p className="text-sm font-semibold text-[#D4AF37]">PERÚ → VENEZUELA</p>
       <h1 className="mt-2 text-2xl font-bold sm:text-3xl">Pre-registro de encomienda</h1>
       <p className="mt-2 text-sm text-zinc-300">Completa tus datos, selecciona la oficina ZOOM de destino y declara el contenido de tu envío. No necesitas una cuenta.</p>
       <p className="mt-3 text-xs text-zinc-400">Tu pre-registro tiene vigencia de 7 días. Máximo 3 pre-registros activos por cliente. Este formulario no confirma la recepción del paquete ni genera un cobro. La entrega a domicilio está disponible solo para usuarios Premium de FIVIP.</p>
     </header>
     {failed?<div role="alert" className="rounded-xl border border-red-500/40 p-4 text-sm">No pudimos cargar las agencias. <a className="underline" href="/pre-registro">Volver a intentar</a>.</div>:<><PreregistroForm guest disabled={false} agencies={agencies}/><GuestCancel/></>}
   </div>
 </main>
}
