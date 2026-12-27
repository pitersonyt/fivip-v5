import {redirect} from 'next/navigation'
import {ArrowLeft,Store,Package,Globe,Plus,Image as ImageIcon} from 'lucide-react'
import {createClient} from '@/lib/supabase/server'
import {supabaseUrl} from '@/lib/supabase/config'
import {companyId,storeBase,storeCurrencies,storeImageUrl,productMoney,type Storefront,type Product} from '@/lib/store'
import {createStore,saveStore,saveProduct,publishStore} from '@/app/actions/store'
const panel='space-y-3 rounded-2xl border border-zinc-700 bg-[#181818] p-4 sm:p-5'
const field='mt-1 block w-full min-w-0 rounded-lg border border-zinc-600 bg-[#101010] px-3 py-2.5 text-white'
const button='min-h-11 rounded-xl bg-[#D4AF37] px-4 py-2.5 font-bold text-[#101010]'
const secondary='rounded-lg border border-[#D4AF37]/50 px-3 py-2 text-sm font-semibold text-[#D4AF37]'
const resultMessages:Record<string,string>={created:'Tienda creada como borrador. Completa tu catálogo y solicita publicación al administrador.',saved:'Cambios guardados.',published:'Tienda publicada.',unpublished:'Tienda retirada del catálogo público.',invalid:'Revisa los campos obligatorios y los formatos.',create_error:'No se pudo crear. El enlace puede estar en uso o el agente ya tiene tienda.',save_error:'No se pudo guardar el cambio.',denied:'No tienes acceso a ese registro.',product_error:'No se pudo guardar el producto. Revisa que el código SKU no esté repetido en tu tienda.',image_error:'No se pudo cargar la imagen. Usa JPG, PNG o WEBP de hasta 900 KB.'}
function Photo({path,alt}:{path:string|null;alt:string}){const url=storeImageUrl(supabaseUrl,path);return url?<img src={url} alt={alt} className="h-16 w-16 rounded-lg object-cover"/>:<div className="flex h-16 w-16 items-center justify-center rounded-lg bg-zinc-800 text-zinc-500"><ImageIcon size={22}/></div>}
function ProductForm({mode,store,product}:{mode:'admin'|'agent';store:Storefront;product?:Product}){
 return <form action={saveProduct.bind(null,mode)} className="space-y-3">
 <input type="hidden" name="store_id" value={store.id}/>{product&&<input type="hidden" name="product_id" value={product.id}/>}
 <div className="grid gap-3 sm:grid-cols-2">
 <label className="text-sm">Código SKU<input name="sku" className={field} required maxLength={60} defaultValue={product?.sku}/></label>
 <label className="text-sm">Nombre del producto<input name="name" className={field} required minLength={2} maxLength={120} defaultValue={product?.name}/></label>
 <label className="text-sm">Categoría<input name="category" className={field} required maxLength={60} defaultValue={product?.category??'General'}/></label>
 <label className="text-sm">Variante (talla, color, modelo)<input name="variant" className={field} maxLength={100} defaultValue={product?.variant}/></label>
 </div>
 <label className="block text-sm">Descripción<textarea name="description" maxLength={600} rows={2} className={field} defaultValue={product?.description}/></label>
 <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
 <label className="text-sm">Moneda<select name="currency" className={field} defaultValue={product?.currency??'PEN'}>{storeCurrencies.map(c=><option key={c}>{c}</option>)}</select></label>
 <label className="text-sm">Costo por unidad<input name="cost" type="number" min="0" max="999999999999" step=".01" required className={field} defaultValue={product?.cost}/></label>
 <label className="text-sm">Precio de venta<input name="price" type="number" min=".01" max="999999999999" step=".01" required className={field} defaultValue={product?.price}/></label>
 <label className="text-sm">Modalidad<select name="fulfillment" className={field} defaultValue={product?.fulfillment??'OWN'}><option value="OWN">Stock propio</option><option value="ON_ORDER">Por encargo</option></select></label>
 <label className="text-sm">Unidades disponibles<input name="stock" type="number" required min="0" max="1000000" step="1" className={field} defaultValue={product?.stock??0}/><span className="text-xs text-zinc-400">Por encargo: se guarda en 0.</span></label>
 </div>
 <label className="block text-sm">Foto pública del producto (máx. 900 KB)<input name="image" type="file" accept="image/jpeg,image/png,image/webp" className={field}/></label>
 <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={product?.active??false}/> Mostrar en catálogo cuando la tienda esté publicada</label>
 <button className={button}>{product?'Guardar cambios':'Guardar producto'}</button>
 </form>
}
export default async function ManageStore({mode,query}:{mode:'admin'|'agent';query:{tienda?:string;resultado?:string}}){
 const db=await createClient();if(!db)redirect('/login')
 const {data:{user}}=await db.auth.getUser();if(!user?.email_confirmed_at)redirect('/login')
 const admin=mode==='admin',path=admin?'/empresa/tienda':'/agente/tienda'
 let agent:{agent_id:string;display_name:string}|null=null
 if(admin){const a=await db.rpc('fivip_is_super_admin');if(a.error||a.data!==true)redirect('/empresa')}
 else {const a=await db.rpc('fivip_my_agent_access');agent=(a.data??[]).find((x:{company_id:string;agent_status:string})=>x.company_id===companyId&&x.agent_status==='active')??null;if(a.error||!agent)redirect('/agente')}
 const [storesResult,agentsResult]=await Promise.all([db.from('fivip_storefronts').select('id,agent_id,slug,name,description,whatsapp,logo_path,published').order('name'),admin?db.from('fivip_agents').select('id,display_name,status').eq('company_id',companyId).eq('status','active').order('display_name') : Promise.resolve({data:[],error:null})])
 const stores:Storefront[]=storesResult.data??[],agents=agentsResult.data??[]
 const selected=stores.find(s=>s.id===query.tienda)??stores[0]
 const freeAgents=agents.filter(a=>!stores.some(s=>s.agent_id===a.id))
 const productsResult=selected?await db.from('fivip_store_products').select('id,store_id,sku,name,category,variant,description,currency,cost,price,stock,reserved,fulfillment,active,image_path').eq('store_id',selected.id).is('source_product_id',null).order('name').limit(200):{data:[],error:null}
 const products:Product[]=productsResult.data??[]
 return <main className="min-h-dvh bg-[#101010] p-4 text-white"><div className="mx-auto max-w-6xl space-y-4">
 <a className="inline-flex items-center gap-2 text-sm text-[#D4AF37]" href={admin?'/empresa':'/agente'}><ArrowLeft size={17}/> Inicio</a>
 <header className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="flex items-center gap-2 text-2xl font-bold"><Store className="text-[#D4AF37]"/> {admin?'FIVIP STORE · Administración':'Mi tienda'}</h1><p className="mt-1 text-sm text-zinc-400">Catálogo e inventario independiente por tienda.</p></div><a className={secondary} href={path+'/pedidos'}>Ver pedidos y ventas</a><a className={secondary} href={path+'/mayorista'+(selected?'?tienda='+selected.id:'')}>Catálogo mayorista</a><a className={secondary} href="/tienda">Ver tiendas públicas</a></header>
 {query.resultado&&resultMessages[query.resultado]&&<p role="status" className="rounded-lg border border-[#D4AF37]/40 bg-[#292216] p-3 text-sm">{resultMessages[query.resultado]}</p>}
 {storesResult.error?<p role="alert">No se pudo consultar el módulo.</p>:<>
 {admin&&<section className={panel}><h2 className="font-bold">Tiendas registradas</h2><div className="grid gap-2 sm:grid-cols-3">{stores.map(s=><a key={s.id} href={path+'?tienda='+s.id} className={'flex flex-col gap-1 rounded-xl border p-3 '+(selected?.id===s.id?'border-[#D4AF37] bg-[#292216]':'border-zinc-700')}><strong>{s.name}</strong><span className="text-xs text-zinc-400">{s.agent_id?'Agente':'Central FIVIP'} · {s.published?'Publicada':'Borrador'}</span><span className="text-xs text-[#D4AF37]">/{s.slug}</span></a>)}</div></section>}
 {((admin&&freeAgents.length>0)||(!admin&&!stores.length))&&<section className={panel}><h2 className="flex items-center gap-2 font-bold"><Plus size={18}/> Crear {admin?'tienda de agente':'mi tienda'}</h2><form action={createStore.bind(null,mode)} className="grid gap-3 sm:grid-cols-2">
 {admin&&<label className="block text-sm">Agente<select name="agent_id" required className={field}><option value="">Seleccionar</option>{freeAgents.map(a=><option key={a.id} value={a.id}>{a.display_name}</option>)}</select></label>}
 <label className="text-sm">Nombre comercial<input name="name" required minLength={3} maxLength={90} className={field} defaultValue={admin?'':agent?.display_name}/></label>
 <label className="text-sm">Enlace personalizado<input name="slug" required pattern="[a-z0-9][a-z0-9-]{2,39}" minLength={3} maxLength={40} className={field} placeholder="mi-tienda"/><span className="text-xs text-zinc-400">/tienda/mi-tienda (no se cambia después)</span></label><button className={button}>Crear borrador</button></form></section>}
 {selected&&<><section className={panel}><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">{selected.name}</h2><span className={'rounded-full px-3 py-1 text-xs '+(selected.published?'bg-green-900/40 text-green-200':'bg-amber-900/40 text-amber-200')}>{selected.published?'Publicada':'Borrador · no visible'}</span></div>
 <div className="flex items-center gap-3"><Photo path={selected.logo_path} alt="Logo"/><div className="min-w-0"><p className="text-xs text-zinc-400">Enlace de tienda</p><p className="break-all text-sm text-[#D4AF37]">{storeBase+'/'+selected.slug}</p>{selected.published&&<a className="mt-1 inline-block text-sm underline" href={'https://wa.me/?text='+encodeURIComponent('Visita '+selected.name+' '+storeBase+'/'+selected.slug)} target="_blank" rel="noopener noreferrer">Compartir por WhatsApp</a>}</div></div>
 <form action={saveStore.bind(null,mode)} className="space-y-3"><input type="hidden" name="store_id" value={selected.id}/><div className="grid gap-3 sm:grid-cols-2"><label className="text-sm">Nombre comercial<input name="name" className={field} required minLength={3} maxLength={90} defaultValue={selected.name}/></label><label className="text-sm">WhatsApp comercial público (opcional)<input name="whatsapp" className={field} type="tel" pattern="[+]?[1-9][0-9]{7,14}" placeholder="519XXXXXXXX" defaultValue={selected.whatsapp??''}/></label></div><label className="block text-sm">Descripción<textarea name="description" maxLength={400} rows={2} className={field} defaultValue={selected.description}/></label><label className="block text-sm">Logo público (máx. 900 KB)<input type="file" name="logo" className={field} accept="image/jpeg,image/png,image/webp"/></label><button className={secondary}>Guardar perfil comercial</button></form>
 {admin?<form className="border-t border-zinc-700 pt-3" action={publishStore}><input type="hidden" name="store_id" value={selected.id}/><input type="hidden" name="published" value={String(!selected.published)}/><button className={button}><Globe size={17} className="mr-1 inline"/>{selected.published?'Ocultar tienda':'Publicar tienda'}</button></form>:!selected.published&&<p className="text-sm text-amber-200">El administrador debe habilitar tu tienda para que sea pública.</p>}
 </section>
 <section className={panel}><h2 className="font-bold">Inventario</h2><div className="grid grid-cols-3 gap-2">{[['SKU cargados',products.length],['Unidades propias',products.filter(p=>p.fulfillment==='OWN').reduce((a,p)=>a+p.stock,0)],['Por encargo',products.filter(p=>p.fulfillment==='ON_ORDER').length]].map(([k,v])=><div key={k} className="rounded-xl bg-zinc-800 p-3"><p className="text-xs text-zinc-300">{k}</p><p className="text-xl font-bold text-[#D4AF37]">{v}</p></div>)}</div><details className="rounded-xl border border-[#D4AF37]/40 p-3"><summary className="cursor-pointer font-bold text-[#D4AF37]">+ Registrar producto</summary><div className="mt-3"><ProductForm mode={mode} store={selected}/></div></details>
 {productsResult.error?<p role="alert">No se pudo consultar el inventario.</p>:!products.length?<p className="rounded-xl bg-zinc-800 p-4 text-sm">Aún no hay productos. Registra el primero para preparar el catálogo.</p>:<div className="space-y-2">{products.map(p=><details key={p.id} className="rounded-xl border border-zinc-700 p-3"><summary className="cursor-pointer list-none"><div className="flex items-center gap-3"><Photo path={p.image_path} alt={p.name}/><div className="min-w-0 flex-1"><strong className="block break-words">{p.name}</strong><p className="text-xs text-zinc-400">{p.sku} · {p.variant||p.category} · {p.fulfillment==='OWN'?p.stock+' unidades · '+(p.reserved??0)+' reservadas':'Por encargo'} · {p.active?'Visible':'Oculto'}</p><p className="text-sm text-[#D4AF37]">{productMoney(p.price,p.currency)} <span className="text-xs text-zinc-400">· Margen bruto unitario {productMoney(Number(p.price)-Number(p.cost),p.currency)}</span></p></div><span className="text-sm text-[#D4AF37]">Editar</span></div></summary><div className="mt-3 border-t border-zinc-700 pt-3"><ProductForm mode={mode} store={selected} product={p}/></div></details>)}</div>}
 <p className="text-xs text-zinc-400">Costo y stock privados. Máximo 200 SKU en esta vista. Las reservas reducen la disponibilidad; el stock físico se descuenta al verificar el pago.</p></section></>}
 </>}
 </div></main>
}
