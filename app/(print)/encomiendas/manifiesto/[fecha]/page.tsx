import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { PrintToolbar } from '@/components/encomiendas/print-toolbar'
import { ManifestDoc } from '@/components/encomiendas/documents'
import { createClient } from '@/lib/supabase/server'
import { demoDoorManifest } from '@/lib/encomiendas-document-preview'
import { getManifest } from '@/lib/encomiendas-data'

export const metadata: Metadata = { title: 'Manifiesto de carga', robots: { index: false } }

export default async function Page({ params }: PageProps<'/encomiendas/manifiesto/[fecha]'>) {
  const { fecha } = await params
  const example=fecha==='ejemplo-puerta'
  if (example) {
    const db=await createClient()
    if(!db) notFound()
    const {data:{user}}=await db.auth.getUser()
    if(!user) notFound()
    const [role,access]=await Promise.all([db.rpc('fivip_is_super_admin'),db.rpc('fivip_can_manage_company',{p_company_id:'4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'})])
    if(role.error||role.data!==true||access.error||access.data!==true) notFound()
  } else if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) notFound()
  const { data, error } = example?{data:demoDoorManifest(),error:null}:await getManifest(fecha)
  if (error || data.rows.length === 0) notFound()
  if(!example&&data.dispatchBlocked?.length)return <main className="mx-auto max-w-lg space-y-3 p-6"><h1 className="text-xl font-bold text-red-400">Manifiesto bloqueado</h1><p>Registra el pago completo o retira de esta salida las encomiendas pendientes. No se permite despachar a crédito.</p><p className="break-words text-sm">{data.dispatchBlocked.join(', ')}</p><a className="text-[#D4AF37] underline" href={'/empresa/encomiendas/almacen?salida='+fecha}>Volver al almacén</a></main>

  return (
    <>
      <style>{`
        @page { size:A4 landscape; margin:7mm; }
        .manifest-paper { width:297mm; min-height:210mm; box-sizing:border-box; padding:7mm; font-family:Arial,Helvetica,sans-serif; }
        .manifest-table { overflow-wrap:anywhere; }
        @media print {
          .manifest-paper { width:100%; min-height:0; margin:0; padding:0; print-color-adjust:exact; }
          .manifest-table thead { display:table-header-group; }
          .manifest-table tfoot { display:table-row-group; }
          .manifest-table tr { break-inside:avoid; page-break-inside:avoid; }
        }
      `}</style>
      <PrintToolbar backHref={example?'/encomiendas/manifiestos':`/encomiendas/manifiestos?fecha=${fecha}`} />
      <main className="overflow-x-auto px-4 print:overflow-visible print:px-0">
        <ManifestDoc manifest={data} example={example} />
      </main>
    </>
  )
}
