import {redirect} from 'next/navigation'
import {createClient} from '@/lib/supabase/server'
import {isCustomer} from '@/lib/customer-access'
import {fazzilPlans,fazzilStatus} from '@/lib/fazzil'
export const dynamic='force-dynamic'
export default async function Page(){
 const db=await createClient();if(!db||!(await isCustomer(db)))redirect('/login')
 const {data:{user}}=await db.auth.getUser();if(!user)redirect('/login')
 const [remesas,encomiendas,tv]=await Promise.all([
 db.from('fivip_customer_remittance_requests').select('id,created_at,origin_currency,destination_currency,gross_amount,destination_amount,status').eq('customer_id',user.id).order('created_at',{ascending:false}).limit(50),
 db.rpc('fivip_my_shipment_details'),
 db.from('fazzil_requests').select('id,created_at,plan,status,expires_at,price_usd').eq('user_id',user.id).order('created_at',{ascending:false}).limit(50)])
 const states:Record<string,string>={AWAITING_PAYMENT:'Pendiente de pago',PENDING_REVIEW:'Pendiente de revisión',IN_REVIEW:'En revisión',PROCESSING:'En proceso',COMPLETED:'Completada',REJECTED:'Rechazada'}
 const card='rounded-xl border border-zinc-700 bg-[#181818] p-4'
 return <main className="min-h-dvh bg-[#101010] p-4 text-white"><div className="mx-auto max-w-3xl space-y-4"><a href="/cliente" className="text-[#D4AF37]">← Inicio</a><h1 className="text-2xl font-bold">Mi historial</h1>
 <section className={card}><a href="/cliente/solicitudes" className="font-bold text-[#D4AF37]">Remesas →</a>{remesas.error?<p>No se pudo cargar.</p>:!remesas.data?.length?<p>Sin remesas.</p>:remesas.data.map(r=><a key={r.id} href={'/cliente/solicitudes#'+r.id} className="block border-t border-zinc-700 py-3"><strong>{r.gross_amount} {r.origin_currency} → {r.destination_amount} {r.destination_currency}</strong><p className="text-sm text-zinc-400">{states[r.status]??r.status} · {new Date(r.created_at).toLocaleDateString('es-PE',{timeZone:'America/Lima'})}</p></a>)}</section>
 <section className={card}><a href="/cliente/encomiendas" className="font-bold text-[#D4AF37]">Encomiendas →</a>{encomiendas.error?<p>No se pudo cargar.</p>:!encomiendas.data?.length?<p>Sin envíos vinculados.</p>:(encomiendas.data as {shipment_id:string;guide_id:string|null;codigo:string;destino:string;estado:string;estado_guia:string|null}[]).slice(0,50).map((r,i)=><div key={r.shipment_id+'-'+(r.guide_id??i)} className="border-t border-zinc-700 py-3"><strong>{r.codigo} · {r.destino}</strong><p className="text-sm text-zinc-400">{r.estado_guia??r.estado}</p></div>)}</section>
 <section className={card}><a href="/cliente/fazzil" className="font-bold text-[#D4AF37]">FAZZIL TV →</a>{tv.error?<p>No se pudo cargar.</p>:!tv.data?.length?<p>Sin suscripciones.</p>:tv.data.map(r=><a key={r.id} href={'/cliente/fazzil?solicitud='+r.id} className="block border-t border-zinc-700 py-3"><strong>{fazzilPlans[r.plan]??r.plan} · US$ {r.price_usd}</strong><p className="text-sm text-zinc-400">{fazzilStatus(r)} · {new Date(r.created_at).toLocaleDateString('es-PE',{timeZone:'America/Lima'})}</p></a>)}</section>
 <p className="text-xs text-zinc-400">Hasta 50 registros por servicio. Consulta cada módulo para ampliar.</p></div></main>
}
