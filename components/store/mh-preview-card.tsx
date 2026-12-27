'use client'
import {useRef,useState} from 'react'
import {Package,X} from 'lucide-react'
import {mhSizes,mhCategories,type MhCategory} from '@/lib/store-mh'
export type MhPreviewVariant={code:string;color:string|null;photo:string|null;approved:boolean;availableSizes:string[];fresh:boolean;heavy:boolean|null;long:boolean|null}
function Photo({src,alt}:{src:string|null;alt:string}){const [failed,setFailed]=useState(false);return src&&!failed?<img src={src} alt={alt} loading="lazy" referrerPolicy="no-referrer" onError={()=>setFailed(true)} className="h-full w-full object-contain"/>:<div className="flex flex-col items-center justify-center gap-2 p-4 text-center text-stone-500"><Package size={32} strokeWidth={1.2}/><span className="text-xs">Foto no disponible</span></div>}
export function MhPreviewCard({category,name,variants}:{category:MhCategory;name:string;variants:MhPreviewVariant[]}){
 const dialog=useRef<HTMLDialogElement>(null),[selected,setSelected]=useState(variants[0].code)
 const chosen=variants.find(v=>v.code===selected)??variants[0]
 return <article className="min-w-0">
 <button type="button" onClick={()=>dialog.current?.showModal()} className="block w-full text-left" aria-label={'Ver '+name}>
 <div className="flex aspect-[4/5] items-center justify-center overflow-hidden rounded-xl bg-[#f0efec]"><Photo key={chosen.photo??chosen.code} src={chosen.photo} alt={chosen.code}/></div>
 <h2 className="mt-2 break-words text-sm font-semibold">{name}</h2><p className="mt-1 text-xs text-stone-600">{mhCategories[category]}{variants.length>1?' · '+variants.length+' referencias':''}</p>
 <p className="mt-1 text-xs text-stone-500">{chosen.approved?'Foto autorizada':'Referencia MH · privada'}</p>
 </button>
 {variants.length>1&&<div className="mt-2 flex flex-wrap gap-1">{variants.slice(0,4).map(v=><button type="button" key={v.code} onClick={()=>setSelected(v.code)} aria-pressed={v.code===selected} className={'rounded border px-2 py-1 text-[10px] '+(v.code===selected?'border-[#a78037] bg-[#f5efe1]':'border-stone-200 bg-white')}>{v.color??v.code}</button>)}{variants.length>4&&<button type="button" className="text-xs text-stone-600" onClick={()=>dialog.current?.showModal()}>+{variants.length-4}</button>}</div>}
 <dialog ref={dialog} aria-label={'Vista de '+name} className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-xl overflow-y-auto rounded-2xl border border-stone-200 bg-white p-0 text-stone-900 shadow-xl backdrop:bg-black/40">
 <div className="sticky top-0 z-10 flex items-center justify-between border-b border-stone-100 bg-white px-4 py-3"><span className="text-xs font-semibold tracking-wider">VISTA PRIVADA</span><button type="button" onClick={()=>dialog.current?.close()} aria-label="Cerrar" className="rounded-full p-2 hover:bg-stone-100"><X size={20}/></button></div>
 <div className="space-y-4 p-4 sm:p-6"><div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl bg-[#f0efec]"><Photo key={chosen.photo??chosen.code} src={chosen.photo} alt={chosen.code}/></div>
 <div><h3 className="text-2xl font-semibold">{name}</h3><p className="mt-1 break-words text-sm text-stone-600">Código MH: {chosen.code}</p><p className="text-sm text-stone-600">{mhCategories[category]}{chosen.color?' · '+chosen.color:''}</p></div>
 {variants.length>1&&<fieldset><legend className="mb-2 text-sm font-semibold">Colores registrados</legend><div className="flex flex-wrap gap-2">{variants.map(v=><button type="button" key={v.code} aria-pressed={chosen.code===v.code} onClick={()=>setSelected(v.code)} className={'min-w-16 max-w-28 rounded-lg border p-2 text-xs '+(chosen.code===v.code?'border-[#a78037] ring-1 ring-[#a78037]':'border-stone-200')}><div className="mb-1 flex h-14 items-center justify-center overflow-hidden rounded bg-stone-50"><Photo src={v.photo} alt={v.color??v.code}/></div><span className="break-words">{v.color??v.code}</span></button>)}</div></fieldset>}
 <div><p className="mb-2 text-sm font-semibold">Tallas de la última captura MH</p><div className="flex flex-wrap gap-2">{mhSizes.map(s=><span key={s} className={'rounded-lg border px-4 py-2 text-sm '+(chosen.availableSizes.includes(s)?'border-stone-400':'border-stone-200 text-stone-400 line-through')}>{s}</span>)}</div><p className="mt-2 text-xs text-stone-600">{chosen.fresh?'Disponibilidad orientativa; confirmar con MH antes de vender.':'Captura de más de 24 horas; consultar disponibilidad.'}</p></div>
 <p className="text-sm text-stone-600">{chosen.heavy===null?'Gramaje sin confirmar':chosen.heavy?'Gramaje 20/01':'Otro gramaje'} · {chosen.long===null?'Manga sin confirmar':chosen.long?'Manga larga':'Manga corta'}</p>
 <p className="rounded-lg bg-[#f7f4ee] p-3 text-sm text-stone-700">{chosen.approved?'Foto privada registrada.':'Foto de referencia del proveedor; no está autorizada para publicación.'} No es posible comprar desde esta vista.</p>
 <button type="button" onClick={()=>dialog.current?.close()} className="w-full rounded-xl border border-stone-200 py-3 text-sm font-medium">Volver al catálogo</button></div></dialog>
 </article>
}
