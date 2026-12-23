import {redirect,notFound} from 'next/navigation'
import {createClient} from '@/lib/supabase/server'
import {isCustomer} from '@/lib/customer-access'
import {isUuid} from '@/lib/encomiendas-data'
import {ShippingChargeSummary,type ShippingCharge} from '@/components/cliente/shipping-charge-summary'
import {ShipmentPaymentForm,type ShippingPaymentMethod} from '@/components/cliente/shipment-payment-form'
export const dynamic='force-dynamic'
export default async function Page({searchParams}:{searchParams:Promise<{id?:string;resultado?:string}>}){
 const {id,resultado}=await searchParams
 if(!isUuid(id))notFound()
 const db=await createClient()
 if(!db||!(await isCustomer(db)))redirect('/login?next='+encodeURIComponent('/cliente/encomiendas/pagos?id='+id))
 const [context,receipt,history,methods,details]=await Promise.all([
  db.rpc('fivip_customer_shipping_context'),db.rpc('fivip_my_shipment_receipt',{p_id:id}),
  db.from('fivip_shipment_payment_requests').select('id,amount,currency,pen_per_usd,status,reference,created_at,review_note,source').eq('shipment_id',id).order('created_at',{ascending:false}),
  db.rpc('fivip_shipment_payment_methods',{p_id:id}),db.rpc('fivip_my_shipment_details')
 ])
 const charge=(context.data?.shipment_charges as ShippingCharge[]|undefined)?.find(c=>c.shipment_id===id)
 const shipment=(details.data??[]).find((s:{shipment_id:string})=>s.shipment_id===id)
 if(!receipt.data||!shipment||!charge)notFound()
 const pending=(history.data??[]).filter(r=>r.status==='PENDING').reduce((sum,r)=>sum+Math.round(Number(r.amount)/Number(r.pen_per_usd)*100)/100,0)
 const notCovered=Math.max(0,Math.round((Number(charge.balance_usd)-pending)*100)/100)
 const canPay=!history.error&&!methods.error&&['Recibida','En preparación'].includes(shipment.estado)&&Number(charge.balance_usd)>0
 return <main className="min-h-dvh bg-[#111] p-4 text-white"><div className="mx-auto max-w-xl space-y-4"><a href="/cliente/encomiendas" className="text-sm text-[#D4AF37]">← Mis encomiendas</a><h1 className="text-2xl font-bold">Pagos · {receipt.data.codigo}</h1><ShippingChargeSummary charge={charge} returned={shipment.estado==='Devuelta'}/>
 {resultado==='enviado'&&<p role="status" className="rounded-lg bg-green-950 p-3 text-green-300">Comprobante enviado. Tu saldo se actualizará al verificar el ingreso.</p>}
 {history.error||methods.error?<p className="text-amber-300">No se pudieron consultar los pagos. No repitas ninguna transferencia.</p>:<>{pending>0&&<div className="rounded-xl border border-amber-600/40 bg-[#292216] p-3 text-sm text-amber-200"><p>Abonos pendientes de revisión: US$ {pending.toFixed(2)}</p><p>Saldo todavía sin comprobante: US$ {notCovered.toFixed(2)}</p><p className="text-xs">Estos abonos no se descuentan del saldo hasta verificarlos. No repitas transferencias.</p></div>}{canPay&&notCovered>0&&<ShipmentPaymentForm id={id} balance={notCovered} methods={methods.data as ShippingPaymentMethod[]}/>}<section className="space-y-3 rounded-xl border border-zinc-800 bg-[#181818] p-4"><h2 className="font-bold">Mis comprobantes</h2>{!history.data?.length?<p className="text-sm text-zinc-400">Sin comprobantes enviados desde la app.</p>:history.data.map(r=><article key={r.id} className="border-t border-zinc-700 pt-3 text-sm"><div className="flex justify-between gap-2"><strong>{Number(r.amount).toFixed(2)} {r.currency}</strong><span className={r.status==='APPROVED'?'text-green-300':r.status==='REJECTED'?'text-red-300':'text-amber-300'}>{r.status==='APPROVED'?'Verificado':r.status==='REJECTED'?'Rechazado':'Pendiente de revisión'}</span></div><p className="text-xs text-zinc-400">{r.source==='ADMIN'?'Registrado por FIVIP':'Enviado por ti'}</p><p className="text-zinc-400">Ref. {r.reference} · {new Date(r.created_at).toLocaleString('es-PE',{timeZone:'America/Lima'})}</p>{r.review_note&&<p>{r.review_note}</p>}</article>)}</section></>}</div></main>
}
