'use client'
import {useState,useRef} from 'react'
import {useRouter} from 'next/navigation'
import {Check, Tv, Trophy, Film, Smartphone, Globe} from 'lucide-react'
import CaptureEditor from '@/components/capture-editor'
import {createClient} from '@/lib/supabase/client'
import {fazzilOffers,localFazzilPrice,fazzilMoney,type FazzilSelection,type FazzilOptions} from '@/lib/fazzil'

const gold='rounded-xl border border-[#D4AF37]/50 bg-[#292216]'
export default function FazzilCheckout({options,premium,existing,locked=false}:{options:FazzilOptions;premium:boolean;locked?:boolean;existing?:{id:string;plan:string;term_months:number;price_usd:number}}){
 const available=fazzilOffers.filter(o=>premium?!(o.months===1&&['PERSONAL','MULTI'].includes(o.plan)):!['PREMIUM','UPGRADE'].includes(o.plan))
 const legacy=existing?{plan:existing.plan,months:existing.term_months,price:Number(existing.price_usd),label:'Solicitud existente'}:null
 const [tier,setTier]=useState<'standard'|'premium'>(legacy&&['MULTI','UPGRADE'].includes(legacy.plan)?'premium':'standard')
 const [months,setMonths]=useState(legacy?.months??1),[methodId,setMethodId]=useState(''),[file,setFile]=useState<File|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[copied,setCopied]=useState(false)
 const lock=useRef(false),uploaded=useRef<string|null>(null),router=useRouter()
 const standard=available.filter(o=>['PERSONAL','PREMIUM'].includes(o.plan)).sort((a,b)=>a.months-b.months),higher=available.filter(o=>['MULTI','UPGRADE'].includes(o.plan))
 const offer:FazzilSelection=legacy??((tier==='standard'?standard.find(o=>o.months===months):higher[0])??standard[0])
 const local=localFazzilPrice(offer,options.price)
 const method=options.methods.find(m=>m.id===methodId)
 const amount=method?(method.currency==='USDT'?offer.price:local):null
 const inStock=(options.stock[(tier==='premium'?'STELLA':'OLEADA')+':'+offer.months]??0)>0
 function select(next:'standard'|'premium'){setTier(next);setMonths(1);setError('');setMethodId('');setFile(null);uploaded.current=null}
 async function submit(){
  if(lock.current||!options.country||(!existing&&!inStock)||(offer.price>0&&(!method||amount===null||!file)))return
  setBusy(true);lock.current=true;setError('')
  try{
   const db=createClient(),{data:{user}}=await db.auth.getUser()
   if(!user)throw Error('Inicia sesión de nuevo.')
   if(offer.price>0&&file&&!uploaded.current){
    const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[file.type]
    if(!ext||file.size<1||file.size>5242880)throw Error('La captura debe ser JPG, PNG o WEBP de hasta 5 MB.')
    const path=user.id+'/'+crypto.randomUUID()+'.'+ext
    const res=await db.storage.from('fivip-fazzil-payments').upload(path,file,{contentType:file.type,upsert:false})
    if(res.error)throw Error('No se pudo cargar el comprobante. Intenta de nuevo sin repetir el pago.')
    uploaded.current=path
   }
   const result=await db.rpc('fivip_fazzil_checkout',{p_plan:offer.plan,p_months:offer.months,p_account:offer.price>0?method?.id:null,p_amount:offer.price>0?amount:0,p_proof:offer.price>0?uploaded.current:null,p_existing:existing?.id??null})
   if(result.error)throw Error(result.error.message)
   router.replace('/cliente/fazzil?resultado=enviada');router.refresh()
  }catch(e){setError(e instanceof Error?e.message:'No se pudo enviar la solicitud. No repitas el depósito.');lock.current=false;setBusy(false)}
 }
 if(!options.country)return <div className={gold+' p-4'}><p>Completa tu país de residencia para ver la programación y opciones de pago.</p><a className="mt-3 block font-semibold text-[#D4AF37]" href="/cliente/cuenta">Completar mi perfil →</a></div>
 return <div className="space-y-4">
 <div className="flex gap-2 items-center text-sm text-zinc-300"><Globe size={18}/><span>Programación para <strong className="text-white">{options.country}</strong></span><a href="/cliente/cuenta" className="ml-auto text-[#D4AF37]">Cambiar país</a></div>
 {<div className="grid gap-3 sm:grid-cols-2">
 {(['standard','premium'] as const).map(t=>{const isPremium=t==='premium',monthly=isPremium?higher[0]:standard[0],selected=tier===t,monthlyLocal=localFazzilPrice(monthly,options.price);return <button type="button" key={t} aria-pressed={selected} disabled={busy||!!existing||locked} onClick={()=>select(t)} className={'flex flex-col gap-3 rounded-2xl border p-4 text-left '+(selected?'border-[#D4AF37] bg-[#292216]':'border-zinc-700 bg-[#181818]')}>
 <div className="flex justify-between gap-2"><span className="text-[#D4AF37]">{isPremium?<Trophy size={24}/>:<Tv size={24}/>}</span>{selected&&<Check size={20} className="text-[#D4AF37]"/>}</div>
 <div><h3 className="text-xl font-bold">{isPremium?'Premium':'Standard'}</h3><p className="text-xs text-zinc-300">{isPremium?'Deportes y entretenimiento completo':'Básico · entretenimiento diario'}</p>{!(options.stock[(isPremium?'STELLA':'OLEADA')+':1']??0)&&<span className="mt-1 text-xs font-semibold text-amber-300">Temporalmente sin stock mensual</span>}</div>
 <div><p className="text-3xl font-bold text-[#D4AF37]">{monthly.price===0?'Incluido':'US$ '+monthly.price}</p><p className="text-sm text-zinc-300">{monthlyLocal!==null&&monthly.price>0?fazzilMoney(monthlyLocal,options.price!.currency)+' / mes':'Por mes'}</p></div>
 <ul className="space-y-2 text-sm"><li className="flex gap-2"><Smartphone size={17}/>{isPremium?'Hasta 3 dispositivos':'1 dispositivo'}</li><li className="flex gap-2"><Tv size={17}/>TV en vivo nacional e internacional</li><li className="flex gap-2"><Film size={17}/>Películas, series e infantiles</li><li className="flex gap-2"><Trophy size={17}/>{isPremium?'ESPN, DIRECTV y deportes premium':'Sin ESPN ni DIRECTV'}</li></ul>
 </button>})}</div>}
 <p className="text-xs text-zinc-400">Encuentra programación de {options.country}, noticias, entretenimiento y canales internacionales según disponibilidad de cada proveedor. Los canales pueden variar por país.</p>
 {!locked&&!existing&&tier==='standard'&&<div className="space-y-2"><p className="font-semibold">Duración de tu plan</p><div className="grid grid-cols-3 gap-2">{standard.map(o=><button type="button" key={o.months} disabled={busy} aria-pressed={months===o.months} onClick={()=>{setMonths(o.months);setMethodId('');setFile(null);uploaded.current=null;setError('')}} className={'rounded-lg border p-2 text-sm '+(months===o.months?'border-[#D4AF37] bg-[#292216]':'border-zinc-700')}><strong className="block">{o.months===7?'6 + 1 gratis':o.months+' mes'+(o.months===1?'':'es')}</strong><span>US$ {o.price}</span></button>)}</div></div>}
 {locked?<p className="rounded-xl border border-zinc-700 p-3 text-sm text-zinc-300">Ya tienes una solicitud pendiente o un acceso vigente. Podrás renovar cuando se acerque el vencimiento.</p>:<section className={gold+' space-y-3 p-4'}><h3 className="font-bold">Total de tu suscripción</h3><div className="grid gap-2 grid-cols-2 sm:grid-cols-3"><div><p className="text-xs text-zinc-400">Dólares</p><strong className="text-lg">US$ {offer.price}</strong></div><div><p className="text-xs text-zinc-400">USDT</p><strong className="text-lg">{offer.price} USDT</strong></div>{local!==null&&options.price?.currency!=='USD'&&<div><p className="text-xs text-zinc-400">Moneda local</p><strong className="text-lg">{fazzilMoney(local,options.price!.currency)}</strong></div>}</div>{!options.price&&offer.price>0&&<p className="text-xs text-amber-300">Tarifa local aún no disponible. Consulta las opciones en USDT.</p>}
 {!inStock&&!existing?<p className="rounded-lg border border-amber-600/50 p-3 text-sm text-amber-300">Temporalmente sin cuentas disponibles para este plan. No realices ningún pago. Consulta con soporte.</p>:offer.price===0?<p className="text-sm text-green-300">Beneficio incluido. No necesitas realizar un pago.</p>:<>
 <h3 className="font-semibold">Selecciona cómo pagar</h3>
 {!options.methods.length?<p className="text-sm text-amber-300">No hay medios activos en este momento. Contacta a soporte antes de pagar.</p>:<select disabled={busy} className="w-full rounded-lg border border-zinc-700 bg-[#101010] p-3" value={methodId} onChange={e=>{setMethodId(e.target.value);setCopied(false);setFile(null);uploaded.current=null;setError('')}}><option value="">Seleccionar forma de pago</option>{options.methods.map(m=><option value={m.id} key={m.id}>{m.method} · {m.currency}</option>)}</select>}
 {method&&amount!==null&&<div className="space-y-3 rounded-xl bg-[#181818] p-3"><p className="text-xl font-bold text-[#D4AF37]">{fazzilMoney(amount,method.currency)}</p><p>{method.label}</p>{method.holder&&<p>Titular: {method.holder}</p>}<p className="whitespace-pre-wrap break-words text-sm">{method.details}</p>{method.instructions&&<p className="whitespace-pre-wrap text-sm">{method.instructions}</p>}<button type="button" className="rounded-lg border border-[#D4AF37]/50 p-2 text-sm text-[#D4AF37]" onClick={async()=>{try{await navigator.clipboard.writeText([method.holder,method.details,method.instructions].filter(Boolean).join('\n'));setCopied(true)}catch{setCopied(false)}}}>{copied?'Copiado':'Copiar datos de pago'}</button>
 <h4 className="font-bold">Adjunta el comprobante de pago</h4><CaptureEditor key={methodId} onChange={f=>{setFile(f);uploaded.current=null}} disabled={busy||Boolean(uploaded.current)}/><p className="text-xs text-zinc-400">Verificaremos tu pago antes de entregar la cuenta. No repitas un depósito.</p></div>}</>}
 <button type="button" disabled={busy||(!existing&&!inStock)||(offer.price>0&&(!method||amount===null||!file))} onClick={()=>void submit()} className="w-full min-h-12 rounded-xl bg-[#D4AF37] px-4 font-bold text-black disabled:opacity-40">{busy?'Enviando…':offer.price===0?'Solicitar mi beneficio':'Enviar solicitud y comprobante'}</button>{error&&<p role="alert" className="text-sm text-red-300">{error}</p>}</section>}</div>
}
