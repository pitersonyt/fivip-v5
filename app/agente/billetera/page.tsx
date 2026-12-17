import AgentStatement from '@/components/agent-statement'
import NotificationBell from '@/components/notification-bell'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import ReceiptForm from '@/components/agent-receipt-form'

const panel='rounded-xl border border-zinc-800 bg-[#181818] p-4 space-y-3'
const field='w-full rounded-lg border border-zinc-700 bg-[#101010] p-3 text-white'
const money=(x:unknown)=>Number(x??0).toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:8})
async function access(){
 const db=await createClient()
 if(!db) throw new Error('Servicio no disponible')
 const {data:{user}}=await db.auth.getUser()
 if(!user) redirect('/login')
 const {data,error}=await db.rpc('fivip_my_agent_access')
 const agent=data?.[0]
 if(error||!agent||agent.agent_status!=='active') redirect('/agente')
 return {db,agent}
}
export default async function Page({searchParams}:{searchParams:Promise<{resultado?:string}>}){
 const {db,agent}=await access()
 const {resultado}=await searchParams
 const [b,m,r,t]=await Promise.all([
 db.from('fivip_agent_receipt_balances').select('*').eq('company_id',agent.company_id).eq('agent_id',agent.agent_id),
 db.from('fivip_agent_wallet_movements').select('*').eq('company_id',agent.company_id).eq('agent_id',agent.agent_id).neq('movement_type','remittance_commission').order('created_at',{ascending:false}).limit(100),
 db.from('fivip_agent_receipts').select('*').eq('company_id',agent.company_id).eq('agent_id',agent.agent_id).order('created_at',{ascending:false}).limit(100),
 db.from('fivip_agent_receipt_terms').select('agent_id,currency_code,fee_pct').eq('company_id',agent.company_id).eq('agent_id',agent.agent_id)])
 if(b.error||m.error||r.error||t.error) throw new Error('No se pudo cargar tu billetera')
 const statuses:Record<string,string>={pending:'Pendiente',confirmed:'Aprobada',rejected:'Rechazada',voided:'Anulada'}
 const channels=[{id:'2275c67b-9869-4c73-b349-997d8faf35fb',currency:'USD'},{id:'81bb95fb-ea29-4e46-8149-4dfaa7152a1a',currency:'EUR'}]
 return <main className="fivip-responsive fivip-installed-screen min-h-dvh bg-[#101010] p-3 text-white sm:p-8"><div className="mx-auto max-w-4xl space-y-5">
 <div className="flex flex-wrap items-center justify-between gap-3"><a href="/agente" className="text-[#D4AF37]">← Panel del agente</a><NotificationBell agent/></div><h1 className="text-2xl font-bold text-[#D4AF37]">Recepciones de dinero</h1><p>{agent.display_name}</p>
 {resultado&&<p role="status" className={panel}>{resultado}</p>}
 <section className={panel}><h2 className="font-bold">Mis saldos de recepciones</h2><div className="fivip-metric-grid grid grid-cols-2 gap-3">{Array.from(new Set(['USD','USDT',...(b.data??[]).map(x=>String(x.currency_code))])).map(currency=><div key={currency} className="rounded-lg bg-[#242424] p-3"><p>{currency}</p><p className={'break-words text-lg font-bold tabular-nums sm:text-xl '+(Number(b.data?.find(x=>x.currency_code===currency)?.balance??0)<0?'text-red-400':'text-green-400')}>{money(b.data?.find(x=>x.currency_code===currency)?.balance)}</p><p className="text-xs text-zinc-400">{Number(b.data?.find(x=>x.currency_code===currency)?.balance??0)<0?'A favor de FIVIP':Number(b.data?.find(x=>x.currency_code===currency)?.balance??0)>0?'A tu favor':'Sin saldo pendiente'}</p></div>)}</div></section>
 <section className={panel}><h2 className="font-bold">Registrar recepción de dinero</h2><p className="text-sm text-zinc-400">Las recepciones se acreditan por separado de tus comisiones de remesas. El descuento de FIVIP es asignado por administración. El saldo se acredita al aprobar. Euros sujeto a disponibilidad de cuenta receptora.</p><ReceiptForm company={agent.company_id} agents={[{id:agent.agent_id,display_name:agent.display_name}]} accounts={[]} channels={channels} terms={t.data??[]} admin={false}/></section>
 <section className={panel}><h2 className="font-bold">Mis recepciones (últimas 100)</h2>{(r.data??[]).map(x=><article key={x.id} className="border-b border-zinc-800 py-3"><p>{money(x.gross_amount)} {x.currency_code} · {statuses[x.status]??x.status}</p><p className="text-xs text-zinc-400">Operación #{String(x.id).replace(/-/g,'').slice(0,8).toUpperCase()}</p><p className="text-sm text-zinc-400">{x.sender_name||'Titular no registrado'} · {x.payment_reference} · {new Date(x.created_at).toLocaleString('es-PE',{timeZone:'America/Lima'})}</p>{x.proof_path&&<p className="text-xs text-green-400">Capture adjunto</p>}{x.credited_amount!=null&&<p>Acreditación original: {money(x.credited_amount)} {x.credit_currency_code}</p>}{(x.void_reason||x.decision_reason)&&<p>{x.void_reason||x.decision_reason}</p>}</article>)}{!r.data?.length&&<p>Sin recepciones.</p>}</section>
 <section className={panel}><h2 className="font-bold text-[#D4AF37]">Estado de cuenta de recepciones</h2><AgentStatement agents={[{id:agent.agent_id,display_name:agent.display_name}]} currencies={Array.from(new Set<string>(['USD','USDT',...(b.data??[]).map(x=>String(x.currency_code))])).sort()}/></section>
 <section className={panel}><h2 className="font-bold">Movimientos de recepciones (últimos 100)</h2>{(m.data??[]).map(x=><article key={x.id} className="border-b border-zinc-800 py-2"><p>{x.description}</p>{x.movement_type==='remittance_commission'&&x.commission_original_amount!=null&&<p className="text-xs text-zinc-400">Comisión original: {money(x.commission_original_amount)} {x.commission_original_currency} · 1 USDT = {money(x.commission_per_usdt)} {x.commission_original_currency}</p>}<p className={Number(x.amount)>0?'text-green-400':'text-red-400'}>{money(x.amount)} {x.currency_code}</p><p className="text-xs text-zinc-400">{new Date(x.created_at).toLocaleString('es-PE',{timeZone:'America/Lima'})}</p></article>)}{!m.data?.length&&<p>Sin movimientos.</p>}</section>
 </div></main>
}
