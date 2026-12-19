import type { Metadata } from 'next'
import Link from 'next/link'
import { PackagePlus } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { PageHeader } from '@/components/page-header'
import { StatGrid } from '@/components/stat-card'
import { RecordsTable, StatusBadge } from '@/components/encomiendas/records-table'
import { formatDate, formatBillableKg, formatUsd, formatPen, listadoPage } from '@/lib/encomiendas'
import { ShipmentStatusForm } from '@/components/encomiendas/shipment-status-form'
import { listShipments } from '@/lib/encomiendas-data'

export const metadata: Metadata = { title: 'Listado de encomiendas' }

const DOCS = [
  { slug: 'declaracion', label: 'Vista previa Declaración Jurada' },
  { slug: 'etiqueta', label: 'Vista previa Etiqueta + Control' },
  { slug: 'comprobante', label: 'Comprobante (borrador)' },
  { slug: 'guias', label: 'Guías' },
] as const

export default async function Page({ searchParams }: PageProps<'/encomiendas/listado'>) {
  const { creada } = await searchParams
  const { data, error } = await listShipments()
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
      {typeof creada === 'string' && (
        <p role="status" className="rounded-md border border-success/30 bg-success/10 px-4 py-3 text-sm text-foreground">
          Encomienda registrada. Ya puedes imprimir su declaración jurada, etiqueta y guías.
        </p>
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
                {s.importe_cobro_pen != null && <span className="text-xs text-muted-foreground">{formatPen(s.importe_cobro_pen)}</span>}
              </>}
            </div>,
            <div key="s" className="grid gap-2"><StatusBadge status={s.estado}/><ShipmentStatusForm id={s.id} estado={s.estado}/></div>,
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
