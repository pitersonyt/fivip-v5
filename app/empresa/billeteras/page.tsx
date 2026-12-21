import {queuePage,queueRange,queueCount} from '@/lib/remittance-queue'
import {QueuePagination} from '@/components/remittance-queue-pagination'
import { randomUUID } from 'node:crypto'
import SettlementForm from '@/components/agent-settlement-form'
import AgentStatement from '@/components/agent-statement'
import NotificationBell from '@/components/notification-bell'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import ReceiptForm from '@/components/agent-receipt-form'
import { SubmitButton } from '@/components/ui/submit-button'

const company = '4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'
const field = 'w-full rounded-lg border border-zinc-700 bg-[#101010] p-2 text-white'
const button = 'rounded-lg bg-[#D4AF37] px-4 py-2 font-bold text-black'
const panel = 'rounded-xl border border-zinc-800 bg-[#181818] p-4 space-y-3'
const money = (x: unknown) => Number(x ?? 0).toLocaleString('es-PE',{maximumFractionDigits:8,minimumFractionDigits:2})

async function access() {
  const db = await createClient()
  if (!db) throw new Error('Servicio no disponible')
  const {data:{user}} = await db.auth.getUser()
  if (!user) redirect('/login')
  const {data,error} = await db.rpc('fivip_can_manage_company',{p_company_id:company})
  if(error || data !== true) redirect('/empresa')
  return db
}

async function operate(form: FormData) {
  'use server'
  const db = await access()
  const s = (k:string) => String(form.get(k) ?? '').trim()
  const action = s('action')
  let result
  if(action === 'confirm') {
    result = await db.rpc('fivip_confirm_agent_receipt',{p_receipt_id:s('receipt'),p_account_id:s('account'),p_fee_pct:Number(s('fee')),p_conversion_rate:Number(s('rate'))})
  } else if(action === 'reject' || action === 'void') {
    result = await db.rpc(action === 'reject' ? 'fivip_reject_agent_receipt' : 'fivip_void_agent_receipt',{p_receipt_id:s('receipt'),p_reason:s('reason')})
  } else if(action === 'reverse_settlement') {
    result = await db.rpc('fivip_reverse_agent_settlement',{p_request_id:s('request_id'),p_movement_id:s('movement_id'),p_reason:s('reason')})
  } else if(action === 'commission') {
    result = await db.rpc('fivip_set_receipt_fee',{p_agent_id:s('agent'),p_currency:s('currency'),p_fee:Number(s('fee'))})
  } else { redirect('/empresa/billeteras?resultado=Operacion%20invalida') }
  redirect('/empresa/billeteras?resultado='+encodeURIComponent(result.error?.message ?? 'Operacion registrada'))
}

