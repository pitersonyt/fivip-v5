import type { Metadata } from 'next'
import Link from 'next/link'
import { PackagePlus } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { PageHeader } from '@/components/page-header'
import { StatGrid } from '@/components/stat-card'
import { RecordsTable, StatusBadge } from '@/components/encomiendas/records-table'
import { formatDate, formatBillableKg, formatUsd, formatPen, listadoPage } from '@/lib/encomiendas'
import { ShipmentStatusForm } from '@/components/encomiendas/shipment-status-form'
import { listShipments, type Shipment } from '@/lib/encomiendas-data'
import {loadDispatchPayments} from '@/lib/shipment-dispatch-payment'
import { createClient } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Listado de encomiendas' }

const DOCS = [
  { slug: 'declaracion', label: 'Vista previa Declaración Jurada' },
  { slug: 'etiqueta', label: 'Vista previa Etiqueta + Control' },
  { slug: 'comprobante', label: 'Comprobante (borrador)' },
  { slug: 'guias', label: 'Guías' },
] as const


type ShareGuide = { encomienda_id: string; numero_guia: string; estado: string }

async function loadShareGuides(ids: string[]) {
  const db = await createClient()
  const result = new Map<string, ShareGuide[]>()
  if (!db) return result
  // Maximum 20 guides per shipment. Small batches avoid truncated API results.
  for (let i = 0; i < ids.length; i += 15) {
    const { data, error, count } = await db.from('encomienda_guias')
      .select('encomienda_id,numero_guia,estado', { count: 'exact' }).in('encomienda_id', ids.slice(i, i + 15))
    if (error || count !== data?.length) continue // Fail closed: no share button on an unverified shipment.
    for (const row of (data ?? []) as ShareGuide[]) {
      const group = result.get(row.encomienda_id) ?? []
      group.push(row)
      result.set(row.encomienda_id, group)
    }
  }
  return result
}

function whatsappNumber(value: string | null, country: 'PE' | 'VE' | null) {
  const raw = (value ?? '').trim()
  if (!/^\+?[\d\s().-]+$/.test(raw)) return null
  let n = raw.replace(/\D/g, '')
  const explicit = raw.startsWith('+') || n.startsWith('00')
  if (n.startsWith('00')) n = n.slice(2)
  if (/^5804\d{9}$/.test(n)) n = '58' + n.slice(3)
  if (/^584\d{9}$/.test(n) || /^519\d{8}$/.test(n)) return n
  if (explicit) return /^(51|58)/.test(n) ? null : /^[1-9]\d{7,14}$/.test(n) ? n : null
  if (country === 'VE' && /^04\d{9}$/.test(n)) return '58' + n.slice(1)
  if (country === 'VE' && /^4\d{9}$/.test(n)) return '58' + n
  if (country === 'PE' && /^9\d{8}$/.test(n)) return '51' + n
  return null
}

function whatsappMilestone(s: Shipment, guides: ShareGuide[]) {
  if (!guides.length || guides.some(g => !g.numero_guia?.trim()) || s.estado === 'Devuelta') return null
  if (guides.every(g => g.estado === 'Entregada')) return 'delivered'
  if (s.estado === 'Entregada' || s.delivery_mode === 'DOOR') return null
  if (guides.every(g => g.estado === 'Disponible para retirar')) return 'pickup'
  return null
}

function whatsappText(s: Shipment, guides: ShareGuide[], milestone: 'pickup' | 'delivered', to: 'sender' | 'recipient') {
  const door = s.delivery_mode === 'DOOR'
  const name = to === 'sender' ? s.remitente_nombre : s.destinatario_nombre
  const city = [s.destinatario_ciudad, s.destinatario_estado].filter(Boolean).join(', ')
  const heading = milestone === 'pickup' ? '📦 *FIVIP PRO · ENCOMIENDA DISPONIBLE PARA RETIRAR*' : '✅ *FIVIP PRO · ENTREGA CONFIRMADA*'
  const status = milestone === 'pickup'
    ? 'Tu encomienda ya está disponible para retirar en la oficina ZOOM indicada.'
    : door ? 'Tu encomienda fue entregada a domicilio exitosamente.' : 'Tu encomienda fue retirada exitosamente en ZOOM.'
  return [
    heading, '', 'Hola, ' + name + '.', status, '',
    '*Código FIVIP:* ' + (s.codigo_env ?? s.codigo),
    '*Guía(s) ZOOM:* ' + guides.map(g => g.numero_guia).join(', '),
    '*Remitente:* ' + s.remitente_nombre,
    '*Destinatario:* ' + s.destinatario_nombre,
    '*Paquetes:* ' + s.cantidad_paquetes,
    city ? '*Destino:* ' + city : '',
    !door && s.agencia_zoom ? '*Oficina:* ' + s.agencia_zoom : '',
    !door && milestone === 'pickup' && s.agencia_zoom_direccion ? '*Dirección:* ' + s.agencia_zoom_direccion : '',
    '', milestone === 'pickup' ? 'Por favor, presenta tu documento de identidad y el número de guía al retirar.' : 'Gracias por confiar en FIVIP PRO.',
    'Consulta tu envío en https://fivip-pro-gestion.vercel.app',
  ].filter((x, i, a) => x !== '' || (i > 0 && a[i - 1] !== '')).join('\n')
}

