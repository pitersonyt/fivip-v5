import { redirect } from 'next/navigation'
import { ArrowLeft, ArrowLeftRight, Coins } from 'lucide-react'
import { BrandLogo } from '@/components/brand-logo'
import { createClient } from '@/lib/supabase/server'
import { isCustomer } from '@/lib/customer-access'
import { CustomerRateCalculator, type CustomerChannel } from '@/components/cliente/rate-calculator'

export const dynamic = 'force-dynamic'
export default async function CustomerRemesasPage() {
  const db = await createClient()
  if (!db || !(await isCustomer(db))) redirect('/login')
  const {data,error}=await db.rpc('fivip_customer_remittance')
  const catalog=data as {channels:CustomerChannel[];published_at:string;plan_code:string}|null
  const channels=catalog?.channels??[]
  const published=catalog?.published_at
  return <main className="min-h-dvh bg-[#101010] text-white px-4 py-5 sm:py-8">
    <div className="mx-auto max-w-4xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3"><BrandLogo/><div className="flex flex-wrap gap-2"><a href="/cliente/tasas" className="flex min-h-11 items-center gap-2 rounded-lg border border-[#D4AF37]/60 px-3 text-sm font-bold text-[#D4AF37]"><Coins size={18}/> Tasas del día</a><a href="/cliente#servicios" className="flex min-h-11 items-center gap-2 rounded-lg border border-zinc-700 px-3 text-sm"><ArrowLeft size={18}/> Volver</a></div></header>
      <section className="rounded-2xl border border-[#D4AF37]/40 bg-[#181818] p-5">
        <p className="flex items-center gap-2 text-sm font-bold text-[#D4AF37]"><ArrowLeftRight size={18}/> REMESAS</p>
        <h1 className="mt-3 text-2xl font-bold">Calculadora de envíos</h1>
        {published && <p className="mt-2 text-sm text-zinc-400">Última publicación: {new Date(published).toLocaleString('es-PE',{timeZone:'America/Lima'})}</p>}
        {catalog?.plan_code && <p className="mt-3 text-sm text-[#D4AF37]">Tu membresía: {catalog.plan_code}</p>}
      </section>
      {error ? <p role="alert" className="rounded-xl border border-zinc-700 p-5 text-zinc-300">Las tasas todavía no están disponibles. Vuelve a intentarlo o consulta con nuestro equipo.</p> :
      channels.length === 0 ? <p className="rounded-xl border border-zinc-700 p-5 text-zinc-300">Aún no hay rutas disponibles.</p> : <CustomerRateCalculator channels={channels} plan={catalog?.plan_code??''}/>}
    </div>
  </main>
}
