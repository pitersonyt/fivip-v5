'use client'
import {useState} from 'react'
import {Input} from '@/components/ui/input'
import {emptyRow,type DeclarationRow,declarationTotal} from '@/lib/preregistro-declaration'
import {previewQuickDeclaration,previewGroupedDeclaration} from '@/app/pre-registro/actions'

const button='rounded-lg border border-[#D4AF37]/50 px-3 py-2 text-sm font-semibold text-[#D4AF37] disabled:opacity-50'
export function SmartDeclaration({prefix=''}:{prefix?:string}={}){
 const [mode,setMode]=useState<'individual'|'quick'>('individual')
 const [rows,setRows]=useState<DeclarationRow[]>([emptyRow()])
 const [list,setList]=useState(''),[total,setTotal]=useState('')
 const [reviewItems,setReviewItems]=useState<string[]>([]),[needsReview,setNeedsReview]=useState(false)
 const [groups,setGroups]=useState<DeclarationRow[]>([]),[error,setError]=useState(''),[pending,setPending]=useState(false),[confirmed,setConfirmed]=useState(false)
 const [showDetails,setShowDetails]=useState(false),[quickDirty,setQuickDirty]=useState(true)
 const hasGroups=groups.length>0
 const canEdit=mode==='individual'||(!quickDirty&&(!hasGroups||showDetails))
 function edit(next:DeclarationRow[]){setRows(next);setGroups([]);setConfirmed(false);setNeedsReview(false);setReviewItems([]);setError('');setShowDetails(true)}
 function invalidateQuick(){setQuickDirty(true);setGroups([]);setShowDetails(false);setReviewItems([]);setNeedsReview(false);setConfirmed(false);setError('')}
 async function distribute(){
  setPending(true);setError('');setConfirmed(false)
  try{
   const r=await previewQuickDeclaration(list,total)
   if(r.rows.length){setRows(r.rows);setQuickDirty(false);setReviewItems(r.reviewItems);setGroups(r.groups);setNeedsReview(r.needsReview);setShowDetails(!r.groups.length)}
   else{setQuickDirty(true);setReviewItems([]);setGroups([]);setShowDetails(false)}
   setError(r.error)
  }catch{setError('No se pudo calcular. Intenta nuevamente.')}
  finally{setPending(false)}
 }
 async function group(){
  setPending(true);setError('');setConfirmed(false)
  try{const r=await previewGroupedDeclaration(rows);setGroups(r.rows);setNeedsReview(r.needsReview);setReviewItems(r.reviewItems);setError(r.error);if(r.rows.length)setShowDetails(false)}
  catch{setError('No se pudo agrupar. Intenta nuevamente.')}
  finally{setPending(false)}
 }
 return <fieldset disabled={pending} className="grid min-w-0 gap-4 p-4">
  <input type="hidden" name={prefix+"declaration_mode"} value="smart"/><input type="hidden" name={prefix+"smart_rows"} value={JSON.stringify(rows)}/>
  <div className="grid grid-cols-2 gap-2">{(['individual','quick'] as const).map(m=><button type="button" key={m} onClick={()=>{if(m!==mode){setMode(m);setError('');setConfirmed(false);if(m==='quick')invalidateQuick()}}} className={button+(mode===m?' bg-[#D4AF37] !text-black':'')} aria-pressed={mode===m}>{m==='individual'?'Artículo por artículo':'Lista rápida'}</button>)}</div>
  {mode==='quick'&&<div className="grid gap-2">
   <label className="text-sm font-semibold">Lista de artículos (cantidad y descripción)<textarea className="mt-1 min-h-28 w-full rounded-lg border border-input bg-card p-3 text-sm" value={list} maxLength={4000} onChange={e=>{setList(e.target.value.toUpperCase());invalidateQuick()}} placeholder={'3 POLOS\n2 PANTALONES\n1 JUGUETE'}/></label>
   <label className="text-sm font-semibold">Valor FOB total declarado (USD)<Input type="number" min="0.01" step="0.01" value={total} onChange={e=>{setTotal(e.target.value);invalidateQuick()}}/></label>
   <button type="button" className={button} onClick={distribute} disabled={pending}>{pending?'Procesando…':'Distribuir y agrupar declaración'}</button>
  </div>}
  {error&&<p role="alert" className="text-sm text-red-400">{error}</p>}
  {hasGroups&&<section aria-label="Declaración agrupada" className="overflow-hidden rounded-xl border border-[#D4AF37]/40 bg-card">
   <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-3"><h3 className="font-bold text-[#D4AF37]">Declaración agrupada</h3><span className="text-xs text-muted-foreground">{groups.length} de 10 líneas</span></div>
   <div className="grid grid-cols-[42px_minmax(0,1fr)_90px] gap-2 bg-muted px-3 py-2 text-xs font-semibold"><span>Cant.</span><span>Descripción</span><span className="text-right">FOB USD</span></div>
   {groups.map((r,i)=><div key={i} className="grid grid-cols-[42px_minmax(0,1fr)_90px] items-start gap-2 border-t border-border px-3 py-2.5 text-xs sm:text-sm"><span className="font-medium tabular-nums">{r.cantidad}</span><span className="break-words">{r.descripcion}</span><span className="text-right font-medium tabular-nums">{r.valor}</span></div>)}
   <div className="flex items-center justify-between gap-2 border-t border-[#D4AF37]/40 bg-[#D4AF37]/10 p-3 text-sm font-bold"><span>FOB TOTAL</span><span className="tabular-nums text-[#D4AF37]">USD {declarationTotal(rows).toFixed(2)}</span></div>
  </section>}
  {hasGroups&&mode==='quick'&&<button type="button" className={button} aria-expanded={showDetails} onClick={()=>setShowDetails(v=>!v)}>{showDetails?'Ocultar artículos individuales':'Ver y editar artículos individuales ('+rows.length+')'}</button>}
  {canEdit&&<div className="grid gap-3">
   <div className="grid gap-2">{rows.map((row,i)=><div key={i} className="grid grid-cols-[56px_minmax(0,1fr)_80px_28px] items-end gap-1.5 text-xs sm:grid-cols-[64px_minmax(0,1fr)_90px_28px]">
   {(['cantidad','descripcion','valor'] as const).map(k=><label key={k} className="min-w-0">{i===0&&(k==='cantidad'?'Piezas':k==='descripcion'?'Artículo':'FOB USD')}<Input aria-label={k+' '+(i+1)} type={k==='descripcion'?'text':'number'} min={k==='valor'?'0.01':'1'} step={k==='valor'?'0.01':'1'} maxLength={k==='descripcion'?70:undefined} value={row[k]} onChange={e=>edit(rows.map((r,n)=>n===i?{...r,[k]:k==='descripcion'?e.target.value.toUpperCase():e.target.value}:r))}/></label>)}
   <button type="button" aria-label={'Eliminar artículo '+(i+1)} disabled={rows.length===1} onClick={()=>edit(rows.filter((_,n)=>n!==i))} className="h-9 rounded border border-border text-lg">×</button>
   </div>)}</div>
   <button type="button" className={button} disabled={rows.length>=40} onClick={()=>edit([...rows,emptyRow()])}>+ Agregar artículo</button>
   {!hasGroups&&<div className="flex items-center justify-between rounded-lg bg-muted p-3 text-sm font-bold"><span>FOB TOTAL</span><span>USD {declarationTotal(rows).toFixed(2)}</span></div>}
   {!hasGroups&&<button type="button" className={button} onClick={group} disabled={pending}>{pending?'Procesando…':'Agrupar declaración'}</button>}
  </div>}
  {reviewItems.length>0&&<div role="status" className="rounded-lg border border-amber-500/50 bg-amber-500/10 p-3 text-sm"><p className="font-semibold text-amber-400">Verificación de contenido</p><p className="mt-1">FIVIP comprobará las condiciones de envío de: {reviewItems.join(', ')}. Puedes continuar con el pre-registro.</p></div>}
  {hasGroups&&needsReview&&reviewItems.length===0&&<p className="text-xs text-muted-foreground">FIVIP revisará la declaración antes de confirmar el envío.</p>}
  <label className="flex items-start gap-2 text-sm"><input name={prefix+"fob_confirmed"} type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} required disabled={!hasGroups||pending} className="mt-1 accent-[#D4AF37]"/><span>Confirmo los artículos, cantidades y el valor FOB total declarado.</span></label>
 </fieldset>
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
