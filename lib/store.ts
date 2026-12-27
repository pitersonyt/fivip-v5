export const storeBase='https://fivip-pro-gestion.vercel.app/tienda'
export const companyId='4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'
export const storeCurrencies=['PEN','USD','USDT','COP','VES','ARS','CLP','EUR','MXN','CRC','BRL','BOB','UYU','PYG'] as const
export const storeSlug=/^[a-z0-9][a-z0-9-]{2,39}$/
export const storeUUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const storeImagePath=/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp)$/
export type Storefront={id:string;agent_id:string|null;slug:string;name:string;description:string;whatsapp:string|null;logo_path:string|null;published:boolean}
export type PublicStore=Pick<Storefront,'slug'|'name'|'description'|'logo_path'|'whatsapp'>
export type Product={id:string;store_id:string;sku:string;name:string;category:string;variant:string;description:string;currency:string;cost:number;price:number;stock:number;reserved?:number;fulfillment:'OWN'|'ON_ORDER';active:boolean;image_path:string|null}
export type PublicProduct=Pick<Product,'sku'|'name'|'category'|'variant'|'description'|'currency'|'price'|'image_path'>&{availability:'AVAILABLE'|'ON_ORDER'|'SOLD_OUT'}
export function productMoney(amount:number,currency:string){return Number(amount).toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:2})+' '+currency}
export function storeImageUrl(base:string|undefined,path:string|null){return base&&path&&storeImagePath.test(path)?base+'/storage/v1/object/public/fivip-store-images/'+path:null}
export function normalizeStoreSlug(name:string){return name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,40).replace(/-+$/g,'')}
