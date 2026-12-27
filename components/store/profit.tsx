import {productMoney} from '@/lib/store'
import {unitGrossProfit} from '@/lib/store-profit'

export function GrossProfit({label,cost,costCurrency,price,priceCurrency}:{label:string;cost:number|null;costCurrency:string;price:number|null;priceCurrency:string}){
 const margin=cost!==null&&price!==null?unitGrossProfit(cost,costCurrency,price,priceCurrency):null
 return <div className="rounded-lg bg-zinc-800 p-3 text-sm">
 <p className="text-xs text-zinc-300">{label}</p>
 {margin?<><p className={'font-bold text-lg '+(margin.profit<0?'text-red-300':'text-emerald-300')}>{productMoney(margin.profit,priceCurrency)}</p><p className="text-xs text-zinc-300">Margen bruto: {margin.margin.toLocaleString('es-PE',{maximumFractionDigits:2})}%</p>{margin.profit<0&&<p className="text-xs text-red-300">Venta por debajo del costo.</p>}</>:<p className="mt-1 text-xs text-amber-200">{cost===null||price===null?'Completa los importes.':costCurrency!==priceCurrency?'Monedas distintas: requiere conversión real.':'Revisa los importes.'}</p>}
 </div>
}
