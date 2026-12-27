'use client'
import {useState} from 'react'
import {Package} from 'lucide-react'
import {productMoney,storeImageUrl,type PublicProduct} from '@/lib/store'
export function ModelCard({variants,base,cart,busy,onAdd}:{variants:PublicProduct[];base:string|undefined;cart:Record<string,number>;busy:boolean;onAdd:(p:PublicProduct)=>void}){
 const [color,setColor]=useState(''),[size,setSize]=useState('')
 const first=variants[0],grouped=!!first.model_group&&!!first.variant_color&&!!first.variant_size
 const colors=[...new Set(variants.map(p=>p.variant_color).filter(Boolean))] as string[]
 const sizes=[...new Set(variants.map(p=>p.variant_size).filter(Boolean))] as string[]
 const chosen=grouped?variants.find(p=>p.variant_color===color&&p.variant_size===size&&p.availability!=='SOLD_OUT'):first
 const eligible=variants.filter(p=>p.availability!=='SOLD_OUT'),available=eligible.length>0
 const prices=eligible.length?eligible:variants
 const minimum=prices.reduce((a,b)=>Number(a.price)<=Number(b.price)?a:b)
 const photos=[...new Set((color?variants.filter(p=>p.variant_color===color):variants).map(p=>storeImageUrl(base,p.image_path)).filter(Boolean))] as string[]
 const photoDisplay=photos.slice(0,6)
 const multi=photoDisplay.length>1&&!color
 const status=chosen?.availability??(eligible.some(p=>p.availability==='AVAILABLE')?'AVAILABLE':available?'ON_ORDER':'SOLD_OUT')
 const differentPrices=prices.some(p=>p.currency!==minimum.currency||Number(p.price)!==Number(minimum.price))
 return <article className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-zinc-700 bg-[#181818]">
 <div className={'aspect-square overflow-hidden bg-[#242424] '+(multi?'grid gap-0.5 '+(photoDisplay.length>4?'grid-cols-3':'grid-cols-2')+' '+(photoDisplay.length>2?'grid-rows-2':'grid-rows-1'):'flex items-center justify-center')}>
 {photoDisplay.length?photoDisplay.map((url,i)=><img key={url} src={url} alt={first.name+(color?' '+color:'')+' '+(i+1)} className={'h-full w-full min-h-0 object-contain '+(multi&&(photoDisplay.length===3&&i===2||photoDisplay.length===5&&i===4)?'col-span-2':'')} loading="lazy"/>):<Package size={42} className="text-zinc-500"/>}
 </div><div className="flex flex-1 flex-col gap-2 p-3">
 <span className={'self-start rounded-full px-2 py-1 text-xs '+(status==='AVAILABLE'?'bg-green-900/50 text-green-200':status==='ON_ORDER'?'bg-amber-900/50 text-amber-200':'bg-zinc-800 text-zinc-400')}>{status==='AVAILABLE'?'Disponible':status==='ON_ORDER'?'Por encargo':'Agotado'}</span>
 <h2 className="font-semibold break-words">{first.name}</h2><p className="text-xs text-zinc-400">{grouped?first.category+' · '+colors.length+' colores':(first.variant||first.category)+' · '+first.sku}</p>
 {first.description&&<p className="text-xs text-zinc-300">{first.description}</p>}
 {grouped&&<><div><p className="mb-1 text-xs text-zinc-300">Color</p><div className="flex flex-wrap gap-1">{colors.map(c=><button type="button" key={c} aria-pressed={color===c} disabled={!eligible.some(p=>p.variant_color===c)} onClick={()=>{setColor(c);setSize('')}} className={'rounded border px-2 py-1 text-xs disabled:opacity-40 '+(color===c?'border-[#D4AF37] bg-[#292216] text-[#D4AF37]':'border-zinc-600')}>{c}</button>)}</div></div><div><p className="mb-1 text-xs text-zinc-300">Talla</p><div className="flex flex-wrap gap-1">{sizes.map(s=><button type="button" key={s} aria-pressed={size===s} disabled={!color||!eligible.some(p=>p.variant_color===color&&p.variant_size===s)} onClick={()=>setSize(s)} className={'rounded border px-2 py-1 text-xs disabled:opacity-40 '+(size===s?'border-[#D4AF37] bg-[#292216] text-[#D4AF37]':'border-zinc-600')}>{s}</button>)}</div></div></>}
 <p className="mt-auto text-lg font-bold text-[#D4AF37]">{chosen?productMoney(chosen.price,chosen.currency):differentPrices?'Desde '+productMoney(minimum.price,minimum.currency):productMoney(minimum.price,minimum.currency)}</p>
 <button disabled={!chosen||chosen.availability==='SOLD_OUT'||busy} onClick={()=>{if(chosen)onAdd(chosen)}} className="rounded-lg bg-[#D4AF37] p-2 text-sm font-bold text-black disabled:opacity-40">{grouped&&!chosen?'Elige color y talla':chosen?.availability==='SOLD_OUT'?'Agotado':'Agregar'+(chosen&&cart[chosen.sku]?' ('+cart[chosen.sku]+')':'')}</button></div></article>
}
