import {redirect} from 'next/navigation'
import {revalidatePath} from 'next/cache'
import {createClient} from '@/lib/supabase/server'
import {inventoryReady,sealAccount,openAccount} from '@/lib/fazzil-crypto'
import {stockTypes,fazzilDate} from '@/lib/fazzil'
import {SubmitButton} from '@/components/ui/submit-button'
import {QueuePagination} from '@/components/remittance-queue-pagination'
import {queuePage,queueRange,queueCount} from '@/lib/remittance-queue'
const path='/entretenimiento/fazzil/inventario'
export const dynamic='force-dynamic'
async function admin(){
 const db=await createClient();if(!db)throw Error('Servicio no disponible')
 const {data,error}=await db.auth.getUser()
 if(error||!data.user)redirect('/login')
 const access=await db.rpc('fivip_is_super_admin')
 if(access.error||access.data!==true)redirect('/cliente')
 return db
}
async function add(form:FormData){
 'use server'
 const db=await admin(),type=String(form.get('type')??''),username=String(form.get('username')??'').trim(),password=String(form.get('password')??''),costRaw=String(form.get('cost')??'')
 const stock=stockTypes.find(s=>type===s.provider+':'+s.months)
 if(!stock||!username||username.length>200||!password||password.length>200||!/^\d{1,6}(\.\d{1,2})?$/.test(costRaw)||form.get('confirm')!=='on')redirect(path+'?resultado=invalido')
 if(!inventoryReady())redirect(path+'?resultado=clave')
 const secured=sealAccount(stock.provider,username,password)
 const {error}=await db.rpc('fivip_fazzil_add_stock',{p_provider:stock.provider,p_months:stock.months,p_cipher:secured.cipher,p_digest:secured.digest,p_hint:'•••'+username.slice(-Math.min(4,username.length)),p_cost:Number(costRaw)})
 if(error)redirect(path+'?resultado='+(error.code==='23505'?'duplicada':'error'))
 revalidatePath(path);revalidatePath('/entretenimiento/fazzil');redirect(path+'?resultado=guardada')
}
export default async function Page({searchParams}:{searchParams:Promise<{resultado?:string;pagina?:string;ver?:string}>}){
 const db=await admin(),p=await searchParams,page=queuePage(p.pagina),range=queueRange(page)
 const [counts,rows]=await Promise.all([
 Promise.all(stockTypes.map(s=>db.from('fazzil_inventory').select('id',{head:true,count:'exact'}).eq('provider',s.provider).eq('term_months',s.months).is('request_id',null))),
 db.from('fazzil_inventory').select('id,provider,term_months,username_hint,cost_usd,created_at,request_id,assigned_at',{count:'exact'}).order('created_at',{ascending:false}).order('id').range(range.from,range.to)
 ])
 let revealed:{username:string;password:string}|null=null,readError=false
 // Only reveal one explicitly selected account, on this server-rendered private page.
 if(p.ver&&/^[0-9a-f-]{36}$/i.test(p.ver)){
 const res=await db.rpc('fivip_fazzil_read_stock',{p_id:p.ver})
 try{if(res.error||!res.data)throw Error();revealed=openAccount(res.data)}catch{readError=true}
 }
 const messages:Record<string,string>={guardada:'Cuenta registrada en el inventario.',duplicada:'Ese usuario ya existe en este proveedor.',invalido:'Revisa los campos y la confirmación.',clave:'El cifrado no está configurado. No se guardó ninguna credencial.',error:'No se pudo registrar la cuenta.'}
 const field='mt-1 min-h-11 w-full rounded-lg border bg-background px-3'
 return <div className="space-y-4"><a href="/entretenimiento/fazzil" className="text-sm text-[#D4AF37]">← Solicitudes FAZZIL TV</a><header className="rounded-xl border bg-card p-4"><h1 className="text-2xl font-bold">Inventario FAZZIL TV</h1><p className="mt-1 text-sm text-muted-foreground">Registra exclusivamente cuentas creadas manualmente, sin uso. No se conecta con los proveedores.</p></header>
 <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{stockTypes.map((s,i)=>{const count=queueCount(counts[i]);return <div key={s.label} className="rounded-xl border bg-card p-3"><p className="text-sm">{s.label}</p><strong className="text-2xl text-[#D4AF37]">{count??'—'}</strong><p className="text-xs text-muted-foreground">Disponibles</p>{count!==null&&count<=3&&<p className="mt-2 text-xs font-semibold text-amber-500">Reponer inventario</p>}</div>})}</div>
 {p.resultado&&messages[p.resultado]&&<p role="status" className="rounded-lg border p-3 text-sm">{messages[p.resultado]}</p>}
 <section className="space-y-3 rounded-xl border bg-card p-4"><h2 className="font-bold">Registrar cuenta</h2>{!inventoryReady()?<p className="text-sm">Cifrado no disponible. Registro deshabilitado.</p>:<form action={add} className="grid gap-3 sm:grid-cols-2" autoComplete="off">
 <label className="text-sm">Proveedor y duración<select name="type" className={field}>{stockTypes.map(s=><option key={s.label} value={s.provider+':'+s.months}>{s.label}</option>)}</select></label>
 <label className="text-sm">Costo proveedor, US$<input name="cost" type="number" min="0" max="999999" step="0.01" required className={field}/></label>
 <label className="text-sm">Usuario de acceso<input name="username" required maxLength={200} className={field} autoComplete="off"/></label>
 <label className="text-sm">Contraseña de acceso<input name="password" type="password" required maxLength={200} autoComplete="new-password" className={field}/></label>
 <label className="flex gap-2 text-sm sm:col-span-2"><input name="confirm" required type="checkbox"/> Confirmo que es una cuenta autorizada, sin uso, con vigencia completa aún no iniciada y disponible para entregar.</label>
 <SubmitButton label="Guardar cuenta cifrada" className="min-h-11 rounded-lg bg-[#D4AF37] px-3 font-bold text-black sm:col-span-2"/></form>}</section>
 {revealed&&<section className="rounded-xl border bg-card p-4"><div className="flex justify-between"><h2 className="font-bold">Credenciales de la cuenta seleccionada</h2><a href={path} className="text-sm text-[#D4AF37]">Ocultar</a></div><p className="break-all">Usuario: {revealed.username}</p><p className="break-all">Contraseña: {revealed.password}</p></section>}{readError&&<p>No se pudieron consultar las credenciales.</p>}
 <section className="space-y-3 rounded-xl border bg-card p-4"><h2 className="font-bold">Cuentas registradas</h2><QueuePagination page={page} count={queueCount(rows)} base={path} params={{}}/>{rows.error?<p>Inventario no disponible.</p>:!rows.data?.length?<p className="text-sm text-muted-foreground">Aún no hay cuentas registradas.</p>:rows.data.map(r=><article key={r.id} className="flex flex-wrap justify-between gap-2 border-t pt-3 text-sm"><div><p className="font-semibold">{r.provider==='OLEADA'?'Oleada':'Stella'} · {r.term_months} mes(es) · {r.username_hint}</p><p className="text-xs text-muted-foreground">Costo US$ {Number(r.cost_usd).toFixed(2)} · {fazzilDate(r.created_at)}</p><p>{r.request_id?'Asignada (no reutilizar)':'Disponible'}</p></div><a href={path+'?ver='+r.id} className="self-center rounded-lg border px-3 py-2 text-[#D4AF37]">Ver credenciales</a></article>)}</section></div>
}
