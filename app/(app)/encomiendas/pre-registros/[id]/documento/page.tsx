import {notFound} from 'next/navigation'
import Link from 'next/link'
import {createClient} from '@/lib/supabase/server'
import {isUuid} from '@/lib/encomiendas-data'
import {SenderDocumentAdmin} from '@/components/encomiendas/sender-document-admin'
export const dynamic='force-dynamic'
export const metadata={title:'Documento del remitente',robots:{index:false,follow:false}}
export default async function Page({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{guest?:string;saved?:string}>}){
 const {id}=await params,query=await searchParams,guest=query.guest==='1'
 if(!isUuid(id))notFound()
 const db=await createClient()
 if(!db)notFound()
 const {data,error}=await db.rpc('fivip_prereg_document_admin',{p_id:id,p_guest:guest,p_read:false})
 if(error||!data)notFound()
 return <main className="mx-auto grid max-w-xl gap-4">
 <Link className="text-sm text-[#D4AF37]" href="/encomiendas/pre-registros">← Pre-registros</Link>
 <div className="rounded-xl border border-border bg-card p-4"><h1 className="text-xl font-bold">Documento del remitente</h1><p className="mt-2 text-sm">{data.name} · {data.reference}</p><p className="mt-2 text-sm text-muted-foreground">{data.present?'Ambas caras registradas.':'Pendiente de fotos; puedes completarlas en almacén.'}</p></div>
 {query.saved==='1'&&<p role="status" className="text-sm text-green-400">Documento guardado correctamente.</p>}
 {data.present&&<a className="rounded-lg bg-[#D4AF37] p-3 text-center font-bold text-black" href={'/api/encomiendas/documento-remitente?id='+id+(guest?'&guest=1':'')} target="_blank" rel="noreferrer">Abrir PDF A4 / Imprimir</a>}
 <SenderDocumentAdmin id={id} guest={guest} present={data.present}/>
 </main>
}