function WhatsappShipmentLinks({ shipment: s, guides }: { shipment: Shipment; guides: ShareGuide[] }) {
  const milestone = whatsappMilestone(s, guides)
  if (!milestone) return null
  // A pickup notice must name the real final office, never an intermediate hub.
  if (milestone === 'pickup' && !s.agencia_zoom?.trim()) return null
  const senderCountry = (s.remitente_pais ?? 'Perú').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim()
  const sender = whatsappNumber(s.remitente_telefono, /^(PERU|PE)$/.test(senderCountry) ? 'PE' : null)
  const recipient = whatsappNumber(s.destinatario_telefono, 'VE')
  return <div className="grid gap-1.5 whitespace-normal rounded-lg border border-emerald-500/30 p-2">
    <p className="text-xs font-semibold text-emerald-500">{milestone === 'pickup' ? 'Avisar retiro por WhatsApp' : 'Avisar entrega por WhatsApp'}</p>
    {([{ to: 'sender', label: 'Remitente', phone: sender }, { to: 'recipient', label: 'Destinatario', phone: recipient }] as const).map(contact => contact.phone
      ? <a key={contact.to} href={'https://wa.me/' + contact.phone + '?text=' + encodeURIComponent(whatsappText(s, guides, milestone, contact.to))}
          target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"
          className="flex min-h-11 items-center justify-center rounded-lg border border-emerald-500/50 px-2 py-2 text-center text-xs font-semibold text-emerald-500 hover:bg-emerald-500/10">
          WhatsApp · {contact.label}
        </a>
      : <p key={contact.to} className="text-xs text-muted-foreground">{contact.label}: teléfono no válido o faltante</p>)}
    <p className="text-[11px] text-muted-foreground">Revisa el mensaje y pulsa Enviar en WhatsApp.</p>
  </div>
}

