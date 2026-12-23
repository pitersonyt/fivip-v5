import {redirect} from 'next/navigation'
import {revalidatePath} from 'next/cache'
import {createClient} from '@/lib/supabase/server'
import {isUuid} from '@/lib/encomiendas-data'
import NotificationBell from '@/components/notification-bell'
import {ShipmentPaymentForm,type ShippingPaymentMethod} from '@/components/cliente/shipment-payment-form'
import {loadDispatchPayments} from '@/lib/shipment-dispatch-payment'
const company='4b3e0add-49d9-4657-9952-2ba6c3ee3c7a',path='/empresa/encomiendas/pagos'
export const dynamic='force-dynamic'
async function access(next?:string){
 const db=await createClient()
 if(!db)redirect('/login'+(next?'?next='+encodeURIComponent(next):''))
 const [auth,admin,scope]=await Promise.all([db.auth.getUser(),db.rpc('fivip_is_super_admin'),db.rpc('fivip_can_manage_company',{p_company_id:company})])
 if(!auth.data.user)redirect('/login'+(next?'?next='+encodeURIComponent(next):''))
 if(admin.data!==true||scope.data!==true)redirect('/empresa')
 return db
}
async function review(form:FormData){
 'use server'
 const db=await access(),id=String(form.get('id')??''),decision=String(form.get('decision')??'')
 if(!isUuid(id)||!['approve','reject'].includes(decision)||form.get('confirm')!=='on')redirect(path+'?resultado=error')
 const result=await db.rpc('fivip_review_shipment_payment',{p_id:id,p_approve:decision==='approve',p_note:String(form.get('note')??''),p_day:String(form.get('day')??'')||null})
 revalidatePath('/cliente/encomiendas');revalidatePath('/empresa/encomiendas');revalidatePath('/empresa/encomiendas/almacen');revalidatePath(path)
 redirect(path+'?id='+id+'&resultado='+(result.error?'error':result.data==='APPROVED'?'aprobado':'rechazado'))
}
export default async function Page({searchParams}:{searchParams:Promise<{id?:string;envio?:string;resultado?:string;estado?:string}>}){
 const p=await searchParams,focus=isUuid(p.id)?p.id:null,shipmentId=isUuid(p.envio)?p.envio:null,db=await access(focus?path+'?id='+focus:undefined)
 let query=db.from('fivip_shipment_payment_requests').select('id,shipment_id,currency,amount,reference,method_snapshot,proof_path,status,created_at,review_note,cash_entry_id,source,pen_per_usd').eq('company_id',company)
 if(focus)query=query.eq('id',focus);else if(shipmentId)query=query.eq('shipment_id',shipmentId);else if(p.estado!=='todas')query=query.eq('status','PENDING')
 const r=await query.order('created_at',{ascending:false}).limit(100)
 const [selected,methods,dispatch,pending]=shipmentId?await Promise.all([
  db.from('encomiendas').select('id,codigo,codigo_env,remitente_nombre,estado,importe_cobro_usd').eq('id',shipmentId).eq('company_id',company).maybeSingle(),
  db.rpc('fivip_shipment_payment_methods',{p_id:shipmentId}),
  loadDispatchPayments([shipmentId]),
  db.from('fivip_shipment_payment_requests').select('amount,pen_per_usd',{count:'exact'}).eq('company_id',company).eq('shipment_id',shipmentId).eq('status','PENDING')
 ]):[null,null,null,null]
 const verified=shipmentId?dispatch?.get(shipmentId):undefined
 const balance=verified&&verified.quoted!=null?Math.max(0,Math.round((verified.quoted-verified.paid)*100)/100):null
 const pendingUsd=(pending?.data??[]).reduce((sum,r)=>sum+Math.round(Number(r.amount)/Number(r.pen_per_usd)*100)/100,0)
 const uncovered=balance==null?null:Math.max(0,Math.round((balance-pendingUsd)*100)/100)
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Lima',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
 const rows=await Promise.all((r.data??[]).map(async q=>{
 const [shipment,proof]=await Promise.all([db.from('encomiendas').select('codigo_env,codigo,remitente_nombre,importe_cobro_usd').eq('id',q.shipment_id).eq('company_id',company).maybeSingle(),db.storage.from('fivip-shipment-payments').createSignedUrl(q.proof_path,120)])
 return {...q,shipment:shipment.data,url:proof.data?.signedUrl}
 }))
 return <main className="min-h-dvh bg-[#111] p-4 text-white"><div className="mx-auto max-w-3xl space-y-4"><header className="flex items-center justify-between"><a href="/empresa/encomiendas" className="text-[#D4AF37]">← Encomiendas</a><NotificationBell/></header><h1 className="text-2xl font-bold">Comprobantes de encomiendas</h1><p className="text-sm text-zinc-300">Verifica el depósito en la cuenta receptora. Aprobar registra el abono en la caja existente; no lo registres otra vez manualmente.</p><div className="flex gap-4 text-sm text-[#D4AF37]"><a href={path}>Pendientes</a><a href={path+'?estado=todas'}>Historial</a><a href="/empresa/encomiendas">Buscar encomienda para adjuntar</a></div>
 {p.resultado&&<p role="status" className="rounded-lg border border-zinc-700 p-3">{p.resultado==='enviado'?'Comprobante guardado. Verifica el depósito y aprueba el abono.':p.resultado==='aprobado'?'Abono verificado y contabilizado.':p.resultado==='rechazado'?'Comprobante rechazado.': 'No se pudo revisar. Verifica la cotización, referencia y el ingreso real.'}</p>}
 {shipmentId&&<section className="space-y-3 rounded-xl border border-zinc-700 bg-[#181818] p-4">{selected?.data?<><h2 className="font-bold">{selected.data.codigo_env??selected.data.codigo} · {selected.data.remitente_nombre}</h2><p className="text-sm">Saldo confirmado: {balance===null?'Por verificar':'US$ '+balance.toFixed(2)} · Capturas pendientes: US$ {pendingUsd.toFixed(2)}</p>{methods?.error||pending?.error||pending?.count!==pending?.data?.length||uncovered===null?<p className="text-amber-300">No se pudo verificar el saldo o las cuentas. No registres otro pago.</p>:uncovered>0&&['Recibida','En preparación'].includes(selected.data.estado)?<ShipmentPaymentForm admin id={shipmentId} balance={uncovered} methods={methods?.data as ShippingPaymentMethod[]}/>:<p className="text-sm text-zinc-300">No hay saldo sin comprobante disponible para otro abono, o el estado no permite pagos nuevos. Revisa los comprobantes existentes.</p>}</>:<p>Encomienda no disponible.</p>}</section>}
 {r.error?<p>No se pudo cargar la bandeja.</p>:!rows.length?<p>No hay comprobantes en esta vista.</p>:rows.map(q=><article key={q.id} className="space-y-3 rounded-xl border border-zinc-700 bg-[#181818] p-4"><div className="flex justify-between gap-2"><strong>{q.shipment?.codigo_env??q.shipment?.codigo??'Encomienda'} · {q.shipment?.remitente_nombre}</strong><span className="text-[#D4AF37]">{q.status==='PENDING'?'Pendiente':q.status==='APPROVED'?'Aprobado':'Rechazado'}</span></div><p className="text-xl font-bold">{Number(q.amount).toFixed(2)} {q.currency}</p><p className="text-xs text-zinc-400">Registrado por: {q.source==='ADMIN'?'Administración':'Cliente'}</p><p className="text-sm">{q.method_snapshot?.method} · {q.method_snapshot?.label} · Ref. {q.reference}</p><a href={'/empresa/encomiendas?envio='+q.shipment_id} className="block text-sm text-[#D4AF37]">Ver saldo y movimientos de la encomienda</a><a href={path+'?envio='+q.shipment_id} className="block text-sm text-[#D4AF37]">Ver o adjuntar otro comprobante de esta encomienda</a>{q.url?<a href={q.url} target="_blank" rel="noreferrer" className="block text-sm text-[#D4AF37] underline">Ver captura privada</a>:<p className="text-red-300">Captura no disponible; no apruebes sin verificar.</p>}
 {q.status==='PENDING'&&<form action={review} className="space-y-3"><input type="hidden" name="id" value={q.id}/><label className="block text-sm">Fecha real del abono<input name="day" type="date" defaultValue={today} max={today} min="2020-01-01" required className="mt-1 w-full rounded-lg border border-zinc-700 bg-[#111] p-3"/></label><label className="block text-sm">Observación (obligatoria al rechazar)<input name="note" maxLength={300} className="mt-1 w-full rounded-lg border border-zinc-700 bg-[#111] p-3"/></label><label className="flex gap-2 text-sm"><input type="checkbox" required name="confirm"/> Confirmo mi decisión y, si apruebo, que el dinero ingresó y no está registrado previamente.</label><div className="flex gap-2"><button name="decision" value="approve" disabled={!q.url} className="rounded-lg bg-[#D4AF37] p-3 font-bold text-black disabled:opacity-40">Aprobar abono</button><button name="decision" value="reject" className="rounded-lg border border-red-500 p-3 text-red-300">Rechazar</button></div></form>}
 {q.review_note&&<p className="text-sm">{q.review_note}</p>}</article>)}</div></main>
}
