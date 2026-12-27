export const storeBase='https://fivip-pro-gestion.vercel.app/tienda'
export const companyId='4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'
export const storeCurrencies=['PEN','USD','USDT','COP','VES','ARS','CLP','EUR','MXN','CRC','BRL','BOB','UYU','PYG'] as const
export const storeDepartments={HOMBRE:'Hombre',MUJER:'Mujer',NINO:'Niño',GENERAL:'Sin clasificar'} as const
export type StoreDepartment=keyof typeof storeDepartments
export const departmentValid=(v:string):v is StoreDepartment=>Object.hasOwn(storeDepartments,v)
export const storeSlug=/^[a-z0-9][a-z0-9-]{2,39}$/
export const storeUUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const storeImagePath=/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp)$/
export type Storefront={id:string;agent_id:string|null;slug:string;name:string;description:string;whatsapp:string|null;logo_path:string|null;published:boolean}
export type PublicStore=Pick<Storefront,'slug'|'name'|'description'|'logo_path'|'whatsapp'>
export type Product={department?:StoreDepartment;model_group?:string|null;variant_color?:string|null;variant_size?:string|null;id:string;store_id:string;sku:string;name:string;category:string;variant:string;description:string;currency:string;cost:number;price:number;stock:number;reserved?:number;fulfillment:'OWN'|'ON_ORDER';active:boolean;image_path:string|null}
export type PublicProduct=Pick<Product,'sku'|'name'|'category'|'variant'|'description'|'currency'|'price'|'image_path'>&{department?:StoreDepartment;model_group?:string|null;variant_color?:string|null;variant_size?:string|null;availability:'AVAILABLE'|'ON_ORDER'|'SOLD_OUT'}
export function productMoney(amount:number,currency:string){return Number(amount).toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:2})+' '+currency}
export function storeImageUrl(base:string|undefined,path:string|null){return base&&path&&storeImagePath.test(path)?base+'/storage/v1/object/public/fivip-store-images/'+path:null}
export function normalizeStoreSlug(name:string){return name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,40).replace(/-+$/g,'')}

// Only explicit groups are combined. Legacy products and nonmatching departments remain independent.
export function groupStoreProducts(products:PublicProduct[]):[string,PublicProduct[]][]{
 const groups=new Map<string,PublicProduct[]>()
 for(const p of products){
  const key=p.model_group&&p.variant_color&&p.variant_size?'model:'+p.model_group+':'+(p.department??'GENERAL')+':'+p.category+':'+p.currency:'sku:'+p.sku
  const group=groups.get(key)??[]
  // A duplicated color/size may represent a distinct SKU or supply route; never hide it.
  if(group.some(v=>v.variant_color===p.variant_color&&v.variant_size===p.variant_size)){groups.set('sku:'+p.sku,[p]);continue}
  group.push(p);groups.set(key,group)
 }
 return Array.from(groups.entries())
}