export default async function Page({ searchParams }: PageProps<'/encomiendas/listado'>) {
  const { creada } = await searchParams
  const { data, error } = await listShipments()
  const createdShipment = typeof creada === 'string' ? data.find(s => s.id === creada) : undefined
  const [guideGroups,dispatchPayments] = await Promise.all([loadShareGuides(data.map(s => s.id)),loadDispatchPayments(data.map(s=>s.id))])
  const config = listadoPage

  return (
    <>
      <PageHeader
        title={config.title}
        description={config.description}
        actions={
          <div className="flex flex-wrap gap-2"><Link href="/encomiendas/documentos/ejemplo-puerta/declaracion" className={buttonVariants({variant:'outline'})}>Ver ejemplo declaración</Link><Link href="/encomiendas/documentos/ejemplo/comprobante" className={buttonVariants({variant:'outline'})}>Ver ejemplo de comprobante</Link><Link href="/encomiendas/nueva" className={buttonVariants()}>
            <PackagePlus aria-hidden="true" />
            Nueva encomienda
          </Link></div>
        }
      />
      {createdShipment && (
        <section aria-label="Encomienda registrada" className="grid gap-4 rounded-xl border border-success/30 bg-card p-4 sm:p-6">
          <div role="status">
            <p className="text-sm font-semibold text-success">Encomienda registrada correctamente</p>
            <h2 className="mt-1 text-2xl font-bold">{createdShipment.codigo_env ?? createdShipment.codigo}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{createdShipment.remitente_nombre} → {createdShipment.destinatario_nombre}</p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Estado</p><div className="mt-1"><StatusBadge status={createdShipment.estado}/></div></div>
            <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Peso facturable</p><p className="mt-1 font-semibold">{formatBillableKg(createdShipment.peso_facturable_total)}</p></div>
            <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Total cotizado USD</p><p className="mt-1 font-semibold">{createdShipment.importe_cobro_usd == null ? 'Sin cotización' : formatUsd(createdShipment.importe_cobro_usd)}</p>{!!createdShipment.premium_kg && <p className="text-xs text-amber-500">Descuento Premium: US$ {createdShipment.premium_kg}</p>}</div>
            <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Total cotizado PEN</p><p className="mt-1 font-semibold">{createdShipment.importe_cobro_pen == null ? 'Sin cotización' : formatPen(createdShipment.importe_cobro_pen)}</p></div>
          </div>
          {createdShipment.cargo_fob_usd != null && <div className="grid grid-cols-2 gap-3 rounded-lg border p-3 text-sm">
            <div><span className="text-muted-foreground">Flete</span><p className="font-semibold">{formatUsd(createdShipment.flete_usd)} · {formatPen(createdShipment.flete_pen)}</p></div>
            <div><span className="text-muted-foreground">Cargo FOB</span><p className="font-semibold">{formatUsd(createdShipment.cargo_fob_usd)} · {formatPen(createdShipment.cargo_fob_pen)}</p></div>
          </div>}
          <p className="text-xs text-muted-foreground">El importe es la cotización, no una confirmación de pago.</p>
          <div className="flex flex-wrap gap-2">
            {DOCS.map(doc => <Link key={doc.slug} href={`/encomiendas/documentos/${createdShipment.id}/${doc.slug}`} className={buttonVariants({variant:'outline'})}>{doc.label}</Link>)}
            <Link href={`/empresa/encomiendas?envio=${createdShipment.id}`} className={buttonVariants({variant:"outline"})}>Registrar pago</Link>
            <Link href="/empresa/encomiendas/almacen" className={buttonVariants()}>Volver al almacén · Siguiente QR</Link>
          </div>
        </section>
      )}
      <StatGrid stats={config.stats} />
      <RecordsTable
        title={config.tableTitle}
        columns={config.columns}
        emptyTitle={config.emptyTitle}
        emptyDescription={config.emptyDescription}
        error={error}
        rows={data.map((s) => ({
          key: s.id,
          highlighted: s.id === creada,
          cells: [
            <span key="c" className="font-mono text-xs">{s.codigo_env ?? s.codigo}</span>,
            formatDate(s.fecha_recepcion),
            s.remitente_nombre,
            <div key="d" className="flex flex-col">
              <span className="text-foreground">{s.destinatario_nombre}</span>
              <span className="text-xs text-muted-foreground">
                {[s.destinatario_ciudad, s.destinatario_estado].filter(Boolean).join(', ')}
              </span>
            </div>,
            s.delivery_mode==='DOOR'?<div key="door" className="grid gap-1 max-w-64"><strong className="text-amber-500">Puerta a puerta · Premium</strong><span className="text-xs break-words">{s.delivery_address}</span><span className="text-xs text-muted-foreground">Agencia logística: {s.agencia_zoom??'—'}</span></div>:s.agencia_zoom ?? '—',
            s.cantidad_paquetes,
            <span key="w" className="tabular-nums">{formatBillableKg(s.peso_facturable_total)}</span>,
            <div key="amount" className="flex flex-col items-end tabular-nums">
              {s.importe_cobro_usd == null ? <span className="text-xs text-muted-foreground">Sin cotización</span> : <>
                <span className="font-medium">{formatUsd(s.importe_cobro_usd)}</span>
                {!!s.premium_kg && <span className="text-xs text-amber-500">Premium · −US$ {s.premium_kg}</span>}
                {s.cargo_fob_usd != null && <span className="text-xs text-muted-foreground">Incluye FOB {formatUsd(s.cargo_fob_usd)}</span>}
                {s.importe_cobro_pen != null && <span className="text-xs text-muted-foreground">{formatPen(s.importe_cobro_pen)}</span>}
              </>}
            </div>,
            <div key="s" className="grid gap-2"><StatusBadge status={s.estado}/><ShipmentStatusForm id={s.id} estado={s.estado} paid={dispatchPayments.get(s.id)?.ready===true}/><WhatsappShipmentLinks shipment={s} guides={guideGroups.get(s.id) ?? []}/></div>,
            <div key="docs" className="flex flex-wrap justify-end gap-1">
              {DOCS.map((doc) => (
                <Link
                  key={doc.slug}
                  href={`/encomiendas/documentos/${s.id}/${doc.slug}`}
                  className={buttonVariants({ size: 'sm', variant: 'outline' })}
                >
                  {doc.label}
                </Link>
              ))}
            </div>,
          ],
        }))}
      />
    </>
  )
}
