'use client'
import {useState} from 'react'
import {storeCurrencies,productMoney} from '@/lib/store'
import {configureWholesale,setWholesaleOffer} from '@/app/actions/store-wholesale'
import {GrossProfit} from '@/components/store/profit'
const parsed=(s:string)=>s.trim()!==''&&Number.isFinite(Number(s))?Number(s):null
const field='mt-1 block w-full rounded-lg border border-zinc-600 bg-[#101010] p-2.5 text-white'
const button='rounded-lg bg-[#D4AF37] px-4 py-2.5 font-bold text-black'
function CurrencySelect({value,onChange,label}:{value:string;onChange:(value:string)=>void;label:string}){
 return <label className="block text-sm">{label}<select name="currency" className={field} value={value} onChange={e=>onChange(e.target.value)}>{['USD','USDT',...storeCurrencies.filter(c=>c!=='USD'&&c!=='USDT')].map(c=><option key={c} value={c}>{c}{c==='USD'?' · Dólar estadounidense':c==='USDT'?' · Tether':c==='PEN'?' · Sol peruano':c==='COP'?' · Peso colombiano':''}</option>)}</select></label>
}
export function CentralPrices({store,product,cost,costCurrency,retail,initialCurrency,wholesale,suggested,returnInventory=false}:{store:string;product:string;cost:number;costCurrency:string;retail:number;initialCurrency:string|null;wholesale:number|null;suggested:number|null;returnInventory?:boolean}){
 const [currency,setCurrency]=useState(initialCurrency??'USD')
 const [price,setPrice]=useState(wholesale===null?'':String(wholesale))
 const [suggest,setSuggest]=useState(suggested!==null?String(suggested):currency===costCurrency?String(retail):'')
 return <form action={configureWholesale} className="grid gap-3 sm:grid-cols-2"><input type="hidden" name="store" value={store}/><input type="hidden" name="product" value={product}/><input type="hidden" name="enabled" value="true"/>{returnInventory&&<input type="hidden" name="return_inventory" value="true"/>}
 <CurrencySelect value={currency} label="Moneda de cobro mayorista" onChange={c=>{setCurrency(c);setPrice('');setSuggest('')}}/>
 <label className="text-sm">Precio mayorista ({currency})<input className={field} name="price" type="number" min={currency===costCurrency?Math.max(.01,cost):.01} max="999999999999" step=".01" required value={price} onChange={e=>setPrice(e.target.value)}/></label>
 <label className="text-sm">Precio de reventa sugerido ({currency})<input className={field} name="suggested" type="number" min={Number(price)||.01} max="999999999999" step=".01" required value={suggest} onChange={e=>setSuggest(e.target.value)}/></label>
 <p className="self-end text-xs text-zinc-400">{currency!==costCurrency?'Costo de inventario y cobro mayorista en monedas distintas. Indica el precio real; no se convierte automáticamente.':'La reventa sugerida usa la moneda mayorista.'}</p>
 <GrossProfit label="Ganancia bruta FIVIP al mayor / unidad" cost={cost} costCurrency={costCurrency} price={parsed(price)} priceCurrency={currency}/>
 <GrossProfit label="Ganancia sugerida del revendedor / unidad" cost={parsed(price)} costCurrency={currency} price={parsed(suggest)} priceCurrency={currency}/>
 <button className={button}>Guardar y habilitar mayorista</button></form>
}
export function OfferPrices({mode,store,source,wholesaleCurrency,wholesale,suggested,offerCurrency,offerPrice,offerId}:{mode:'admin'|'agent';store:string;source:string;wholesaleCurrency:string;wholesale:number;suggested:number;offerCurrency:string|null;offerPrice:number|null;offerId:string|null}){
 const [currency,setCurrency]=useState(offerCurrency??wholesaleCurrency)
 const [price,setPrice]=useState(offerPrice!==null?String(offerPrice):currency===wholesaleCurrency?String(suggested):'')
 return <form action={setWholesaleOffer.bind(null,mode)} className="space-y-2"><input type="hidden" name="store" value={store}/><input type="hidden" name="source" value={source}/><input type="hidden" name="active" value="true"/><input type="hidden" name="expected_currency" value={wholesaleCurrency}/><input type="hidden" name="expected_cost" value={wholesale}/>
 <CurrencySelect value={currency} label="Moneda de venta a mis clientes" onChange={c=>{setCurrency(c);setPrice('')}}/>
 <label className="block text-sm">Mi precio de venta ({currency})<input type="number" name="price" className={field} required min={currency===wholesaleCurrency?wholesale:.01} max="999999999999" step=".01" value={price} onChange={e=>setPrice(e.target.value)}/></label>
 <p className="text-xs text-zinc-300">Costo a FIVIP: {productMoney(wholesale,wholesaleCurrency)}. {currency!==wholesaleCurrency?'El cobro a FIVIP permanece en esa moneda; no se calcula una ganancia con una tasa inventada.':'Aceptas el costo mayorista vigente.'} El comprador solo verá tu precio de venta.</p>
 <GrossProfit label="Mi ganancia bruta / unidad" cost={wholesale} costCurrency={wholesaleCurrency} price={parsed(price)} priceCurrency={currency}/>
 <button className={button}>{offerId?'Aceptar precio y actualizar oferta':'Publicar en mi tienda'}</button></form>
}
