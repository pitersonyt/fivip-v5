import {redirect} from 'next/navigation'
import {createClient} from '@/lib/supabase/server'
import {importMhSnapshot} from '@/app/actions/store-mh'
import {mhSource,mhCategories,mhSizes,mhCode,mhIsFresh,type MhCategory} from '@/lib/store-mh'
export const dynamic='force-dynamic'
const field='mt-1 block w-full rounded-lg border border-zinc-600 bg-[#101010] px-3 py-2.5 text-white placeholder:text-zinc-400'
const panel='space-y-3 rounded-2xl border border-zinc-700 bg-[#181818] p-4 sm:p-5'
const button='rounded-xl bg-[#D4AF37] px-4 py-2.5 font-bold text-[#101010]'
const link='rounded-lg border border-[#D4AF37]/50 px-3 py-2 text-sm font-semibold text-[#D4AF37]'
const path='/empresa/tienda/proveedores'
export default async function Page({searchParams}:{searchParams:Promise<{category?:string;q?:string;page?:string;resultado?:string;count?:string}>}){
 const db=await createClient();if(!db)redirect('/login')
 const {data:{user},error}=await db.auth.getUser();if(error||!user?.email_confirmed_at)redirect('/login')
 const role=await db.rpc('fivip_is_super_admin');if(role.error||role.data!==true)redirect('/empresa')
 const p=await searchParams
 const category=p.category&&Object.hasOwn(mhCategories,p.category)?p.category as MhCategory:''
 const q=p.q&&mhCode.test(p.q)?p.q:''
 const page=Math.min(1000,Math.max(1,Math.floor(Number(p.page)||1))),size=50
 let query=db.from('fivip_store_mh_catalog').select('category,source_code,available_sizes,checked_at',{count:'exact'}).order('category').order('source_code')
 if(category)query=query.eq('category',category)
 if(q)query=query.ilike('source_code','%'+q.replaceAll('_','\\_')+'%')
 const [result,latest]=await Promise.all([query.range((page-1)*size,page*size-1),db.from('fivip_store_mh_catalog').select('checked_at').order('checked_at',{ascending:false}).limit(1).maybeSingle()])
 const rows=result.data??[],total=result.count??0
 const format=(d:string)=>new Date(d).toLocaleString('es-PE',{timeZone:'America/Lima',dateStyle:'short',timeStyle:'short'})
 const href=(n:number)=>path+'?'+new URLSearchParams({category,q,page:String(n)})
 return <main className="min-h-dvh bg-[#101010] p-4 text-white"><div className="mx-auto max-w-5xl space-y-4">
 <a href="/empresa/tienda" className="text-sm text-[#D4AF37]">← FIVIP STORE</a>
 <header className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-bold">Proveedor MH</h1><p className="text-sm text-zinc-300">Camisas y polos de hombre · Catálogo por encargo</p></div><a href={mhSource} target="_blank" rel="noopener noreferrer" className={link}>Consultar catálogo MH ↗</a></header>
 <section className={panel}><div className="grid gap-3 sm:grid-cols-2"><div><p className="text-sm text-zinc-300">Modelos en esta consulta</p><p className="text-2xl font-bold text-[#D4AF37]">{result.error?'—':total}</p></div><div><p className="text-sm text-zinc-300">Última captura registrada (Lima)</p><p className="font-semibold">{latest.data?format(latest.data.checked_at):'Sin captura'}</p></div></div><p className="rounded-lg border border-amber-600/50 bg-[#292216] p-3 text-sm text-amber-100">Disponibilidad orientativa, no unidades. Confirma con MH antes de vender o cobrar. No modifica el almacén ni publica productos. Una captura de más de 24 horas requiere revisión.</p></section>
 {p.resultado&&<p role="status" className={panel}>{p.resultado==='saved'?'Captura registrada. Los códigos repetidos se actualizaron sin duplicarlos.':p.resultado==='invalid'?'Revisa el formato y confirma que verificaste los datos. No se guardó nada.':'No se pudo importar. Intenta nuevamente.'}</p>}
 <section className={panel}><h2 className="font-bold">Disponibilidad por modelo y talla</h2><form className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]" action={path} method="get"><label className="text-sm">Corte<select name="category" defaultValue={category} className={field}><option value="">Todos</option>{Object.entries(mhCategories).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label className="text-sm">Código MH<input name="q" defaultValue={q} placeholder="Ej. 1#ML0000" className={field}/></label><button className={button+' self-end'}>Buscar</button></form>
 {result.error?<p role="alert">No se pudo consultar la captura.</p>:rows.length===0?<p className="text-sm text-zinc-300">No hay modelos registrados en esta consulta.</p>:<div className="space-y-2">{rows.map(r=>{const fresh=mhIsFresh(r.checked_at);return <div key={r.category+':'+r.source_code} className="grid gap-2 rounded-xl border border-zinc-700 p-3 sm:grid-cols-[1fr_auto] sm:items-center"><div><strong>{r.source_code}</strong><p className="text-xs text-zinc-300">{mhCategories[r.category as MhCategory]} · {format(r.checked_at)}</p>{!fresh&&<p className="text-xs text-amber-300">Revisar disponibilidad</p>}</div><div className="flex flex-wrap gap-2">{mhSizes.map(s=>{const yes=r.available_sizes.includes(s);return <span key={s} title={!fresh?'Captura antigua':yes?'Disponible según MH':'No disponible según MH'} className={'rounded-md border px-3 py-1 text-sm font-semibold '+(!fresh?'border-zinc-600 text-zinc-400':yes?'border-green-600/60 bg-green-950 text-green-200':'border-zinc-600 text-zinc-400 line-through')}>{s}</span>})}</div></div>})}</div>}
 <p className="text-xs text-zinc-300">Verde: disponible en la captura. Tachado: no disponible. Gris sin tachar: captura antigua.</p><div className="flex items-center justify-between gap-2">{page>1?<a href={href(page-1)} className={link}>Anterior</a>:<span/>}<span className="text-sm text-zinc-300">Página {page} de {Math.max(1,Math.ceil(total/size))}</span>{page*size<total?<a href={href(page+1)} className={link}>Siguiente</a>:<span/>}</div></section>
 <details className={panel}><summary className="cursor-pointer font-bold text-[#D4AF37]">Actualizar captura de MH</summary><form action={importMhSnapshot} className="space-y-3"><p className="text-sm text-zinc-300">Importa las tallas que aparecen habilitadas en el sitio público. Los códigos no incluidos conservan su captura anterior. No se consulta ni modifica ninguna cuenta del proveedor.</p><label className="block text-sm">Corte<select name="category" className={field} defaultValue={category||'regular'}>{Object.entries(mhCategories).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label className="block text-sm">Un código por línea: código | tallas disponibles<textarea required name="snapshot" rows={5} maxLength={100000} placeholder={'1#ML0000 | S,L\n1#ML0003 | S,M,L\nCODIGO | -'} className={field}/></label><label className="flex items-start gap-2 text-sm"><input type="checkbox" required name="verified" className="mt-1"/>Verifiqué estas tallas en el catálogo de MH. Un guion significa ninguna talla disponible.</label><button className={button}>Guardar captura</button></form></details>
 <p className="text-sm text-zinc-400">Los costos, precios al mayor y al detal y las fotografías propias o autorizadas se gestionan en el inventario FIVIP. Esta consulta no realiza pedidos al proveedor.</p></div></main>
}
