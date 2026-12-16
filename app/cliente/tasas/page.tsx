import { redirect } from 'next/navigation'
import { ArrowLeft, Coins } from 'lucide-react'
import { BrandLogo } from '@/components/brand-logo'
import { createClient } from '@/lib/supabase/server'
import { isCustomer } from '@/lib/customer-access'
import { orderedRates,rateKey,rateLabel,formatRate,type CustomerRate } from '@/lib/customer-rates'
export const dynamic='force-dynamic'
export default async function CustomerRatesPage(){
 const db=await createClient()
 if(!db||!(await isCustomer(db)))redirect('/login')
 const compared=await db.rpc('fivip_customer_compare_rates')
 const {data,error}=compared.error?await db.rpc('fivip_customer_published_rates'):compared
 const rates=orderedRates((data??[]) as CustomerRate[]) as (CustomerRate&{standard_rate?:number|string|null;premium_rate?:number|string|null})[]
 const published=rates[0]?.published_at
 return <main className="min-h-dvh bg-[#101010] px-4 py-5 text-white sm:py-8"><div className="mx-auto max-w-4xl space-y-5">
 <header className="flex flex-wrap items-center justify-between gap-3"><BrandLogo/><a href="/cliente" className="flex min-h-11 items-center gap-2 rounded-lg border border-zinc-700 px-3 text-sm"><ArrowLeft size={18}/> Inicio</a></header>
 <section className="rounded-2xl border border-[#D4AF37]/40 bg-[#181818] p-5"><p className="flex items-center gap-2 text-sm font-bold text-[#D4AF37]"><Coins size={18}/> TASAS COMERCIALES A VENEZUELA</p><h1 className="mt-3 text-2xl font-bold">Tasas del día</h1>{published&&<p className="mt-2 text-sm text-zinc-400">Última publicación: {new Date(published).toLocaleString('es-PE',{timeZone:'America/Lima'})}</p>}{rates[0]&&<p className="mt-3 text-sm text-[#D4AF37]">Tu membresía: {rates[0].plan_code}</p>}</section>
 {error?<p role="alert" className="rounded-xl border border-zinc-700 p-5">No se pudieron consultar las tasas.</p>:rates.length===0?<p className="rounded-xl border border-zinc-700 p-5">Aún no se han publicado tasas disponibles.</p>:<div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{rates.map(r=><article key={rateKey(r)} className="min-w-0 rounded-xl border border-zinc-800 bg-[#181818] p-4"><p className="text-sm text-zinc-300">{rateLabel(r)}</p>{Number(r.standard_rate)>0&&Number(r.premium_rate)>0?<div className="mt-3 space-y-2"><div><p className="text-xs text-zinc-400">STANDARD {r.plan_code==='STANDARD'?'· Tu plan':''}</p><p className="break-words text-lg font-bold">{formatRate(Number(r.standard_rate))}</p></div><div><p className="text-xs text-[#D4AF37]">PREMIUM {r.plan_code==='PREMIUM'?'· Tu plan':''}</p><p className="break-words text-xl font-bold text-[#D4AF37]">{formatRate(Number(r.premium_rate))}</p></div>{Number(r.premium_rate)>Number(r.standard_rate)&&<p className="text-xs text-green-300">+{formatRate(Number(r.premium_rate)-Number(r.standard_rate))} VES por unidad con Premium</p>}</div>:<p className="mt-2 break-words text-2xl font-bold text-[#D4AF37]">{formatRate(Number(r.rate_ves))}</p>}<p className="text-xs text-zinc-400">VES por unidad</p></article>)}</div>}
 <a href="/cliente/remesas" className="flex min-h-12 items-center justify-center rounded-xl bg-[#D4AF37] px-4 font-bold text-black">Calcular envío y ahorro en moneda local / USD</a>
 </div></main>
}
