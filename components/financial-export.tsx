'use client'
import {useState} from 'react'
type Sheet={name:string;rows:string[][];header:number;numeric:number[];widths:number[]}
export default function FinancialExport({sheets,from,to}:{sheets:Sheet[];from:string;to:string}){
 const [error,setError]=useState(''),[exporting,setExporting]=useState(false)
 async function excel(){
  if(exporting)return
  setError('');setExporting(true)
  try{
   const {makeStatementXlsx}=await import('@/lib/statement-xlsx')
   const data=makeStatementXlsx(sheets),blob=new Blob([data],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
   const url=URL.createObjectURL(blob),a=document.createElement('a')
   a.href=url;a.download='FIVIP-finanzas-'+from+'-'+to+'.xlsx';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)
  }catch(e){setError(e instanceof Error?e.message:'No se pudo exportar')}finally{setExporting(false)}
 }
 function pdf(){
  setError('')
  const win=window.open('','_blank')
  if(!win){setError('Permite las ventanas emergentes para guardar PDF');return}
  try{
   const doc=win.document;doc.title='FIVIP PRO - Finanzas';doc.documentElement.lang='es';doc.body.replaceChildren()
   const style=doc.createElement('style');style.textContent='body{font:11px Arial,sans-serif;color:#222;padding:12px}h1,h2{color:#806219}table{border-collapse:collapse;width:100%;margin-bottom:18px;table-layout:auto}th,td{border:1px solid #ccc;padding:5px;text-align:left;overflow-wrap:anywhere}th{background:#eee}thead{display:table-header-group}tr{break-inside:avoid}.section{break-before:page}.section:first-of-type{break-before:auto}@page{size:A4 landscape;margin:12mm}@media print{button{display:none}}';doc.head.append(style)
   const title=doc.createElement('h1');title.textContent='FIVIP PRO — Finanzas y rentabilidad';doc.body.append(title)
   const period=doc.createElement('p');period.textContent='Período: '+from+' a '+to+' · Hora de Lima';doc.body.append(period)
   for(const sheet of sheets){
    const section=doc.createElement('section');section.className='section';const heading=doc.createElement('h2');heading.textContent=sheet.name;section.append(heading)
    sheet.rows.slice(0,sheet.header-1).forEach(row=>{const p=doc.createElement('p');p.textContent=row.join(' · ');section.append(p)})
    const t=doc.createElement('table'),head=t.createTHead().insertRow()
    ;(sheet.rows[sheet.header-1]??[]).forEach(v=>{const th=doc.createElement('th');th.textContent=v;head.append(th)})
    const body=t.createTBody();sheet.rows.slice(sheet.header).forEach(row=>{const tr=body.insertRow();row.forEach(v=>{tr.insertCell().textContent=v})})
    section.append(t);doc.body.append(section)
   }
   const b=doc.createElement('button');b.textContent='Imprimir / guardar PDF';b.onclick=()=>win.print();doc.body.prepend(b);win.focus()
  }catch(e){win.close();setError(e instanceof Error?e.message:'No se pudo preparar PDF')}
 }
 return <div className="space-y-2"><div className="flex flex-wrap gap-2"><button type="button" onClick={excel} disabled={exporting} className="rounded-lg bg-[#D4AF37] px-4 py-2 font-bold text-black disabled:opacity-50">{exporting?'Preparando Excel…':'Descargar Excel (.xlsx)'}</button><button type="button" onClick={pdf} className="rounded-lg border border-[#D4AF37]/50 px-4 py-2 text-[#D4AF37]">Imprimir / guardar PDF</button></div>{error&&<p role="alert" className="text-red-400 text-sm">{error}</p>}</div>
}
