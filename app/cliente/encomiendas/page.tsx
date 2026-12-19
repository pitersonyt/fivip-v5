import { redirect } from 'next/navigation'
import { Package } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { isCustomer } from '@/lib/customer-access'
import { ZoomTracking } from '@/components/cliente/zoom-tracking'

export const dynamic = 'force-dynamic'

type Shipment = {
  codigo: string
  estado: string
  paquete: number | null
  guia: string | null
  estado_guia: string | null
}

export default async function MyShipments() {
  const db = await createClient()
  if (!db || !(await isCustomer(db))) redirect('/login')
  const { data, error } = await db.rpc('fivip_my_shipment_tracking')
  const rows = (data ?? []) as Shipment[]
  return (
    <main className="min-h-dvh bg-[#111] px-4 py-6 text-white">
      <div className="mx-auto grid max-w-xl gap-4">
        <a className="py-2 text-sm text-[#D4AF37]" href="/cliente">← Volver al inicio</a>
        <h1 className="flex items-center gap-3 text-2xl font-bold"><Package className="text-[#D4AF37]" /> Mis encomiendas</h1>
        {error ? <p role="alert">No pudimos cargar tus envíos. <a className="underline" href="/cliente/encomiendas">Reintentar</a></p>
          : !rows.length ? <div className="rounded-2xl border border-zinc-800 bg-[#202020] p-5">
            <p className="font-semibold">Aún no tienes envíos vinculados</p>
            <p className="mt-2 text-sm text-zinc-300">Si ya enviaste un paquete, pide a tu agente que verifique el correo de tu cuenta FIVIP en los datos del remitente.</p>
          </div> : rows.map((row, i) => (
            <article key={i} className="grid gap-3 rounded-2xl border border-zinc-800 bg-[#202020] p-4">
              <h2 className="font-bold">{row.codigo}{row.paquete != null && ' · Paquete ' + row.paquete}</h2>
              <p className="text-sm text-zinc-300">Último estado en FIVIP · <strong className="text-white">{row.estado_guia || row.estado}</strong></p>
              {row.guia ? <ZoomTracking guide={row.guia} />
                : <p className="text-sm text-[#D4AF37]">Podrás consultar ZOOM cuando se asigne la guía.</p>}
            </article>
          ))}
      </div>
    </main>
  )
}
