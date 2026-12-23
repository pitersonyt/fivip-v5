import { createClient } from '@/lib/supabase/server'
import type { Metadata } from 'next'
import Link from 'next/link'
import { ClipboardList } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { PageHeader } from '@/components/page-header'
import { ShipmentForm } from '@/components/encomiendas/shipment-form'
import { getPreregistro, getShipmentQuoteRate } from '@/lib/encomiendas-data'
import { isSupabaseConfigured } from '@/lib/supabase/config'
import { listZoomAgencies } from '@/lib/zoom-agencias-data'

export const metadata: Metadata = { title: 'Nueva encomienda' }

export default async function Page({ searchParams }: PageProps<'/encomiendas/nueva'>) {
  const { pre, recepcion } = await searchParams
  const preregistroId = typeof pre === 'string' ? pre : undefined
  const [preregistro, { data: agencies }, quoteRate] = await Promise.all([getPreregistro(preregistroId), listZoomAgencies(), getShipmentQuoteRate()])
  const db = await createClient()
  const quotas = await db?.rpc('fivip_envio_cupos')
  const pendingPreregistro = preregistro?.estado === 'Pendiente' && (!preregistro.expires_at || Date.parse(preregistro.expires_at)>Date.now()) ? preregistro : null

  const receptionDate = recepcion==='qr' && pendingPreregistro ? new Intl.DateTimeFormat('en-CA',{timeZone:'America/Lima',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()) : undefined
  return (
    <>
      <PageHeader
        title="Nueva encomienda"
        description={
          pendingPreregistro
            ? `Datos cargados del pre-registro ${pendingPreregistro.codigo_env ?? ''}. Completa paquetes, contenido, guías y logística.`
            : 'Registro oficial: carga un pre-registro o registra manualmente.'
        }
        actions={
          <Link href="/encomiendas/pre-registros" className={buttonVariants({ variant: 'outline' })}>
            <ClipboardList aria-hidden="true" />
            Cargar desde pre-registro
          </Link>
        }
      />
      {preregistroId && !pendingPreregistro && (
        <p role="status" className="rounded-md border border-border bg-muted/50 px-4 py-3 text-sm text-muted-foreground">
          El pre-registro indicado no está disponible, venció o ya fue convertido. Vuelve al almacén para buscar el registro original.
        </p>
      )}
      {pendingPreregistro&&<Link target="_blank" rel="noreferrer" className={buttonVariants({variant:"outline"})} href={`/encomiendas/pre-registros/${pendingPreregistro.id}/documento`}>Ver o completar documento del remitente · A4</Link>}
      {(!preregistroId || pendingPreregistro) && <ShipmentForm
        key={pendingPreregistro?.id ?? 'manual'}
        disabled={!isSupabaseConfigured()}
        preregistro={pendingPreregistro}
        agencies={agencies}
        members={quotas?.data ?? null}
        quoteRate={quoteRate}
        receptionDate={receptionDate}
      />}
    </>
  )
}
