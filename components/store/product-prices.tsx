'use client'
import {useState} from 'react'
import {storeCurrencies} from '@/lib/store'
import {GrossProfit} from '@/components/store/profit'
const field='mt-1 block w-full min-w-0 rounded-lg border border-zinc-600 bg-[#101010] px-3 py-2.5 text-white'
const parsed=(s:string)=>s.trim()!==''&&Number.isFinite(Number(s))?Number(s):null
export function ProductPrices({initialCurrency,initialCost,initialPrice}:{initialCurrency:string;initialCost?:number;initialPrice?:number}){
 const [currency,setCurrency]=useState(initialCurrency)
 const [cost,setCost]=useState(initialCost===undefined?'':String(initialCost))
 const [price,setPrice]=useState(initialPrice===undefined?'':String(initialPrice))
 return <div className="space-y-3 rounded-lg border border-zinc-700 p-3">
 <h3 className="font-semibold">Costo y venta al detal</h3>
 <div className="grid gap-3 sm:grid-cols-3">
 <label className="text-sm">Moneda<select name="currency" className={field} value={currency} onChange={e=>{setCurrency(e.target.value);setCost('');setPrice('')}}>{['USD','USDT',...storeCurrencies.filter(c=>c!=='USD'&&c!=='USDT')].map(c=><option key={c}>{c}</option>)}</select></label>
 <label className="text-sm">Costo unitario ({currency})<input name="cost" type="number" min="0" max="999999999999" step=".01" required className={field} value={cost} onChange={e=>setCost(e.target.value)}/></label>
 <label className="text-sm">Precio al detal ({currency})<input name="price" type="number" min=".01" max="999999999999" step=".01" required className={field} value={price} onChange={e=>setPrice(e.target.value)}/></label>
 </div>
 <GrossProfit label="Ganancia bruta unitaria al detal" cost={parsed(cost)} price={parsed(price)} costCurrency={currency} priceCurrency={currency}/>
 <p className="text-xs text-zinc-400">Margen sobre el precio de venta, sin gastos adicionales. Los importes no se convierten automáticamente.</p>
 </div>
}
