'use client'
import {useState} from 'react'
import {Input} from '@/components/ui/input'
import {emptyRow,type DeclarationRow,declarationTotal} from '@/lib/preregistro-declaration'
import {previewQuickDeclaration,previewGroupedDeclaration} from '@/app/pre-registro/actions'

const button='rounded-lg border border-[#D4AF37]/50 px-3 py-2 text-sm font-semibold text-[#D4AF37] disabled:opacity-50'
export function SmartDeclaration(){
 const [mode,setMode]=useState<'individual'|'quick'>('individual')
 const [rows,setRows]=useState<DeclarationRow[]>([emptyRow()])
 const [list,setList]=useState(''),[total,setTotal]=useState('')
 const [reviewItems,setReviewItems]=useState<string[]>([]),[needsReview,setNeedsReview]=useState(false)
 const [groups,setGroups]=useState<DeclarationRow[]>([]),[error,setError]=useState(''),[pending,setPending]=useState(false),[confirmed,setConfirmed]=useState(false)
 function edit(next:DeclarationRow[]){setRows(next);setGroups([]);setConfirmed(false);setNeedsReview(false);setError('')}
 async function distribute(){setPending(true);setError('');try{const r=await previewQuickDeclaration(list,total);if(r.rows.length){edit(r.rows);setReviewItems(r.reviewItems);setGroups(r.groups);setNeedsReview(r.needsReview)}else{setReviewItems([]);setGroups([]);setConfirmed(false)}setError(r.error)}catch{setError('No se pudo calcular. Intenta nuevamente.')}finally{setPending(false)}}
 async function group(){setPending(true);setError('');try{const r=await previewGroupedDeclaration(rows);setGroups(r.rows);setNeedsReview(r.needsReview);setError(r.error);setConfirmed(false)}catch{setError('No se pudo agrupar. Intenta nuevamente.')}finally{setPending(false)}}
 return <div className="grid gap-4 p-4">
  <input type="hidden" name="declaration_mode" value="smart"/><input type="hidden" name="smart_rows" value={JSON.stringify(rows)}/>
  <div className="grid grid-cols-2 gap-2">{(['individual','quick'] as const).map(m=><button type="button" key={m} onClick={()=>{setMode(m);setError('')}} className={button+(mode===m?' bg-[#D4AF37] !text-black':'')} aria-pressed={mode===m}>{m==='individual'?'Artículo por artículo':'Lista rápida'}</button>)}</div>
  {mode==='quick'&&<div className="grid gap-2"><label className="text-sm font-semibold">Lista de artículos (cantidad y descripción)<textarea className="mt-1 min-h-28 w-full rounded-lg border border-input bg-card p-3 text-sm" value={list} maxLength={4000} onChange={e=>{setList(e.target.value.toUpperCase());setGroups([]);setReviewItems([]);setNeedsReview(false);setConfirmed(false)}} placeholder={'3 POLOS\n2 PANTALONES\n1 JUGUETE'}/></label><label className="text-sm font-semibold">Valor FOB total declarado (USD)<Input type="number" min="0.01" step="0.01" value={total} onChange={e=>{setTotal(e.target.value);setGroups([]);setReviewItems([]);setNeedsReview(false);setConfirmed(false)}}/></label><button type="button" className={button} onClick={distribute} disabled={pending}>Distribuir valor declarado</button><p className="text-xs text-muted-foreground">Revisa y ajusta los montos sugeridos. Los artículos sin referencia también se distribuyen de forma provisional para que puedas continuar.</p></div>}
  {reviewItems.length>0&&<div role="status" className="rounded-lg border border-amber-500/50 bg-amber-500/10 p-3 text-sm"><p className="font-semibold text-amber-400">Distribución provisional · revisión de FIVIP</p><p className="mt-1">Revisa especialmente: {reviewItems.join(', ')}. Ajusta los valores si no corresponden a tu mercancía. Los artículos sujetos a restricciones necesitan confirmación antes del transporte.</p></div>}
  <div className="grid gap-2">{rows.map((row,i)=><div key={i} className="grid grid-cols-[64px_minmax(0,1fr)_90px_28px] items-end gap-1.5 text-xs">
   {(['cantidad','descripcion','valor'] as const).map(k=><label key={k} className="min-w-0">{i===0&&(k==='cantidad'?'Piezas':k==='descripcion'?'Artículo':'FOB USD')}<Input aria-label={k+' '+(i+1)} type={k==='descripcion'?'text':'number'} min={k==='valor'?'0.01':'1'} step={k==='valor'?'0.01':'1'} maxLength={k==='descripcion'?70:undefined} value={row[k]} onChange={e=>edit(rows.map((r,n)=>n===i?{...r,[k]:k==='descripcion'?e.target.value.toUpperCase():e.target.value}:r))}/></label>)}
   <button type="button" aria-label={'Eliminar artículo '+(i+1)} disabled={rows.length===1} onClick={()=>edit(rows.filter((_,n)=>n!==i))} className="h-9 rounded border border-border text-lg">×</button>
  </div>)}</div>
  <button type="button" className={button} disabled={rows.length>=40} onClick={()=>edit([...rows,emptyRow()])}>+ Agregar artículo</button>
  <div className="flex items-center justify-between rounded-lg bg-muted p-3 text-sm font-bold"><span>FOB TOTAL</span><span>USD {declarationTotal(rows).toFixed(2)}</span></div>
  <button type="button" className={button} onClick={group} disabled={pending}>{pending?'Procesando…':'Ver declaración agrupada'}</button>
  {error&&<p role="alert" className="text-sm text-red-400">{error}</p>}
  {groups.length>0&&<div className="grid gap-2 rounded-lg border border-border p-3 text-sm"><p className="font-bold">{groups.length} de 10 líneas de declaración</p>{groups.map((r,i)=><div key={i} className="flex justify-between gap-2 border-t border-border pt-2"><span>{r.cantidad} × {r.descripcion}</span><span className="shrink-0">USD {r.valor}</span></div>)}</div>}
  {groups.length>0&&needsReview&&<p className="rounded-lg border border-amber-500/50 p-3 text-sm text-amber-400">Puedes enviar el pre-registro. FIVIP revisará el contenido y el FOB antes de confirmar el envío.</p>}
  <label className="flex items-start gap-2 text-sm"><input name="fob_confirmed" type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} required disabled={!groups.length||pending} className="mt-1 accent-[#D4AF37]"/><span>Confirmo los artículos, cantidades y el valor FOB total declarado.</span></label>
 </div>
}
export function ElectronicDeclaration(){
 const select=(name:string,label:string,values:string[])=><label className="grid gap-1 text-sm">{label}<select required name={name} className="h-10 rounded-lg border border-input bg-card px-2"><option value="">Seleccionar</option>{values.map(v=><option key={v}>{v}</option>)}</select></label>
 const field=(name:string,label:string,maxLength:number)=><label className="grid gap-1 text-sm">{label}<Input name={name} maxLength={maxLength} required/></label>
 return <div className="grid gap-3 p-4 sm:grid-cols-2"><input type="hidden" name="declaration_mode" value="electronic"/>
  <p className="sm:col-span-2 rounded-lg border border-amber-500/50 p-3 text-sm">Un solo dispositivo por paquete y guía. La recepción, transporte y cobertura están sujetos a confirmación de FIVIP. No se genera ningún cobro.</p>
  {select('device_type','Tipo de dispositivo',['CELULAR','TABLET','LAPTOP','OTRO ELECTRÓNICO'])}{field('device_brand','Marca',35)}{field('device_model','Modelo',45)}{select('device_condition','Condición',['NUEVO','USADO'])}{field('device_serial','IMEI o número de serie',60)}{select('device_battery','Batería',['INSTALADA','SIN BATERÍA','NO SÉ'])}
  <label className="grid gap-1 text-sm">FOB declarado (USD)<Input name="device_fob" type="number" min="0.01" step="0.01" required/></label>
  <p className="sm:col-span-2 text-xs text-muted-foreground">Conserva el comprobante de compra. No envíes el equipo hasta recibir confirmación.</p>
 </div>
}
