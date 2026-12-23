import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { ServiceReceiptDraft, demoReceipt } from '@/components/encomiendas/service-receipt-draft'
import { PrintToolbar } from '@/components/encomiendas/print-toolbar'
import { GuidesDoc } from '@/components/encomiendas/documents'
import { DeclarationDoc } from '@/components/encomiendas/official-declaration'
import { LabelDoc } from '@/components/encomiendas/official-label'
import './official.css'
import { demoDoorDeclaration } from '@/lib/encomiendas-document-preview'
import { getShipmentDocument, isUuid, type ShipmentDocument } from '@/lib/encomiendas-data'

const DOCS = {
  declaracion: { label: 'Declaración Jurada', preview: 'Vista previa Declaración Jurada', Component: DeclarationDoc },
  etiqueta: { label: 'Etiqueta + Control', preview: 'Etiqueta + Control · A4 horizontal', Component: LabelDoc },
  comprobante: { label: 'Comprobante (borrador)', preview: 'Vista previa privada del comprobante', Component: ServiceReceiptDraft },
  guias: { label: 'Guías ZOOM', preview: 'Vista previa Guías ZOOM', Component: GuidesDoc },
} as const

type DocKey = keyof typeof DOCS
const isDoc = (d: string): d is DocKey => d in DOCS

export async function generateMetadata({ params }: PageProps<'/encomiendas/documentos/[id]/[doc]'>): Promise<Metadata> {
  const { doc } = await params
  return { title: isDoc(doc) ? DOCS[doc].label : 'Documento', robots: { index: false } }
}

export default async function Page({ params, searchParams }: PageProps<'/encomiendas/documentos/[id]/[doc]'>) {
  const { id, doc } = await params
  if (!isDoc(doc)) notFound()
  const doorExample = id === 'ejemplo-puerta' && (doc === 'declaracion' || doc === 'etiqueta' || doc === 'comprobante')
  const db=await createClient()
  if(!db)notFound()
  const {data:{user}}=await db.auth.getUser()
  if(!user)notFound()
  const [role,access,agent]=await Promise.all([db.rpc('fivip_is_super_admin'),db.rpc('fivip_can_manage_company',{p_company_id:'4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'}),db.rpc('fivip_my_agent_access')])
  const admin=role.data===true&&access.data===true&&!role.error&&!access.error
  const activeAgent=!agent.error&&agent.data?.[0]?.agent_status==='active'
  const example=doc==='comprobante'&&id==='ejemplo'
  if((example||doorExample)&&!admin)notFound()
  if(!admin&&!activeAgent)notFound()
  let data:ShipmentDocument|null
  if(admin)data=doorExample?demoDoorDeclaration():example?demoReceipt():await getShipmentDocument(id)
  else{
    if(!isUuid(id))notFound()
    const result=await db.rpc('fivip_agent_shipment_document',{p_id:id})
    data=result.error?null:result.data as ShipmentDocument|null
  }
  if (!data) notFound()
  const query = await searchParams
  const currency = query.moneda === 'USD' || (query.moneda !== 'PEN' && data.shipment.importe_cobro_pen == null && data.shipment.importe_cobro_usd != null) ? 'USD' : 'PEN'

  const { Component, preview } = DOCS[doc]
  return (
    <>
      <style>{`@page { size: A4 ${doc === 'etiqueta' ? 'landscape' : 'portrait'}; margin: ${doc === 'guias' ? '10mm' : '7mm'}; }`}</style>
      <PrintToolbar
        backHref={admin?"/encomiendas/listado":"/agente/encomiendas"}
        previewTitle={preview}
        tabs={(doorExample ? ['declaracion','etiqueta','comprobante'] as DocKey[] : example ? ['comprobante' as DocKey] : Object.keys(DOCS) as DocKey[]).map((key) => ({
          href: `/encomiendas/documentos/${id}/${key}`,
          label: DOCS[key].label,
          active: key === doc,
        }))}
      />
      {doc === 'comprobante' && <div className="flex flex-wrap items-center justify-center gap-3 border-b border-border bg-card px-4 py-3 text-sm print:hidden"><span>Moneda del comprobante:</span>{(['PEN','USD'] as const).map(m => <Link key={m} href={`/encomiendas/documentos/${id}/comprobante?moneda=${m}`} className={'rounded-lg border px-3 py-2 '+(currency===m?'border-success font-semibold':'border-border')}>{m==='PEN'?'Soles':'Dólares'}</Link>)}</div>}
      <main className={doc === 'guias' ? 'px-4 print:px-0' : 'official-preview'}>
        {doc === 'comprobante' ? <ServiceReceiptDraft doc={data} currency={currency} /> : <Component doc={data} />}
      </main>
    </>
  )
}
