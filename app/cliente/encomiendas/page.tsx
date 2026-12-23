import { redirect } from 'next/navigation'
import { Package } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { isCustomer } from '@/lib/customer-access'
import CustomerNotices from '@/components/cliente/customer-notices'
import { PickupPhoto } from '@/components/encomiendas/pickup-photo'
import { DownloadShipmentReceipt } from '@/components/cliente/download-shipment-receipt'
import { ShippingRequest, type ShippingContext } from '@/components/cliente/shipping-request'
import { defaultSenderAddress,type ShippingRecipient } from '@/lib/shipping-recipients'
import { ShippingChargeSummary } from '@/components/cliente/shipping-charge-summary'
import { ShippingTariff } from '@/components/cliente/shipping-tariff'
import { ZoomTracking } from '@/components/cliente/zoom-tracking'

export const dynamic = 'force-dynamic'

type Shipment = {
  shipment_id: string
  guide_id: string | null
  destino: string
  agencia: string | null
  foto_retiro: boolean
  codigo: string
  estado: string
  paquete: number | null
  guia: string | null
  estado_guia: string | null
}

export default async function MyShipments({searchParams}:{searchParams:Promise<{solicitud?:string;cancel?:string;destinatario?:string}>}) {
  const db = await createClient()
  if (!db || !(await isCustomer(db))) redirect('/login')
  const [{ data, error }, auth, packageDetails, shipping] = await Promise.all([
    db.rpc('fivip_my_shipment_details'),
    db.auth.getUser(),
    db.rpc('fivip_my_shipment_package_details'),
    db.rpc('fivip_customer_shipping_context'),
  ])
  const profile=auth.data.user?await db.from("customer_profiles").select("full_name,document_number,whatsapp,shipping_address,country").eq("id",auth.data.user.id).maybeSingle():null
  const recipients=auth.data.user?await db.from("customer_shipping_recipients").select("id,name,document_number,phone,region,city,agency_id,delivery_mode,delivery_address").eq("owner_id",auth.data.user.id).order("name"):null
  const p=profile?.data
  const address=p?.shipping_address?.trim()||""
  const senderDefaults={nombre:p?.full_name?.trim()??"",documento:p?.document_number?.trim()??"",telefono:p?.whatsapp?.trim()??"",direccion:address||defaultSenderAddress(p?.country)}
  const params=await searchParams
  const sent = params.solicitud === 'enviada'
  const rows = (data ?? []) as Shipment[]
  const doorstep = (shipping.data as ShippingContext | null)?.door_shipments ?? []
  const charges=new Map((!shipping.error?(shipping.data as ShippingContext | null)?.shipment_charges??[]:[]).map(c=>[c.shipment_id,c]))
  const packages = (packageDetails.data ?? []) as {shipment_id:string;numero:number;peso_fisico:number;peso_facturable:number|null;ancho:number|null;largo:number|null;alto:number|null}[]
  return (
    <main className="min-h-dvh bg-[#111] px-4 py-6 text-white">
      <div className="mx-auto grid max-w-xl gap-4">
        <a className="py-2 text-sm text-[#D4AF37]" href="/cliente">← Volver al inicio</a>
        <div className="flex items-center justify-between gap-2">
          <h1 className="flex items-center gap-3 text-2xl font-bold"><Package className="text-[#D4AF37]" /> Mis encomiendas</h1>
          {auth.data.user && <CustomerNotices userId={auth.data.user.id} />}
        </div>
        <ShippingTariff context={!shipping.error ? shipping.data as ShippingContext | null : null}/>
        {params.cancel&&<p role="status" className="rounded-xl border border-zinc-700 p-3 text-sm">{params.cancel==='ok'?'Pre-registro cancelado. Cupo liberado.':'No se pudo cancelar el pre-registro.'}</p>}
        {shipping.data && !shipping.error ? <ShippingRequest context={shipping.data as ShippingContext} sent={sent} senderDefaults={senderDefaults} suggestedAddress={!address} frequentRecipients={(recipients?.data??[]) as ShippingRecipient[]} recipientNotice={params.destinatario} recipientsUnavailable={!!recipients?.error}/> : <p className="text-sm text-zinc-300">El cotizador no está disponible ahora.</p>}
        {error ? <p role="alert">No pudimos cargar tus envíos. <a className="underline" href="/cliente/encomiendas">Reintentar</a></p>
          : !rows.length ? <div className="rounded-2xl border border-zinc-800 bg-[#202020] p-5">
            <p className="font-semibold">Aún no tienes envíos vinculados</p>
            <p className="mt-2 text-sm text-zinc-300">Si ya enviaste un paquete, pide a tu agente que verifique el correo de tu cuenta FIVIP en los datos del remitente.</p>
          </div> : rows.map((row, i) => (
            <article key={row.guide_id ?? row.shipment_id} className="grid gap-3 rounded-2xl border border-zinc-800 bg-[#202020] p-4">
              <h2 className="font-bold">{row.codigo}{row.paquete != null && ' · Paquete ' + row.paquete}</h2>
              <p className="text-sm text-zinc-300">{row.destino}{row.agencia&&!doorstep.some(d=>d.shipment_id===row.shipment_id)?' · '+row.agencia:''}</p>
              {doorstep.some(d=>d.shipment_id===row.shipment_id)&&<div className="rounded-lg border border-[#D4AF37]/40 p-3 text-sm"><strong className="text-[#D4AF37]">Entrega puerta a puerta · Premium</strong><p className="mt-1 break-words text-zinc-300">{doorstep.find(d=>d.shipment_id===row.shipment_id)?.address}</p></div>}
              <p className="text-sm text-zinc-300">Estado del envío · <strong className="text-white">{row.estado}</strong></p>
              {row.estado_guia&&<p className="text-sm text-zinc-300">Estado del paquete · <strong className="text-white">{row.estado_guia==='Disponible para retirar'&&doorstep.some(d=>d.shipment_id===row.shipment_id)?'En destino · pendiente de reparto':row.estado_guia}</strong></p>}
              {(i===0||rows[i-1].shipment_id!==row.shipment_id)&&<><ShippingChargeSummary charge={charges.get(row.shipment_id)} returned={row.estado==='Devuelta'}/><a className="rounded-lg border border-[#D4AF37]/50 p-3 text-center font-semibold text-[#D4AF37]" href={'/cliente/encomiendas/pagos?id='+row.shipment_id}>Pagar / Ver mis abonos</a><details className="rounded-lg border border-zinc-700 p-3 text-sm"><summary className="cursor-pointer font-semibold text-[#D4AF37]">Peso y medidas de los paquetes</summary><div className="mt-3 grid gap-2">{packages.filter(p=>p.shipment_id===row.shipment_id).map(p=><div key={p.numero} className="rounded-lg bg-[#161616] p-3"><p className="font-semibold">Paquete {p.numero}</p><p className="text-zinc-300">Peso físico: {p.peso_fisico} kg · Facturable: {p.peso_facturable ?? "—"} kg</p><p className="text-zinc-300">Largo × ancho × alto: {p.largo ?? "—"} × {p.ancho ?? "—"} × {p.alto ?? "—"} cm</p></div>)}</div>{packageDetails.error&&<p className="mt-2 text-xs text-zinc-300">Medidas no disponibles ahora.</p>}</details><DownloadShipmentReceipt id={row.shipment_id}/></>}
              {row.foto_retiro&&row.guide_id&&<PickupPhoto guideId={row.guide_id}/>}
              {row.estado_guia==='Entregada'&&!row.foto_retiro&&<p className="text-xs text-zinc-400">{doorstep.some(d=>d.shipment_id===row.shipment_id)?'Evidencia de entrega pendiente de adjuntar.':'Foto de retiro pendiente de adjuntar.'}</p>}
              {row.guia ? <ZoomTracking guide={row.guia} />
                : <p className="text-sm text-[#D4AF37]">Podrás consultar ZOOM cuando se asigne la guía.</p>}
            </article>
          ))}
      </div>
    </main>
  )
}
