'use client'
import {useState,useRef} from 'react'
import {makeStatementXlsx} from '@/lib/statement-xlsx'
import {createClient} from '@/lib/supabase/client'
type Agent={id:string,display_name:string}
type Summary={currency_code:string,opening_balance:string,closing_balance:string,current_balance:string,credits:string,debits:string,recorded_remittance_commissions:string,net_receipt_movements:string,movement_count:number}
type Movement={id:string,currency_code:string,movement_type:string,amount:string,description:string,created_at:string,receipt_id:string|null,remittance_id:string|null}
type Report={agent_id:string,from:string,to:string,total_rows:number,summary:Summary[],movements:Movement[]}
type Filters={agent:string,from:string,to:string,currency:string}
const field='w-full rounded-lg border border-zinc-700 bg-[#101010] p-2 text-white'
const btn='rounded-lg border border-[#D4AF37]/50 px-3 py-2 text-[#D4AF37] disabled:opacity-40'
const labels:Record<string,string>={receipt_credit:'Recepción acreditada',receipt_reversal:'Recepción anulada',remittance_commission:'Comisión de remesa',settlement_payment:'Pago al agente',settlement_collection:'Cobro al agente',settlement_payment_reversal:'Anulación de pago al agente',settlement_collection_reversal:'Anulación de cobro al agente'}
const money=(v:string)=>Number(v).toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:8})
const stamp=(v:string)=>new Date(v).toLocaleString('es-PE',{timeZone:'America/Lima'})
const columns=['Moneda','Saldo inicial','Ingresos','Egresos','Comisiones de remesas','Recepciones netas','Saldo final','Saldo actual']
const movementColumns=['Fecha Lima','Tipo','Moneda','Importe','Descripción','Código']
const summaryRow=(s:Summary)=>[s.currency_code,s.opening_balance,s.credits,s.debits,s.recorded_remittance_commissions,s.net_receipt_movements,s.closing_balance,s.current_balance]
const movementRow=(m:Movement)=>[stamp(m.created_at),labels[m.movement_type]??m.movement_type,m.currency_code,m.amount,m.description??'',m.receipt_id??m.remittance_id??m.id]
const csvCell=(v:string)=>'"'+(/^[=+@\-\t\r\n]/.test(v)&&! /^-?\d+(\.\d+)?$/.test(v)?"'"+v:v).replace(/"/g,'""')+'"'
function dateLima(){return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Lima',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())}
export default function AgentStatement({agents,currencies}:{agents:Agent[],currencies:string[]}){
 const today=dateLima()
 const [filters,setFilters]=useState<Filters>({agent:agents[0]?.id??'',from:today.slice(0,7)+'-01',to:today,currency:''})
 const [report,setReport]=useState<Report|null>(null),[applied,setApplied]=useState<Filters|null>(null),[offset,setOffset]=useState(0)
 const [busy,setBusy]=useState(false),[error,setError]=useState('')
 const running=useRef(false)
 const set=(key:keyof Filters,value:string)=>setFilters(prev=>({...prev,[key]:value}))
 const name=(id:string)=>agents.find(a=>a.id===id)?.display_name??id
 async function query(f:Filters,start:number,limit:number):Promise<Report>{
  const db=createClient()
  const {data,error}=await db.rpc('fivip_agent_receipt_statement',{p_agent_id:f.agent,p_from:f.from,p_to:f.to,p_currency:f.currency||null,p_offset:start,p_limit:limit})
  if(error||!data)throw Error(error?.message??'No se pudo obtener el reporte')
  return data as Report
 }
 async function load(start:number,f:Filters){
  if(running.current)return
  running.current=true;setBusy(true);setError('')
  try{if(!f.agent||!f.from||!f.to||f.from>f.to)throw Error('Selecciona el agente y un período válido')
   const result=await query(f,start,100);setReport(result);setApplied({...f});setOffset(start)
  }catch(e){setError(e instanceof Error?e.message:'Error de consulta')}finally{setBusy(false);running.current=false}
 }
 async function exportReport(kind:'xlsx'|'csv'|'pdf'){
  if(!applied||running.current)return
  const f={...applied}
  const win=kind==='pdf'?window.open('','_blank'):null
  if(kind==='pdf'&&!win){setError('Permite ventanas emergentes para imprimir el reporte');return}
  running.current=true;setBusy(true);setError('')
  try{
   const first=await query(f,0,500)
   if(first.total_rows>10000)throw Error('Selecciona un período más corto (máximo 10.000 movimientos por descarga)')
   const all=[...first.movements]
   for(let i=500;i<first.total_rows;i+=500){const page=await query(f,i,500);if(page.total_rows!==first.total_rows)throw Error('El historial cambió. Genera nuevamente el reporte.');all.push(...page.movements)}
   if(all.length!==first.total_rows||new Set(all.map(m=>m.id)).size!==all.length)throw Error('El historial cambió. Genera nuevamente el reporte.')
   const heading=['FIVIP PRO - Estado de recepciones',name(f.agent),f.from+' a '+f.to,'Hora de Lima']
   const rows=[...heading.map(x=>[x]),[],columns,...first.summary.map(summaryRow),[],movementColumns,...all.map(movementRow)]
   if(kind==='xlsx'){
    const data=makeStatementXlsx([
     {name:'Resumen financiero',rows:[...heading.map(x=>[x]),columns,...first.summary.map(summaryRow)],header:5,numeric:[1,2,3,4,5,6,7],widths:[22,21,20,20,26,24,21,21]},
     {name:'Movimientos',rows:[...heading.map(x=>[x]),movementColumns,...all.map(movementRow)],header:5,numeric:[3],widths:[24,32,12,22,52,40]}
    ])
    const blob=new Blob([data],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='FIVIP-estado-cuenta-'+f.from+'-'+f.to+'.xlsx';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)
   }else if(kind==='csv'){
    const blob=new Blob(['\uFEFF'+rows.map(row=>row.map(csvCell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'})
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='FIVIP-estado-cuenta-'+f.from+'-'+f.to+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
   }else if(win){
    const doc=win.document;doc.title='FIVIP PRO - Estado de cuenta';doc.documentElement.lang='es';doc.body.replaceChildren()
    const css=doc.createElement('style');css.textContent='body{font:12px Arial,sans-serif;color:#222;padding:16px}h1{color:#806219}table{border-collapse:collapse;width:100%;margin:15px 0}td,th{border:1px solid #ccc;padding:6px;text-align:left;overflow-wrap:anywhere}th{background:#eee}tr{break-inside:avoid}thead{display:table-header-group}@page{size:A4 landscape;margin:12mm}@media print{button{display:none}}';doc.head.append(css)
    heading.forEach((v,i)=>{const el=doc.createElement(i===0?'h1':'p');el.textContent=v;doc.body.append(el)})
    function table(head:string[],data:string[][]){const t=doc.createElement('table'),h=t.createTHead().insertRow();head.forEach(v=>{const th=doc.createElement('th');th.textContent=v;h.append(th)});const body=t.createTBody();data.forEach(row=>{const tr=body.insertRow();row.forEach(v=>{tr.insertCell().textContent=v})});doc.body.append(t)}
    table(columns,first.summary.map(summaryRow));table(movementColumns,all.map(movementRow))
    const button=doc.createElement('button');button.textContent='Imprimir / guardar PDF';button.onclick=()=>win.print();doc.body.prepend(button);win.focus()
   }
  }catch(e){win?.close();setError(e instanceof Error?e.message:'No se pudo exportar')}finally{setBusy(false);running.current=false}
 }
 return <div className="space-y-4">
 <form onSubmit={e=>{e.preventDefault();void load(0,filters)}} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
 {agents.length>1&&<label>Agente<select className={field} value={filters.agent} onChange={e=>set('agent',e.target.value)}>{agents.map(a=><option key={a.id} value={a.id}>{a.display_name}</option>)}</select></label>}
 <label>Desde<input className={field} required type="date" value={filters.from} onChange={e=>set('from',e.target.value)}/></label>
 <label>Hasta<input className={field} required type="date" value={filters.to} onChange={e=>set('to',e.target.value)}/></label>
 <label>Moneda<select className={field} value={filters.currency} onChange={e=>set('currency',e.target.value)}><option value="">Todas</option>{currencies.map(c=><option key={c} value={c}>{c}</option>)}</select></label>
 <button disabled={busy||!filters.agent} className="rounded-lg bg-[#D4AF37] p-2 font-bold text-black disabled:opacity-50">{busy?'Procesando…':'Consultar estado de cuenta'}</button>
 </form>
 {error&&<p role="alert" className="text-red-400">{error}</p>}
 {report&&applied&&<><p className="text-sm text-zinc-400">{name(applied.agent)} · {applied.from} a {applied.to} · {report.total_rows} movimientos</p>
 <div className="grid gap-3 md:grid-cols-2">{report.summary.map(s=><div key={s.currency_code} className="rounded-lg bg-zinc-800 p-3"><h3 className="font-bold text-[#D4AF37]">{s.currency_code}</h3>{columns.slice(1).map((label,i)=><div key={label} className="flex justify-between gap-2 text-sm"><span>{label}</span><strong>{money(summaryRow(s)[i+1])}</strong></div>)}<p className="mt-2 text-sm">{Number(s.current_balance)>0?'Saldo a favor del agente':Number(s.current_balance)<0?'Saldo a favor de FIVIP':'Sin saldo pendiente'}</p></div>)}</div>
 <div className="flex flex-wrap gap-2"><button disabled={busy} className={btn} onClick={()=>void exportReport('xlsx')}>Descargar Excel (.xlsx)</button><button disabled={busy} className={btn} onClick={()=>void exportReport('csv')}>CSV</button><button disabled={busy} className={btn} onClick={()=>void exportReport('pdf')}>Imprimir / PDF</button></div>
 <div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead><tr>{movementColumns.slice(0,5).map(c=><th className="p-2 text-zinc-400" key={c}>{c}</th>)}</tr></thead><tbody>{report.movements.map(m=><tr key={m.id} className="border-t border-zinc-700">{movementRow(m).slice(0,5).map((v,i)=><td key={i} className="p-2">{i===3?money(v):v}</td>)}</tr>)}</tbody></table></div>
 <div className="flex items-center justify-between gap-2"><button className={btn} disabled={busy||offset===0} onClick={()=>void load(Math.max(0,offset-100),applied)}>Anterior</button><span className="text-xs">{report.total_rows?offset+1:0}–{Math.min(offset+100,report.total_rows)} de {report.total_rows}</span><button className={btn} disabled={busy||offset+100>=report.total_rows} onClick={()=>void load(offset+100,applied)}>Siguiente</button></div>
 <p className="text-xs text-zinc-400">Este estado de cuenta contiene exclusivamente recepciones y sus liquidaciones. Las comisiones de remesas se consultan por separado.</p></>}
 </div>
}
