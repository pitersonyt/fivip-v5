import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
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
  if(action === 'submit') {
    result = await db.rpc('fivip_submit_agent_receipt',{p_request_id:s('request'),p_agent_id:s('agent'),p_channel_id:s('channel'),p_amount:Number(s('amount')),p_reference:s('reference') || null})
  } else if(action === 'confirm') {
    result = await db.rpc('fivip_confirm_agent_receipt',{p_receipt_id:s('receipt'),p_account_id:s('account'),p_fee_pct:Number(s('fee')),p_conversion_rate:Number(s('rate'))})
  } else if(action === 'reject' || action === 'void') {
    result = await db.rpc(action === 'reject' ? 'fivip_reject_agent_receipt' : 'fivip_void_agent_receipt',{p_receipt_id:s('receipt'),p_reason:s('reason')})
  } else if(action === 'commission') {
    result = await db.rpc('fivip_set_agent_commission',{p_agent_id:s('agent'),p_channel_id:s('channel'),p_commission_pct:s('fee') === '' ? null : Number(s('fee'))})
  } else { redirect('/empresa/billeteras?resultado=Operacion%20invalida') }
  redirect('/empresa/billeteras?resultado='+encodeURIComponent(result.error?.message ?? 'Operacion registrada'))
}

export default async function Page({searchParams}:{searchParams:Promise<{resultado?:string}>}) {
  const db = await access()
  const {resultado} = await searchParams
  const [ar,cr,br,rr,wr,mr,pr] = await Promise.all([
    db.from('fivip_agents').select('id,display_name,status').eq('company_id',company),
    db.from('fivip_remittance_channels').select('id,display_name,currency_code,channel_code,receive_enabled').eq('company_id',company),
    db.from('fivip_remittance_accounts').select('id,channel_id,account_label,method_name,active,receive_enabled'),
    db.from('fivip_agent_receipts').select('*').eq('company_id',company).order('created_at',{ascending:false}).limit(100),
    db.from('fivip_agent_wallet_balances').select('*').eq('company_id',company),
    db.from('fivip_agent_wallet_movements').select('*').eq('company_id',company).order('created_at',{ascending:false}).limit(100),
    db.from('fivip_agent_commission_rules').select('*').eq('company_id',company)
  ])
  const failure = [ar,cr,br,rr,wr,mr,pr].find(r=>r.error)
  if(failure) throw new Error('No se pudieron cargar las billeteras: '+failure.error?.message)
  const agents=ar.data ?? [], channels=cr.data ?? [], accounts=br.data ?? [], receipts=rr.data ?? [], balances=wr.data ?? [], movements=mr.data ?? [], rules=pr.data ?? []
  const eligible=channels.filter(c=>c.receive_enabled && accounts.some(a=>a.channel_id===c.id && a.active && a.receive_enabled && (c.currency_code==='EUR' || (c.currency_code==='USD' && ['ZELLE','ZELLE/USD'].includes(a.method_name.trim().toUpperCase())))))
  const statuses: Record<string,string> = {pending:'Pendiente',confirmed:'Aprobada',rejected:'Rechazada',voided:'Anulada'}
  const name=(id:string)=>agents.find(a=>a.id===id)?.display_name ?? id
  return <main className="min-h-dvh bg-[#101010] text-white p-4 sm:p-8"><div className="mx-auto max-w-6xl space-y-5">
    <a href="/empresa" className="text-[#D4AF37]">← Panel empresarial</a>
    <h1 className="text-2xl font-bold text-[#D4AF37]">Billeteras y recepciones FIVIP</h1>
    {resultado && <p role="status" className={panel}>{resultado}</p>}
    <section className={panel}><h2 className="font-bold">Saldos de agentes</h2><div className="grid gap-2 sm:grid-cols-3">{balances.map(b=><div key={b.agent_id+'-'+b.currency_code} className="rounded-lg bg-[#242424] p-3"><p>{name(b.agent_id)}</p><p className="text-xl font-bold text-green-400">{money(b.balance)} {b.currency_code}</p></div>)}</div>{!balances.length && <p>Sin movimientos registrados.</p>}</section>
    <section className={panel}><h2 className="font-bold">Nueva recepción</h2>{!eligible.length && <p>No hay cuentas receptoras habilitadas.</p>}<form action={operate} className="grid gap-3 sm:grid-cols-2">
    <input type="hidden" name="action" value="submit"/><input type="hidden" name="request" value={crypto.randomUUID()}/>
    <label>Agente<select required name="agent" className={field}>{agents.filter(a=>a.status==='active').map(a=><option key={a.id} value={a.id}>{a.display_name}</option>)}</select></label>
    <label>Canal<select required name="channel" className={field}>{eligible.map(c=><option key={c.id} value={c.id}>{c.currency_code==='USD'?'Zelle (USD)':'Euros → USDT'}</option>)}</select></label>
    <label>Monto recibido<input required name="amount" type="number" min=".01" step=".01" className={field}/></label>
    <label>Referencia<input required name="reference" minLength={3} maxLength={150} className={field}/></label>
    {eligible.length>0 && <SubmitButton label="Registrar recepción" pendingLabel="Registrando..." className={button}/>}</form></section>
    <details className={panel}><summary className="cursor-pointer font-bold text-zinc-400">Configuración avanzada · comisiones por agente y canal</summary><form action={operate} className="grid gap-3 sm:grid-cols-2"><input type="hidden" name="action" value="commission"/><label>Agente<select name="agent" className={field}>{agents.map(a=><option key={a.id} value={a.id}>{a.display_name}</option>)}</select></label><label>Canal<select name="channel" className={field}>{channels.map(c=><option key={c.id} value={c.id}>{c.display_name}</option>)}</select></label><label>Porcentaje (vacío restaura general)<input name="fee" type="number" min="0" max="99.9999" step=".0001" className={field}/></label><SubmitButton label="Guardar comisión" pendingLabel="Guardando..." className={button}/></form>{rules.map(r=><p key={r.agent_id+r.channel_id} className="text-sm">{name(r.agent_id)} · {channels.find(c=>c.id===r.channel_id)?.display_name} · {r.commission_pct}%</p>)}</details>
    <section className={panel}><h2 className="font-bold">Recepciones (últimas 100)</h2>{[...receipts].sort((a,b)=>Number(b.status==='pending')-Number(a.status==='pending')).map(r=><article key={r.id} className="rounded-lg border border-zinc-700 p-3 space-y-3"><p className="font-bold">{name(r.agent_id)} · {money(r.gross_amount)} {r.currency_code} · {statuses[r.status] ?? r.status}</p><p className="text-sm text-zinc-400">{r.payment_reference} · {new Date(r.created_at).toLocaleString('es-PE',{timeZone:'America/Lima'})}</p>{r.credited_amount!=null && <p className="text-green-400">Acreditación: {money(r.credited_amount)} {r.credit_currency_code} · Comisión: {money(r.fee_amount)} {r.currency_code}</p>}
    {r.status==='pending' && <><form action={operate} className="grid gap-2 sm:grid-cols-2"><input type="hidden" name="action" value="confirm"/><input type="hidden" name="receipt" value={r.id}/><label>Cuenta receptora<select name="account" required className={field}>{accounts.filter(a=>a.channel_id===r.channel_id && a.active && a.receive_enabled && (r.currency_code==='EUR'||['ZELLE','ZELLE/USD'].includes(a.method_name.trim().toUpperCase()))).map(a=><option key={a.id} value={a.id}>{a.account_label}</option>)}</select></label><label>Comisión (%)<input name="fee" required type="number" min="0" max="99.9999" step=".0001" defaultValue={r.currency_code==='USD'?5:undefined} className={field}/></label>{r.currency_code==='USD'?<input type="hidden" name="rate" value="1"/>:<label>Tasa EUR → USDT<input name="rate" required type="number" min=".0000000001" max="100" step=".0000000001" placeholder="USDT por euro" className={field}/></label>}<SubmitButton label="Aprobar y acreditar" pendingLabel="Aprobando..." className={button}/></form></>}
    {(r.status==='pending'||r.status==='confirmed') && <details><summary className="cursor-pointer text-sm text-red-400">{r.status==='pending'?'Rechazar recepción':'Anular recepción'}</summary><form action={operate} className="flex flex-wrap gap-2"><input type="hidden" name="action" value={r.status==='pending'?'reject':'void'}/><input type="hidden" name="receipt" value={r.id}/><input name="reason" required minLength={3} maxLength={300} placeholder="Motivo" className={field}/><SubmitButton label={r.status==='pending'?'Rechazar':'Anular y revertir'} pendingLabel="Procesando..." className="rounded-lg border border-red-600 px-3 py-2 text-red-400"/></form></details>}</article>)}{!receipts.length && <p>Sin recepciones.</p>}</section>
    <details className={panel}><summary className="cursor-pointer font-bold">Historial de movimientos (últimos 100)</summary>{movements.map(m=><p key={m.id} className="border-b border-zinc-800 py-2">{name(m.agent_id)} · {m.description} · {money(m.amount)} {m.currency_code}</p>)}</details>
  </div></main>
}
