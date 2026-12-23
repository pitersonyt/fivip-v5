'use client'
import {useState} from 'react'
import {type DeclarationRow,declarationTotal} from '@/lib/preregistro-declaration'
import {previewQuickDeclaration} from '@/app/pre-registro/actions'

const field='w-full min-w-0 rounded-xl border border-zinc-600 bg-[#111] px-3 py-3 text-base text-white placeholder:text-zinc-400 outline-none focus:border-[#D4AF37] focus:ring-2 focus:ring-[#D4AF37]/40 [color-scheme:dark]'
const button='min-h-12 rounded-xl bg-[#D4AF37] px-3 py-3 text-sm font-bold text-black disabled:bg-zinc-800 disabled:text-zinc-400'
export function SmartDeclaration({prefix=''}:{prefix?:string}={}){
 const [rows,setRows]=useState<DeclarationRow[]>([])
 const [list,setList]=useState(''),[total,setTotal]=useState('')
 const [reviewItems,setReviewItems]=useState<string[]>([]),[needsReview,setNeedsReview]=useState(false)
 const [groups,setGroups]=useState<DeclarationRow[]>([]),[error,setError]=useState(''),[pending,setPending]=useState(false),[confirmed,setConfirmed]=useState(false)
 const hasGroups=groups.length>0
 function invalidateQuick(){setRows([]);setGroups([]);setReviewItems([]);setNeedsReview(false);setConfirmed(false);setError('')}
 async function distribute(){
  invalidateQuick();setPending(true)
  try{
   const r=await previewQuickDeclaration(list,total)
   setReviewItems(r.reviewItems);setNeedsReview(r.needsReview);setError(r.error)
   if(r.groups.length&&!r.error){setRows(r.rows);setGroups(r.groups)}
  }catch{setError('No se pudo calcular. Intenta nuevamente.')}
  finally{setPending(false)}
 }
 return <fieldset disabled={pending} className="grid min-w-0 gap-4 rounded-xl bg-[#191919] p-4 text-white [color-scheme:dark]">
  <input type="hidden" name={prefix+"declaration_mode"} value="smart"/><input type="hidden" name={prefix+"smart_rows"} value={JSON.stringify(rows)}/>
  <div className="grid gap-2">
   <h3 className="text-base font-bold text-[#D4AF37]">Lista rápida</h3>
   <p className="text-sm text-zinc-300">Escribe la cantidad y el nombre de cada artículo, uno por línea.</p>
   <label className="text-sm font-semibold">¿Qué contiene tu paquete?<textarea className={field+" mt-2 min-h-32 resize-y"} value={list} maxLength={4000} onChange={e=>{setList(e.target.value.toUpperCase());invalidateQuick()}} placeholder={'Ejemplo:\n3 POLOS\n2 PANTALONES\n1 JUGUETE'}/></label>
   <label className="grid gap-1 text-sm font-semibold">Valor total de la mercancía (USD)
    <span className="text-xs font-normal text-zinc-300">FOB: valor real de todos los artículos, sin incluir el flete.</span>
    <div className="relative"><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-zinc-300">US$</span><input className={field+" pl-14"} type="number" inputMode="decimal" min="0.01" step="0.01" placeholder="100.00" value={total} onChange={e=>{setTotal(e.target.value);invalidateQuick()}}/></div>
   </label>
   <button type="button" className={button} onClick={distribute} disabled={pending||!list.trim()||!total.trim()}>{pending?'Procesando…':'Agrupar y calcular declaración'}</button>
   {(!list.trim()||!total.trim())&&<p className="text-xs text-zinc-400">Completa la lista y el valor total para continuar.</p>}
  </div>
  {error&&<p role="alert" className="text-sm text-red-400">{error}</p>}
  {hasGroups&&<section aria-label="Declaración agrupada" className="overflow-hidden rounded-xl border border-[#D4AF37]/40 bg-[#111] text-white">
   <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-700 p-3"><h3 className="font-bold text-[#D4AF37]">Declaración agrupada</h3><span className="text-xs text-zinc-300">{groups.length} de 10 líneas</span></div>
   <div className="grid grid-cols-[42px_minmax(0,1fr)_90px] gap-2 bg-[#292318] text-zinc-200 px-3 py-2 text-xs font-semibold"><span>Cant.</span><span>Descripción</span><span className="text-right">FOB USD</span></div>
   {groups.map((r,i)=><div key={i} className="grid grid-cols-[42px_minmax(0,1fr)_90px] items-start gap-2 border-t border-zinc-700 px-3 py-2.5 text-xs sm:text-sm"><span className="font-medium tabular-nums">{r.cantidad}</span><span className="break-words">{r.descripcion}</span><span className="text-right font-medium tabular-nums">{r.valor}</span></div>)}
   <div className="flex items-center justify-between gap-2 border-t border-[#D4AF37]/40 bg-[#D4AF37]/10 p-3 text-sm font-bold"><span>FOB TOTAL</span><span className="tabular-nums text-[#D4AF37]">USD {declarationTotal(rows).toFixed(2)}</span></div>
  </section>}
  {hasGroups&&<details className="rounded-lg border border-zinc-700 p-3 text-sm">
   <summary className="cursor-pointer font-semibold text-[#D4AF37]">Ver detalle calculado ({rows.length} artículos)</summary>
   <div className="mt-3 grid gap-2">{rows.map((row,i)=><div key={i} className="flex justify-between gap-3 border-t border-zinc-700 pt-2 text-xs"><span className="break-words">{row.cantidad} × {row.descripcion}</span><span className="shrink-0 tabular-nums">USD {row.valor}</span></div>)}</div>
   <p className="mt-2 text-xs text-zinc-300">Si necesitas corregir algo, modifica la lista o el FOB total y vuelve a agrupar.</p>
  </details>}
  {reviewItems.length>0&&<div role="status" className="rounded-lg border border-amber-500/50 bg-amber-500/10 p-3 text-sm"><p className="font-semibold text-amber-400">Verificación de contenido</p><p className="mt-1">FIVIP comprobará las condiciones de envío de: {reviewItems.join(', ')}. Puedes continuar con el pre-registro.</p></div>}
  {hasGroups&&needsReview&&reviewItems.length===0&&<p className="text-xs text-zinc-300">FIVIP revisará la declaración antes de confirmar el envío.</p>}
  <label className="flex items-start gap-2 text-sm"><input name={prefix+"fob_confirmed"} type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} required disabled={!hasGroups||pending} className="mt-1 accent-[#D4AF37]"/><span>Confirmo los artículos, cantidades y el valor FOB total declarado.</span></label>
 </fieldset>
}
export function ElectronicDeclaration(){
 const select=(name:string,label:string,values:string[])=><label className="grid gap-1 text-sm">{label}<select required name={name} className={field}><option value="">Seleccionar</option>{values.map(v=><option key={v}>{v}</option>)}</select></label>
 const deviceField=(name:string,label:string,maxLength:number)=><label className="grid gap-1 text-sm">{label}<input className={field} name={name} maxLength={maxLength} required/></label>
 return <div className="grid gap-3 p-4 sm:grid-cols-2"><input type="hidden" name="declaration_mode" value="electronic"/>
  <p className="sm:col-span-2 rounded-lg border border-amber-500/50 p-3 text-sm">Un solo dispositivo por paquete y guía. La recepción, transporte y cobertura están sujetos a confirmación de FIVIP. No se genera ningún cobro.</p>
  {select('device_type','Tipo de dispositivo',['CELULAR','TABLET','LAPTOP','OTRO ELECTRÓNICO'])}{deviceField('device_brand','Marca',35)}{deviceField('device_model','Modelo',45)}{select('device_condition','Condición',['NUEVO','USADO'])}{deviceField('device_serial','IMEI o número de serie',60)}{select('device_battery','Batería',['INSTALADA','SIN BATERÍA','NO SÉ'])}
  <label className="grid gap-1 text-sm">FOB declarado (USD)<input className={field} name="device_fob" type="number" min="0.01" step="0.01" required/></label>
  <p className="sm:col-span-2 text-xs text-zinc-300">Conserva el comprobante de compra. No envíes el equipo hasta recibir confirmación.</p>
 </div>
}
