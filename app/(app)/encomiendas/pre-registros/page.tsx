import {ReceptionQR} from '@/components/encomiendas/reception-qr'
import {accountReceptionToken} from '@/lib/reception-token'
import {guestReceptionToken} from '@/lib/guest-reception-token'
import {cancelShipping} from '@/app/cliente/encomiendas/cancel'
import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRightLeft, FileText, Plus } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { PageHeader } from '@/components/page-header'
import { StatGrid } from '@/components/stat-card'
import { RecordsTable, StatusBadge } from '@/components/encomiendas/records-table'
import { formatDate, preregistrosPage } from '@/lib/encomiendas'
import { listPreregistros } from '@/lib/encomiendas-data'
import { createClient } from '@/lib/supabase/server'
import { acceptGuestPreregistro, cancelGuestAdmin, saveFobCatalog, saveFobSettings } from '@/app/pre-registro/actions'
import { declarationDefaults, declarationMeta } from '@/lib/preregistro-declaration'

export const metadata: Metadata = { title: 'Pre-registros' }

type GuestRow = { id:string; created_at:string; expires_at:string; cancelled_at:string|null; payload:Record<string, string|number|null> }
const publicUrl='https://fivip-pro-gestion.vercel.app/pre-registro'

export default async function Page({searchParams}:PageProps<'/encomiendas/pre-registros'>) {
  const { data, error } = await listPreregistros()
  const config = preregistrosPage
  const db=await createClient()
  const guests=db?await db.from('fivip_guest_preregistros').select('id,created_at,payload,expires_at,cancelled_at').is('accepted_id',null).order('created_at',{ascending:false}).limit(100):null
  const guestRows=(guests?.data??[]) as GuestRow[]
  const incoming=guestRows.filter(g=>!g.cancelled_at&&Date.parse(g.expires_at)>Date.now())
  const archived=guestRows.filter(g=>g.cancelled_at||Date.parse(g.expires_at)<=Date.now())
  const params=await searchParams
  const cancelResult=(params as {cancel?:string}).cancel
  const guestError=params.errorguest==='1'
  const search=typeof params.fobq==='string'?params.fobq.trim().replace(/[^\p{L}\p{N}\s-]/gu,'').slice(0,70):''
  const pageSize=40
  const parsedPage=typeof params.fobpage==='string'?Number(params.fobpage):1
  const catalogPage=Number.isSafeInteger(parsedPage)?Math.max(1,Math.min(parsedPage,1000)):1
  let catalogQuery=db?.from('fivip_fob_catalog').select('name,category,unit_usd,active',{count:'exact'}).order('category').order('name')
  if(search){
    const terms=[...new Set([search,search.normalize('NFD').replace(/[\u0300-\u036f]/g,'')])]
    catalogQuery=catalogQuery?.or(terms.flatMap(term=>['name.ilike.%'+term+'%','category.ilike.%'+term+'%']).join(','))
  }
  const catalog=catalogQuery?await catalogQuery.range((catalogPage-1)*pageSize,catalogPage*pageSize-1):null
  const catalogCount=catalog?.count??0
  const catalogPages=Math.max(1,Math.ceil(catalogCount/pageSize))
  const catalogHref=(page:number)=>'/encomiendas/pre-registros?fobopen=1&fobpage='+page+'&fobq='+encodeURIComponent(search)+'#catalogo-fob'
  const settings=db?await db.from('fivip_fob_settings').select('warn_pct,review_pct').eq('id',1).maybeSingle():null

  return (
    <>
      <PageHeader
        title={config.title}
        description={config.description}
        actions={
          <div className="flex flex-wrap gap-2"><a href={publicUrl} target="_blank" rel="noopener noreferrer" className={buttonVariants({variant:"outline"})}>Abrir enlace público</a><a href={"https://wa.me/?text="+encodeURIComponent("Completa tu pre-registro de encomienda FIVIP PRO: "+publicUrl)} target="_blank" rel="noopener noreferrer" className={buttonVariants({variant:"outline"})}>Compartir por WhatsApp</a><Link href="/encomiendas/pre-registros/nuevo" className={buttonVariants()}>
            <Plus aria-hidden="true" />
            Nuevo pre-registro
          </Link></div>
        }
      />
      <StatGrid stats={config.stats} />
      <section className="grid gap-3 rounded-xl border border-border bg-card p-4">
        <h2 className="font-semibold">Solicitudes del enlace público <span className="text-muted-foreground">({incoming.length})</span></h2>
        <p className="text-sm text-muted-foreground break-all">{publicUrl}</p>
        {guestError&&<p role="alert" className="text-sm text-destructive">No se pudo aceptar la solicitud. Comprueba que la agencia esté disponible.</p>}
        {guests?.error ? <p role="alert" className="text-sm text-destructive">No pudimos cargar las solicitudes públicas.</p> : !incoming.length ? <p className="text-sm text-muted-foreground">No hay solicitudes públicas pendientes.</p> : incoming.map(g=>{
          const p=g.payload
          const meta=declarationMeta(String(p.contenido_declarado??''))
          let token:string|null=null;try{token=guestReceptionToken(g.id)}catch{/* key unavailable; existing review flow remains available */}
          const raw=String(p.remitente_telefono??'').replace(/\D/g,'');const phone=/^9\d{8}$/.test(raw)?'51'+raw:/^519\d{8}$/.test(raw)?raw:'';const soon=Date.parse(g.expires_at)-Date.now()<=48*3600*1000
          return <article key={g.id} className="grid gap-2 rounded-lg border border-border p-3 text-sm sm:grid-cols-[1fr_auto]">
            <div className="min-w-0 break-words"><p className="font-semibold">{p.remitente_nombre} → {p.destinatario_nombre}</p><p className="text-muted-foreground">Referencia {g.id.slice(0,8).toUpperCase()} · {formatDate(g.created_at.slice(0,10))}</p><p>{p.destinatario_ciudad}, {p.destinatario_estado} · {p.agencia_zoom}</p><p>{p.cantidad_paquetes} paquete(s) · FOB USD {p.valor_fob}</p><p className={soon?'font-semibold text-amber-500':'text-muted-foreground'}>Vence: {new Date(g.expires_at).toLocaleString('es-PE',{timeZone:'America/Lima'})}</p>{meta&&<p className='font-semibold text-amber-500'>{meta.kind==='electronic'?'ELECTRÓNICO · PENDIENTE DE APROBACIÓN':meta.review==='normal'?'DECLARACIÓN INTELIGENTE':'REVISAR FOB / CONTENIDO'}</p>}
              <details className="mt-2"><summary className="cursor-pointer font-semibold">Ver datos declarados</summary><div className="mt-2 grid gap-1 text-xs"><p>Remitente: {p.remitente_documento} · {p.remitente_telefono}</p><p>Dirección: {p.remitente_direccion}</p><p>Destinatario: {p.destinatario_documento} · {p.destinatario_telefono}</p>{declarationDefaults(String(p.contenido_declarado??"")).filter(r=>r.descripcion).map((r,i)=><p key={i}>{r.cantidad} × {r.descripcion} · USD {r.valor}</p>)}{meta&&<><p className='mt-2 font-bold'>Detalle original</p>{meta.detail.map((r,i)=><p key={'original'+i}>{r.cantidad} × {r.descripcion} · USD {r.valor}</p>)}{meta.reasons.map(r=><p key={r} className='text-amber-500'>{r}</p>)}{meta.electronic&&Object.entries(meta.electronic).map(([k,v])=><p key={k}>{k.toUpperCase()}: {v}</p>)}</>}</div></details>
            </div>
            <div className="grid self-center gap-2"><Link href={`/encomiendas/pre-registros/${g.id}/documento?guest=1`} className={buttonVariants({size:"sm",variant:"outline"})}>Documento del remitente (A4)</Link>{token&&<ReceptionQR token={token} receipt={{reference:g.id.slice(0,8).toUpperCase(),sender:String(p.remitente_nombre??''),destination:[p.destinatario_ciudad,p.destinatario_estado,'Venezuela'].filter(Boolean).join(', '),delivery:String(p.agencia_zoom??''),packages:Number(p.cantidad_paquetes)||null,expiresAt:g.expires_at,validityDays:7}}/>}{soon&&phone&&<a className={buttonVariants({size:"sm",variant:"outline"})} target="_blank" rel="noopener noreferrer" href={'https://wa.me/'+phone+'?text='+encodeURIComponent('FIVIP PRO: tu pre-registro '+g.id.slice(0,8).toUpperCase()+' vence en las próximas 48 horas. Entrega tu encomienda antes del vencimiento.')}>Avisar por WhatsApp</a>}<form action={acceptGuestPreregistro} className="self-center"><input type="hidden" name="id" value={g.id}/><button className={buttonVariants({size:"sm"})} type="submit">Aceptar y revisar envío</button></form><form action={cancelGuestAdmin} className="grid gap-1"><input name="id" type="hidden" value={g.id}/><label className="text-xs"><input name="confirm" type="checkbox" required/> Confirmar cancelación</label><button className="rounded border px-2 py-1 text-xs text-red-500">Cancelar solicitud</button></form></div>
          </article>
        })}
      {archived.length>0&&<details><summary className="cursor-pointer text-sm">Historial público vencido o cancelado ({archived.length})</summary>{archived.map(g=><p key={g.id} className="mt-2 text-xs text-muted-foreground">{g.id.slice(0,8).toUpperCase()} · {g.payload.remitente_nombre} · {g.cancelled_at?'Cancelado':'Vencido'}</p>)}</details>}
      </section>
      {cancelResult&&<p role="status" className="text-sm">{cancelResult==='ok'?'Pre-registro cancelado. Cupo liberado.':'No se pudo cancelar.'}</p>}
      {settings?.data&&<details id="catalogo-fob" open={params.fobopen==='1'||params.fobsaved==='1'||params.foberror==='1'||!!search||catalogPage>1?true:undefined} className="rounded-xl border border-border bg-card p-4"><summary className="cursor-pointer font-semibold">Catálogo privado de valores FOB sugeridos {!search&&<span className="text-muted-foreground">({catalogCount})</span>}</summary><div className="mt-4 grid gap-3">
        <p className="text-sm text-muted-foreground">Valores referenciales por unidad, no sustituyen la declaración del cliente. Los valores fuera del rango se revisan.</p>
        {params.foberror==='1'&&<p className="text-sm text-destructive">No se pudo guardar el cambio.</p>}{params.fobsaved==='1'&&<p className="text-sm text-green-500">Cambios guardados.</p>}
        <form action={saveFobSettings} className="flex flex-wrap items-end gap-2"><label className="grid gap-1 text-xs">Alerta %<input className="w-24 rounded border bg-card p-2" name="warn_pct" type="number" step="1" min="0" defaultValue={settings.data.warn_pct} required/></label><label className="grid gap-1 text-xs">Revisión %<input className="w-24 rounded border bg-card p-2" name="review_pct" type="number" step="1" min="1" max="1000" defaultValue={settings.data.review_pct} required/></label><button className={buttonVariants({size:'sm'})}>Guardar umbrales</button></form>
        <form action="/encomiendas/pre-registros#catalogo-fob" method="get" className="flex flex-wrap items-end gap-2"><input type="hidden" name="fobopen" value="1"/><label className="grid min-w-0 flex-1 gap-1 text-sm">Buscar artículo o categoría<input className="min-w-0 rounded border bg-card p-2" name="fobq" defaultValue={search} placeholder="Ej. camisa, juguetes, cocina" maxLength={70}/></label><button className={buttonVariants({size:'sm'})} type="submit">Buscar</button>{search&&<Link href="/encomiendas/pre-registros?fobopen=1#catalogo-fob" className={buttonVariants({size:'sm',variant:'outline'})}>Limpiar</Link>}</form>
        {catalog?.error?<p role="alert" className="text-sm text-destructive">No se pudo cargar el catálogo.</p>:<p className="text-xs text-muted-foreground">{catalogCount} referencias {search?'encontradas':''} · Página {catalogPage} de {catalogPages}</p>}
        {[...(catalog?.data??[]),{name:'',category:'',unit_usd:'',active:true}].map(r=><form key={r.name||'nuevo'} action={saveFobCatalog} className="grid gap-2 rounded-lg border border-border p-2 text-xs sm:grid-cols-[1fr_1.4fr_90px_auto_auto] sm:items-end"><label className="grid gap-1">Artículo<input name="name" required maxLength={70} defaultValue={r.name} readOnly={!!r.name} className="min-w-0 rounded border bg-card p-2 uppercase"/></label><label className="grid gap-1">Categoría<input name="category" required maxLength={70} defaultValue={r.category} className="min-w-0 rounded border bg-card p-2 uppercase"/></label><label className="grid gap-1">USD/u<input name="unit_usd" required type="number" min=".01" step=".01" defaultValue={r.unit_usd} className="w-full rounded border bg-card p-2"/></label><label className="flex items-center gap-1 p-2"><input name="active" type="checkbox" defaultChecked={r.active}/> Activo</label><button className={buttonVariants({size:'sm',variant:'outline'})}>{r.name?'Guardar':'Agregar'}</button></form>)}
        <nav aria-label="Paginación del catálogo" className="flex items-center justify-between gap-2">{catalogPage>1?<Link href={catalogHref(catalogPage-1)} className={buttonVariants({size:'sm',variant:'outline'})}>Anterior</Link>:<span/>}{catalogPage<catalogPages&&<Link href={catalogHref(catalogPage+1)} className={buttonVariants({size:'sm',variant:'outline'})}>Siguiente</Link>}</nav>
      </div></details>}
      <RecordsTable
        title={config.tableTitle}
        columns={config.columns}
        emptyTitle={config.emptyTitle}
        emptyDescription={config.emptyDescription}
        error={error}
        rows={data.map((p) => ({
          key: p.id,
          cells: [
            <span key="c" className="font-mono text-xs">{p.codigo_env ?? '—'}</span>,
            formatDate(p.created_at),
            <div key="r" className="flex flex-col">
              <span className="font-medium text-foreground">{p.remitente_nombre}</span>
              <span className="text-xs text-muted-foreground">{p.remitente_telefono ?? ''}</span><Link className="text-xs underline" href={`/encomiendas/pre-registros/${p.id}/documento`}>Documento del remitente (A4)</Link>{p.registered_agent_id&&<span className="text-xs font-semibold text-amber-500">Registro de agente</span>}
            </div>,
            p.destinatario_nombre,
            <div key="d" className="grid gap-1"><span>{[p.destinatario_ciudad, p.destinatario_estado].filter(Boolean).join(', ') || '—'}</span>{p.delivery_mode==='DOOR'&&<span className="text-xs font-semibold text-amber-500">Puerta a puerta · Premium</span>}</div>,
            <div key="pkg">{p.cantidad_paquetes ?? '—'}<p className="text-xs text-muted-foreground">FOB US$ {Number(p.valor_fob??0).toFixed(2)}</p></div>,
            <div key="s" className="grid gap-1"><StatusBadge status={p.estado==='Pendiente'&&p.expires_at&&Date.parse(p.expires_at)<=Date.now()?'Vencido':p.estado}/>{p.estado==='Pendiente'&&p.expires_at&&<span className="text-xs text-muted-foreground">Vence {new Date(p.expires_at).toLocaleString('es-PE',{timeZone:'America/Lima'})}</span>}</div>,
            p.estado === 'Pendiente' && (!p.expires_at||Date.parse(p.expires_at)>Date.now()) ? (
              <div key="a" className="grid gap-2"><Link
                href={`/encomiendas/nueva?pre=${p.id}`}
                className={buttonVariants({ size: 'sm' })}
              >
                <ArrowRightLeft aria-hidden="true" />
                Convertir
              </Link><ReceptionQR token={accountReceptionToken(p.id)} receipt={{reference:p.codigo_env,sender:p.remitente_nombre,destination:[p.destinatario_ciudad,p.destinatario_estado,'Venezuela'].filter(Boolean).join(', '),delivery:p.delivery_mode==='DOOR'?'Entrega a domicilio':p.agencia_zoom,packages:p.cantidad_paquetes,expiresAt:p.expires_at,validityDays:p.expires_at&&Date.parse(p.expires_at)-Date.parse(p.created_at)<=8*86400000?7:14}}/><form action={cancelShipping} className="grid gap-1"><input name="id" type="hidden" value={p.id}/><input name="mode" type="hidden" value="admin"/><label className="text-xs"><input name="confirm" type="checkbox" required/> Confirmar cancelación</label><button className="rounded border px-2 py-1 text-xs text-red-500">Cancelar</button></form></div>
            ) : p.encomienda_id ? (
              <Link
                key="a"
                href={`/encomiendas/documentos/${p.encomienda_id}/declaracion`}
                className={buttonVariants({ size: 'sm', variant: 'outline' })}
              >
                <FileText aria-hidden="true" />
                Ver encomienda
              </Link>
            ) : (
              '—'
            ),
          ],
        }))}
      />
    </>
  )
}
