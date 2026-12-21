import { REMITTANCE_QUEUE_PAGE_SIZE } from '@/lib/remittance-queue'
export function QueuePagination({ page, count, base, params }: { page:number; count:number|null; base:string; params:Record<string,string> }) {
 const pages = count===null?null:Math.max(1,Math.ceil(count/REMITTANCE_QUEUE_PAGE_SIZE))
 const href=(p:number)=>base+'?'+new URLSearchParams({...params,pagina:String(p)}).toString()
 return <nav aria-label="Páginas de registros" className="flex flex-wrap items-center gap-3 text-sm"><span className="text-zinc-400">{count===null?'Total no disponible':count+' registros'} · Página {page}{pages!==null?' de '+pages:''}</span>{page>1&&<a href={href(page-1)} className="rounded-lg border border-zinc-700 px-3 py-2">Anterior</a>}{pages!==null&&page<pages&&<a href={href(page+1)} className="rounded-lg border border-zinc-700 px-3 py-2">Siguiente</a>}</nav>
}
