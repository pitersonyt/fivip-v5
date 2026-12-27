import {redirect} from 'next/navigation'
import {createClient} from '@/lib/supabase/server'
import {isCustomer} from '@/lib/customer-access'
import {BrandLogo} from '@/components/brand-logo'
import CustomerReceipt from '@/components/cliente/customer-receipt'
import CustomerRequestRefresh from '@/components/cliente/request-refresh'
import CustomerPayment from '@/components/cliente/customer-payment'
export const dynamic='force-dynamic'
const status:Record<string,string>={AWAITING_PAYMENT:'Pendiente de pago y capture',PENDING_REVIEW:'Capture recibido · Pendiente de verificación',IN_REVIEW:'En revisión',REJECTED:'Rechazada',PROCESSING:'Pago verificado · En proceso',COMPLETED:'Comprobante disponible'}
export default async function Page(){
 const db=await createClient();if(!db||!(await isCustomer(db)))redirect('/login')
 const {data:{user}}=await db.auth.getUser();if(!user)redirect('/login')
 const {data,error}=await db.from('fivip_customer_remittance_requests').select('id,created_at,gross_amount,origin_currency,destination_amount,destination_currency,beneficiary_name,status,review_note,receipt_path,receipt_sent_at,receipt_seen_at,payment_instructions,payment_proof_path,quote_expires_at').eq('customer_id',user.id).order('created_at',{ascending:false}).limit(100)
 return <main className="min-h-dvh bg-[#101010] p-4 text-white"><div className="mx-auto max-w-4xl space-y-4"><header className="flex items-center justify-between"><BrandLogo/><a href="/cliente" className="text-[#D4AF37]">← Inicio</a></header><CustomerRequestRefresh/><h1 className="text-2xl font-bold">Mis solicitudes de remesas</h1><p className="text-sm text-zinc-400">Consulta el estado de cada solicitud. Los importes son estimados hasta la confirmación de FIVIP.</p><a href="/cliente/remesas" className="inline-block rounded-xl bg-[#D4AF37] p-3 font-bold text-black">Nueva remesa</a>{error?<p role="alert">No se pudieron cargar las solicitudes.</p>:!data?.length?<p className="rounded-xl bg-[#181818] p-5">Todavía no tienes solicitudes.</p>:data.map(r=><article id={r.id} key={r.id} className="space-y-2 rounded-xl border border-zinc-700 bg-[#181818] p-4"><p className="font-bold text-[#D4AF37]">{status[r.status]??r.status}</p><p>{r.gross_amount} {r.origin_currency} → {r.destination_amount} {r.destination_currency}</p><p>Beneficiario: {r.beneficiary_name}</p><p className="text-xs text-zinc-400">{new Date(r.created_at).toLocaleString('es-PE',{timeZone:'America/Lima'})} · {r.id}</p>{r.review_note&&<p className="text-sm">{r.review_note}</p>}{r.status==='AWAITING_PAYMENT'&&<CustomerPayment id={r.id} amount={String(r.gross_amount)} currency={r.origin_currency} instructions={r.payment_instructions} expiresAt={r.quote_expires_at}/>}{r.payment_proof_path&&<p className="text-sm text-green-300">Capture de pago enviado a FIVIP</p>}{r.status==='COMPLETED'&&r.receipt_path&&<CustomerReceipt key={r.receipt_path} id={r.id} path={r.receipt_path} seen={Boolean(r.receipt_seen_at)}/>}</article>)}</div></main>
}