export default async function Page({searchParams}:{searchParams:Promise<{resultado?:string;agente?:string;estado?:string;pagina?:string}>}) {
  const db = await access()
  const {resultado,agente,estado,pagina} = await searchParams
  const pending=estado==='pendientes',page=queuePage(pagina),range=queueRange(page)
  if(agente&&!/^[0-9a-f-]{36}$/i.test(agente))redirect('/empresa/agentes')
  let agentQuery=db.from('fivip_agents').select('id,display_name,status').eq('company_id',company)
  let receiptQuery=db.from('fivip_agent_receipts').select('*',{count:'exact'}).eq('company_id',company)
  if(pending)receiptQuery=receiptQuery.eq('status','pending')
  let balanceQuery=db.from('fivip_agent_receipt_balances').select('*').eq('company_id',company)
  let movementQuery=db.from('fivip_agent_wallet_movements').select('*').eq('company_id',company).neq('movement_type','remittance_commission')
  let rulesQuery=db.from('fivip_agent_receipt_terms').select('*').eq('company_id',company)
  if(agente){agentQuery=agentQuery.eq('id',agente);receiptQuery=receiptQuery.eq('agent_id',agente);balanceQuery=balanceQuery.eq('agent_id',agente);movementQuery=movementQuery.eq('agent_id',agente);rulesQuery=rulesQuery.eq('agent_id',agente)}
  const [ar,cr,br,rr,wr,mr,pr] = await Promise.all([
    agentQuery,
    db.from('fivip_remittance_channels').select('id,display_name,currency_code,channel_code,receive_enabled').eq('company_id',company),
    db.from('fivip_remittance_accounts').select('id,channel_id,account_label,method_name,active,receive_enabled'),
    receiptQuery.order('created_at',{ascending:pending}).order('id',{ascending:pending}).range(range.from,range.to),
    balanceQuery,
    movementQuery.order('created_at',{ascending:false}).limit(100),
    rulesQuery
  ])
  const failure = [ar,cr,br,rr,wr,mr,pr].find(r=>r.error)
  if(failure) throw new Error('No se pudieron cargar las billeteras: '+failure.error?.message)
  const agents=ar.data ?? [], channels=cr.data ?? [], accounts=br.data ?? [], receipts=rr.data ?? [], balances=wr.data ?? [], movements=mr.data ?? [], rules=pr.data ?? []
  if(agente&&!agents.length)redirect('/empresa/agentes')
  const eligible=channels.filter(c=>c.receive_enabled && accounts.some(a=>a.channel_id===c.id && a.active && a.receive_enabled && (c.currency_code==='EUR' || (c.currency_code==='USD' && ['ZELLE','ZELLE/USD'].includes(a.method_name.trim().toUpperCase())))))
  const proofLinks = new Map<string,string>()
  await Promise.all(receipts.filter(r=>r.proof_path).map(async r=>{
    const {data}=await db.storage.from('fivip-agent-proofs').createSignedUrl(r.proof_path,300)
    if(data?.signedUrl)proofLinks.set(r.id,data.signedUrl)
  }))
  const statuses: Record<string,string> = {pending:'Pendiente',confirmed:'Aprobada',rejected:'Rechazada',voided:'Anulada'}
  const name=(id:string)=>agents.find(a=>a.id===id)?.display_name ?? id
  return <main className="min-h-dvh bg-[#101010] text-white p-4 sm:p-8"><div className="mx-auto max-w-6xl space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><a href={agente?"/empresa/agentes?agente="+encodeURIComponent(agente):"/empresa/agentes"} className="text-[#D4AF37]">← Panel de agentes</a><NotificationBell /></div>
    <h1 className="text-2xl font-bold text-[#D4AF37]">Recepciones de agentes · Zelle y euros</h1>
    {agente&&<div className="flex flex-wrap justify-between gap-2 rounded-xl border border-[#D4AF37]/30 p-3"><strong>{name(agente)}</strong><a href="/empresa/billeteras" className="text-sm text-[#D4AF37]">Ver todos</a></div>}
    {resultado && <p role="status" className={panel}>{resultado}</p>}
    <section className={panel}><h2 className="font-bold">Saldos de recepciones</h2><div className="grid gap-2 sm:grid-cols-3">{balances.map(b=><div key={b.agent_id+'-'+b.currency_code} className="rounded-lg bg-[#242424] p-3"><p>{name(b.agent_id)}</p><p className={"text-xl font-bold "+(Number(b.balance)<0?"text-red-400":"text-green-400")}>{money(b.balance)} {b.currency_code}</p><p className="text-xs text-zinc-400">{Number(b.balance)>0?"A favor del agente":Number(b.balance)<0?"A favor de FIVIP":"Sin saldo pendiente"}</p></div>)}</div>{!balances.length && <p>Sin movimientos registrados.</p>}</section>
    <a href={"/empresa/comisiones"+(agente?"?agente="+encodeURIComponent(agente):"")} className="block text-[#D4AF37] underline">Ir a comisiones de remesas (módulo separado)</a>
    <details className={panel}><summary className="cursor-pointer font-bold text-[#D4AF37]">Pagos y liquidaciones</summary><SettlementForm agents={agents.map(a=>({id:a.id,display_name:a.display_name}))} balances={balances} accounts={accounts.filter(a=>a.active&&channels.some(c=>c.id===a.channel_id)).map(a=>({id:a.id,account_label:a.account_label,currency_code:channels.find(c=>c.id===a.channel_id)!.currency_code}))}/></details>
    <details className={panel}><summary className="cursor-pointer font-bold text-[#D4AF37]">Estado de cuenta y reportes</summary><AgentStatement agents={agents.map(a=>({id:a.id,display_name:a.display_name}))} currencies={Array.from(new Set<string>([...balances.map(b=>String(b.currency_code)),...channels.map(c=>String(c.currency_code))])).sort()}/></details>
    <section className={panel}><h2 className="font-bold">Registrar y acreditar recepción</h2>{!eligible.length?<p>No hay cuentas receptoras habilitadas.</p>:<ReceiptForm company={company} admin={true} agents={agents.filter(a=>a.status==='active').map(a=>({id:a.id,display_name:a.display_name}))} channels={eligible.map(c=>({id:c.id,currency:c.currency_code}))} accounts={accounts.filter(a=>a.active&&a.receive_enabled&&eligible.some(c=>c.id===a.channel_id&&(c.currency_code==='EUR'||['ZELLE','ZELLE/USD'].includes(a.method_name.trim().toUpperCase())))).map(a=>({id:a.id,channel_id:a.channel_id,account_label:a.account_label,currency:eligible.find(c=>c.id===a.channel_id)!.currency_code}))} terms={rules}/>}</section>
    <details className={panel}><summary className="cursor-pointer font-bold text-zinc-400">Configurar comisión de recepción por agente</summary><form action={operate} className="grid gap-3 sm:grid-cols-2"><input type="hidden" name="action" value="commission"/><label>Agente<select required name="agent" className={field}>{agents.map(a=><option key={a.id} value={a.id}>{a.display_name}</option>)}</select></label><label>Moneda<select name="currency" className={field}><option value="USD">Zelle USD</option><option value="EUR">Euros</option></select></label><label>Porcentaje<input required name="fee" type="number" min="0" max="99.9999" step=".0001" defaultValue={5} className={field}/></label><SubmitButton label="Guardar comisión" pendingLabel="Guardando..." className={button}/></form>{agents.map(a=><p key={a.id} className="text-sm">{a.display_name} · Zelle: {rules.find(r=>r.agent_id===a.id&&r.currency_code==='USD')?.fee_pct??5}% · EUR: {rules.find(r=>r.agent_id===a.id&&r.currency_code==='EUR')?.fee_pct??'Por definir'}</p>)}</details>
    <section className={panel}><h2 className="font-bold">Recepciones</h2><div className="flex flex-wrap gap-2 text-sm"><a href={'/empresa/billeteras?'+new URLSearchParams({estado:'pendientes',...(agente?{agente}:{})})} aria-current={pending?'page':undefined} className={'rounded-lg border px-3 py-2 '+(pending?'border-[#D4AF37] text-[#D4AF37]':'border-zinc-600')}>Pendientes · primero las antiguas</a><a href={'/empresa/billeteras?'+new URLSearchParams({estado:'todas',...(agente?{agente}:{})})} aria-current={!pending?'page':undefined} className={'rounded-lg border px-3 py-2 '+(!pending?'border-[#D4AF37] text-[#D4AF37]':'border-zinc-600')}>Todas</a></div><QueuePagination page={page} count={queueCount(rr)} base="/empresa/billeteras" params={{estado:pending?'pendientes':'todas',...(agente?{agente}:{})}}/>{[...receipts].sort((a,b)=>Number(b.status==='pending')-Number(a.status==='pending')).map(r=><article key={r.id} className="rounded-lg border border-zinc-700 p-3 space-y-3"><p className="font-bold">{name(r.agent_id)} · {money(r.gross_amount)} {r.currency_code} · {statuses[r.status] ?? r.status}</p><p className="text-xs text-zinc-400">Operación #{String(r.id).replace(/-/g,'').slice(0,8).toUpperCase()}</p><p className="text-sm text-zinc-400">{r.sender_name || 'Titular no registrado'} · {r.payment_reference} · {new Date(r.created_at).toLocaleString('es-PE',{timeZone:'America/Lima'})}</p>{r.proof_path && (proofLinks.has(r.id)?<a className="inline-block text-[#D4AF37] underline" href={proofLinks.get(r.id)} target="_blank" rel="noreferrer">Ver capture</a>:<p className="text-amber-400">Capture no disponible</p>)}{r.credited_amount!=null && <p className="text-green-400">Acreditación: {money(r.credited_amount)} {r.credit_currency_code} · Comisión: {money(r.fee_amount)} {r.currency_code}</p>}
    {r.status==='pending' && <><form action={operate} className="grid gap-2 sm:grid-cols-2"><input type="hidden" name="action" value="confirm"/><input type="hidden" name="receipt" value={r.id}/><label>Cuenta receptora<select name="account" required className={field}>{accounts.filter(a=>a.channel_id===r.channel_id && a.active && a.receive_enabled && (r.currency_code==='EUR'||['ZELLE','ZELLE/USD'].includes(a.method_name.trim().toUpperCase()))).map(a=><option key={a.id} value={a.id}>{a.account_label}</option>)}</select></label><label>Comisión (%)<input name="fee" required type="number" min="0" max="99.9999" step=".0001" defaultValue={rules.find(t=>t.agent_id===r.agent_id&&t.currency_code===r.currency_code)?.fee_pct??(r.currency_code==='USD'?5:undefined)} className={field}/></label>{r.currency_code==='USD'?<input type="hidden" name="rate" value="1"/>:<label>Tasa EUR → USDT<input name="rate" required type="number" min=".0000000001" max="100" step=".0000000001" placeholder="USDT por euro" className={field}/></label>}<SubmitButton label="Aprobar y acreditar" pendingLabel="Aprobando..." className={button}/></form></>}
    {(r.status==='pending'||r.status==='confirmed') && <details><summary className="cursor-pointer text-sm text-red-400">{r.status==='pending'?'Rechazar recepción':'Anular recepción'}</summary><form action={operate} className="flex flex-wrap gap-2"><input type="hidden" name="action" value={r.status==='pending'?'reject':'void'}/><input type="hidden" name="receipt" value={r.id}/><input name="reason" required minLength={3} maxLength={300} placeholder="Motivo" className={field}/><SubmitButton label={r.status==='pending'?'Rechazar':'Anular y revertir'} pendingLabel="Procesando..." className="rounded-lg border border-red-600 px-3 py-2 text-red-400"/></form></details>}</article>)}{!receipts.length && <p>Sin recepciones.</p>}</section>
    <details className={panel}><summary className="cursor-pointer font-bold">Historial de movimientos (últimos 100)</summary>{movements.map(m=><article key={m.id} className="border-b border-zinc-800 py-3 space-y-2"><p>{name(m.agent_id)} · {m.description} · {money(m.amount)} {m.currency_code}</p><p className="text-xs text-zinc-400">{new Date(m.created_at).toLocaleString('es-PE',{timeZone:'America/Lima'})} · #{String(m.id).replace(/-/g,'').slice(0,8).toUpperCase()}</p>{['settlement_payment','settlement_collection'].includes(m.movement_type)&&Object.prototype.hasOwnProperty.call(m,'settlement_reversal_of')&&(movements.some(x=>x.settlement_reversal_of===m.id)?<p className="text-amber-400 text-sm">Liquidación anulada</p>:<details><summary className="cursor-pointer text-sm text-red-400">Anular liquidación</summary><form action={operate} className="space-y-2"><input type="hidden" name="action" value="reverse_settlement"/><input type="hidden" name="request_id" value={randomUUID()}/><input type="hidden" name="movement_id" value={m.id}/><p className="text-xs text-zinc-400">Revierte la billetera y la cuenta bancaria original. Solo para corregir una operación registrada por error.</p><input name="reason" required minLength={3} maxLength={180} placeholder="Motivo de anulación" className={field}/><SubmitButton label="Confirmar anulación" pendingLabel="Anulando..." className="rounded-lg border border-red-600 px-3 py-2 text-red-400"/></form></details>)}</article>)}</details>
  </div></main>
}
