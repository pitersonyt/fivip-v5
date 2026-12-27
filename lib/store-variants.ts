import {storeCurrencies,departmentValid,type StoreDepartment} from './store'
export const maxColors=6,maxSizes=8,maxPhotoBytes=450*1024
const value=(f:FormData,k:string)=>String(f.get(k)??'').trim()
const amount=(s:string,allowZero=false)=>/^\d{1,12}(?:\.\d{1,2})?$/.test(s)&&Number(s)<1e12&&(allowZero?Number(s)>=0:Number(s)>0)
const token=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]+/g,'-').replace(/^-+|-+$/g,'')
const currency=(s:string)=>storeCurrencies.includes(s as typeof storeCurrencies[number])
export type VariantRecord={department:StoreDepartment;variant_color:string;variant_size:string;sku:string;variant:string;name:string;category:string;description:string;currency:string;cost:number;price:number;stock:number;fulfillment:'OWN';active:boolean;colorIndex:number;wholesale_price:number|null;suggested_price:number|null}
export function parseVariantBatch(f:FormData,central:boolean){
 const department=value(f,'department')||'GENERAL'
 if(!departmentValid(department))return null
 const model=value(f,'model').toUpperCase(),name=value(f,'name'),category=value(f,'category'),description=value(f,'description'),ccy=value(f,'currency'),cost=value(f,'cost'),price=value(f,'price')
 const c=Number(value(f,'color_count')),s=Number(value(f,'size_count')),enabled=f.get('wholesale_enabled')==='on',wc=value(f,'wholesale_currency'),wp=value(f,'wholesale_price'),sp=value(f,'suggested_price')
 if(!/^[A-Z0-9][A-Z0-9-]{0,23}$/.test(model)||name.length<2||name.length>120||!category||category.length>60||description.length>600||!currency(ccy)||!amount(cost,true)||!amount(price)||!Number.isInteger(c)||c<1||c>maxColors||!Number.isInteger(s)||s<1||s>maxSizes||enabled&&(!central||!currency(wc)||!amount(wp)||!amount(sp)))return null
 const colors=Array.from({length:c},(_,i)=>value(f,'color_'+i)),sizes=Array.from({length:s},(_,i)=>value(f,'size_'+i))
 const ct=colors.map(token),st=sizes.map(token)
 if(colors.some((x,i)=>!x||x.length>24||!ct[i]||ct[i].length>24)||sizes.some((x,i)=>!x||x.length>10||!st[i]||st[i].length>10)||new Set(ct).size!==c||new Set(st).size!==s)return null
 const rows:VariantRecord[]=[]
 for(let j=0;j<s;j++){
  const co=value(f,'cost_'+j)||cost,pr=value(f,'price_'+j)||price,w=enabled?(value(f,'wholesale_'+j)||wp):'',su=enabled?(value(f,'suggested_'+j)||sp):''
  if(!amount(co,true)||!amount(pr)||enabled&&(!amount(w)||!amount(su)||Number(su)<Number(w)||(wc===ccy&&Number(w)<Number(co))))return null
  for(let i=0;i<c;i++){
   const stock=value(f,'stock_'+i+'_'+j)
   if(stock==='')continue
   if(!/^\d{1,7}$/.test(stock)||Number(stock)>1000000)return null
   rows.push({department,variant_color:colors[i],variant_size:sizes[j],sku:model+'-'+ct[i]+'-'+st[j],variant:colors[i]+' / '+sizes[j],name,category,description,currency:ccy,cost:Number(co),price:Number(pr),stock:Number(stock),fulfillment:'OWN',active:f.get('active')==='on',colorIndex:i,wholesale_price:enabled?Number(w):null,suggested_price:enabled?Number(su):null})
  }
 }
 if(!rows.length||new Set(rows.map(r=>r.sku)).size!==rows.length||rows.some(r=>r.sku.length>60))return null
 return {rows,wholesaleCurrency:enabled?wc:null}
}
