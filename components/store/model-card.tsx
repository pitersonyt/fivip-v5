'use client'
import {useRef,useState} from 'react'
import {Check,Package,ShoppingBag,X} from 'lucide-react'
import {productMoney,storeImageUrl,type PublicProduct} from '@/lib/store'

const sizeOrder=['XS','S','M','L','XL','XXL','XXXL']
const statusLabel={AVAILABLE:'Disponible',ON_ORDER:'Por encargo · sujeto a confirmación',SOLD_OUT:'Agotado'} as const
export function ModelCard({variants,base,cart,busy,onAdd}:{variants:PublicProduct[];base:string|undefined;cart:Record<string,number>;busy:boolean;onAdd:(p:PublicProduct)=>boolean}){
 const dialog=useRef<HTMLDialogElement>(null)
 const first=variants[0],grouped=!!first.model_group&&!!first.variant_color&&!!first.variant_size
 const eligible=variants.filter(p=>p.availability!=='SOLD_OUT')
 const colors=[...new Set(variants.map(p=>p.variant_color).filter(Boolean))] as string[]
 const sizes=([...new Set(variants.map(p=>p.variant_size).filter(Boolean))] as string[]).sort((a,b)=>(sizeOrder.includes(a)?sizeOrder.indexOf(a):99)-(sizeOrder.includes(b)?sizeOrder.indexOf(b):99)||a.localeCompare(b))
 const [color,setColor]=useState(eligible[0]?.variant_color??colors[0]??''),[size,setSize]=useState('')
 const [added,setAdded]=useState(false),[addError,setAddError]=useState('')
 const activeColor=colors.includes(color)?color:eligible[0]?.variant_color??colors[0]??''
 const chosen=grouped?variants.find(p=>p.variant_color===activeColor&&p.variant_size===size&&p.availability!=='SOLD_OUT'):first
 const prices=eligible.length?eligible:variants
 const minimum=prices.reduce((a,b)=>Number(a.price)<=Number(b.price)?a:b)
 const differentPrices=prices.some(p=>p.currency!==minimum.currency||Number(p.price)!==Number(minimum.price))
 const priceLabel=(chosen?productMoney(chosen.price,chosen.currency):(differentPrices?'Desde ':'')+productMoney(minimum.price,minimum.currency))
 const colorPhoto=(c:string)=>variants.filter(p=>p.variant_color===c).map(p=>storeImageUrl(base,p.image_path)).find(Boolean)
 const image=grouped?colorPhoto(activeColor):storeImageUrl(base,first.image_path)
 const status=chosen?.availability??(eligible.some(p=>p.variant_color===activeColor&&p.availability==='AVAILABLE')?'AVAILABLE':eligible.some(p=>p.variant_color===activeColor)?'ON_ORDER':'SOLD_OUT')
 const overall=eligible.some(p=>p.availability==='AVAILABLE')?'AVAILABLE':eligible.length?'ON_ORDER':'SOLD_OUT'
 const close=()=>dialog.current?.close()
 const selectColor=(c:string)=>{setColor(c);setSize('');setAdded(false);setAddError('')}
 const open=()=>{setAdded(false);setAddError('');dialog.current?.showModal()}
 return <article className="min-w-0">
 <button type="button" onClick={open} className="group block w-full text-left" aria-label={'Ver '+first.name}>
 <div className="relative flex aspect-[4/5] items-center justify-center overflow-hidden rounded-xl bg-[#f0efec]">
 {image?<img src={image} alt={first.name+(activeColor?' '+activeColor:'')} className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.02]" loading="lazy"/>:<div className="flex flex-col items-center gap-2 text-stone-500"><Package size={32} strokeWidth={1.2}/><span className="text-xs">Sin fotografía</span></div>}
 {overall==='SOLD_OUT'&&<span className="absolute left-2 top-2 rounded-full bg-white px-2 py-1 text-xs text-stone-600">Agotado</span>}
 </div>
 <h2 className="mt-3 line-clamp-2 text-sm font-semibold leading-snug text-stone-900 sm:text-base">{first.name}</h2>
 <p className="mt-1 text-xs text-stone-600">{first.category}{grouped?' · '+colors.length+' '+(colors.length===1?'color':'colores'):first.variant?' · '+first.variant:''}</p>
 <p className="mt-2 text-sm font-semibold text-stone-900 sm:text-base">{differentPrices?'Desde ':''}{productMoney(minimum.price,minimum.currency)}</p>
 </button>
 {grouped&&<div className="mt-2 flex flex-wrap gap-1.5" aria-label="Colores del modelo">{colors.slice(0,4).map(c=><button type="button" key={c} onClick={()=>{selectColor(c);open()}} aria-label={'Ver color '+c} className="flex h-8 max-w-24 items-center gap-1 overflow-hidden rounded border border-stone-200 bg-white px-1 text-[10px] text-stone-700">{colorPhoto(c)?<img src={colorPhoto(c)!} alt="" loading="lazy" className="h-6 w-6 shrink-0 object-contain"/>:null}<span className="truncate">{c}</span></button>)}{colors.length>4&&<button type="button" onClick={open} className="text-xs text-stone-600">+{colors.length-4}</button>}</div>}
 <dialog ref={dialog} className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-xl overflow-y-auto rounded-2xl border border-stone-200 bg-white p-0 text-stone-900 shadow-xl backdrop:bg-black/40" aria-label={'Detalles de '+first.name}>
 <div className="sticky top-0 z-10 flex items-center justify-between border-b border-stone-100 bg-white/95 px-4 py-3"><span className="text-xs font-semibold tracking-widest text-stone-600">DETALLES</span><button type="button" onClick={close} aria-label="Cerrar detalles" className="rounded-full p-2 hover:bg-stone-100"><X size={20}/></button></div>
 <div className="space-y-5 p-4 sm:p-6">
 <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl bg-[#f0efec]">{image?<img src={image} alt={first.name+(activeColor?' '+activeColor:'')} className="h-full w-full object-contain"/>:<div className="flex flex-col items-center gap-2 text-stone-500"><Package size={38} strokeWidth={1.2}/><span className="text-sm">Sin fotografía</span></div>}</div>
 <div><p className="text-xs text-stone-500">{first.category}</p><h3 className="mt-1 text-2xl font-semibold">{first.name}</h3><p className="mt-2 text-xl font-semibold">{priceLabel}</p>{!grouped&&first.variant&&<p className="mt-1 text-sm text-stone-600">{first.variant}</p>}{first.description&&<p className="mt-2 text-sm text-stone-600">{first.description}</p>}</div>
 {grouped&&<><fieldset><legend className="mb-2 text-sm font-semibold">Color · {activeColor}</legend><div className="flex flex-wrap gap-2">{colors.map(c=>{const photo=colorPhoto(c);return <button type="button" key={c} aria-pressed={activeColor===c} disabled={!eligible.some(p=>p.variant_color===c)} onClick={()=>selectColor(c)} className={'min-w-16 max-w-28 rounded-lg border p-2 text-xs disabled:opacity-40 '+(activeColor===c?'border-[#a78037] ring-1 ring-[#a78037]':'border-stone-200')}>{photo&&<img src={photo} alt="" className="mb-1 h-12 w-full object-contain"/>}<span className="break-words">{c}</span></button>})}</div></fieldset>
 <fieldset><legend className="mb-2 text-sm font-semibold">Elegir talla</legend><div className="flex flex-wrap gap-2">{sizes.map(s=><button type="button" key={s} aria-pressed={size===s} disabled={!eligible.some(p=>p.variant_color===activeColor&&p.variant_size===s)} onClick={()=>{setSize(s);setAdded(false);setAddError('')}} className={'min-w-12 rounded-lg border px-4 py-3 text-sm disabled:cursor-not-allowed disabled:opacity-35 '+(size===s?'border-[#a78037] bg-[#f5efe1] font-semibold':'border-stone-200')}>{s}</button>)}</div></fieldset></>}
 <p role="status" className={'text-sm '+(status==='AVAILABLE'?'text-green-800':'text-stone-600')}>{statusLabel[grouped?status:overall]}</p>
 <button type="button" disabled={!chosen||chosen.availability==='SOLD_OUT'||busy} onClick={()=>{if(chosen){const ok=onAdd(chosen);setAdded(ok);setAddError(ok?'':'No se puede agregar: revisa la moneda o la cantidad máxima del carrito.')}}} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#a17a35] px-4 py-3.5 text-sm font-semibold text-white disabled:opacity-45">{added?<Check size={18}/>:<ShoppingBag size={18}/>} {grouped&&!chosen?'Elige color y talla':chosen?.availability==='SOLD_OUT'?'Agotado':added?'Agregar otra unidad':'Agregar al carrito'}{chosen&&cart[chosen.sku]?' ('+cart[chosen.sku]+')':''}</button>
 {addError&&<p role="alert" className="text-sm text-red-700">{addError}</p>}
 <button type="button" onClick={close} className="w-full rounded-xl border border-stone-200 py-3 text-sm font-medium">Seguir comprando</button>
 </div></dialog></article>
}
