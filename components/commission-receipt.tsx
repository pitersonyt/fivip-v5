'use client'
import {useRef,useState} from 'react'
import {useRouter} from 'next/navigation'
import {FileCheck,Upload,Download} from 'lucide-react'
import {createClient} from '@/lib/supabase/client'
const bucket='fivip-commission-receipts'
const extensions:Record<string,string>={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','application/pdf':'pdf'}
const field='mt-1 w-full rounded-lg border border-zinc-700 bg-[#101010] p-3 text-white'
export function CommissionPaymentForm({id,expected}:{id:string;expected:string}){
 const router=useRouter(),lock=useRef(false),uploaded=useRef<string|null>(null)
 const [file,setFile]=useState<File|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[done,setDone]=useState(false)
 async function submit(e:React.FormEvent<HTMLFormElement>){
 e.preventDefault();if(lock.current||done)return
 const f=new FormData(e.currentTarget),reference=String(f.get('reference')??'').trim(),amount=String(f.get('amount')??'')
 if(f.get('paid_confirm')!=='yes'||!file||!extensions[file.type]||file.size<1||file.size>5242880){setMessage('Adjunta un comprobante JPG, PNG, WEBP o PDF de hasta 5 MB y confirma el pago real.');return}
 if(!/^\d+(\.\d{1,8})?$/.test(amount)||Number(amount)!==Number(expected)||reference.length<4||reference.length>120){setMessage('El importe debe coincidir con la totalidad solicitada y la referencia debe ser válida.');return}
 lock.current=true;setBusy(true);setMessage('')
 try{
 const db=createClient()
 if(!uploaded.current){const path=id+'/'+crypto.randomUUID()+'.'+extensions[file.type];const {error}=await db.storage.from(bucket).upload(path,file,{upsert:false,contentType:file.type,cacheControl:'0'});if(error)throw Error('No se pudo subir el comprobante: '+error.message);uploaded.current=path}
 const {error}=await db.rpc('fivip_confirm_monthly_commission_payment',{p_id:id,p_reference:reference,p_paid_amount:amount,p_receipt_path:uploaded.current})
 if(error)throw Error(error.message)
 setDone(true);setMessage('Pago registrado. El agente ya puede consultar su comprobante.');router.refresh()
 }catch(e){setMessage(e instanceof Error?e.message:'No se pudo confirmar. Revisa la solicitud antes de reintentar.')}finally{setBusy(false);lock.current=false}
 }
 return <form onSubmit={submit} className="space-y-3"><p className="rounded-lg border border-amber-700/50 bg-amber-950/20 p-3 text-xs text-amber-300">Realiza primero el pago real en Binance Pay. Aquí solo registras y adjuntas la evidencia de ese pago.</p><fieldset disabled={busy||done} className="space-y-3">
 <label className="block text-sm">Monto efectivamente enviado (USDT)<input name="amount" type="number" step="0.00000001" min="0.00000001" required className={field} placeholder={expected}/></label>
 <label className="block text-sm">Referencia de Binance Pay<input name="reference" required minLength={4} maxLength={120} className={field}/></label>
 <label className="block rounded-xl border border-dashed border-[#D4AF37]/50 p-4 text-sm"><span className="flex items-center gap-2 font-semibold text-[#D4AF37]"><Upload size={18}/> Adjuntar comprobante real</span><input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" required className="mt-3 block w-full text-xs" onChange={e=>{setFile(e.target.files?.[0]??null);uploaded.current=null;setMessage('')}}/><span className="mt-2 block text-xs text-zinc-400">Captura o PDF de Binance Pay · máximo 5 MB</span></label>
 <label className="flex items-start gap-2 text-sm"><input name="paid_confirm" type="checkbox" value="yes" required className="mt-1"/>Confirmo que ya efectué el pago al titular indicado.</label><button disabled={busy||done} className="w-full rounded-xl bg-[#D4AF37] p-3 font-bold text-black disabled:opacity-50">{done?'Pago registrado':busy?'Registrando…':'Confirmar pago y enviar comprobante'}</button></fieldset>{message&&<p role="status" className={'text-sm '+(done?'text-green-400':'text-amber-300')}>{message}</p>}</form>
}
export function CommissionReceipt({path}:{path:string}){
 const [url,setUrl]=useState(''),[download,setDownload]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('')
 async function open(){if(busy)return;setBusy(true);setError('');setUrl('');setDownload('');try{const db=createClient();const [view,dl]=await Promise.all([db.storage.from(bucket).createSignedUrl(path,120),db.storage.from(bucket).createSignedUrl(path,120,{download:'FIVIP-comprobante-Binance-Pay.'+path.split('.').pop()})]);if(view.error||dl.error||!view.data?.signedUrl||!dl.data?.signedUrl)throw Error('No se pudo abrir el comprobante');setUrl(view.data.signedUrl);setDownload(dl.data.signedUrl)}catch(e){setError(e instanceof Error?e.message:'Comprobante no disponible')}finally{setBusy(false)}}
 return <div className="mt-3 space-y-2 rounded-xl border border-green-800/60 bg-green-950/20 p-3"><button type="button" disabled={busy} onClick={()=>void open()} className="flex items-center gap-2 font-semibold text-green-300"><FileCheck size={19}/>{busy?'Cargando…':url?'Actualizar enlace privado':'Ver comprobante Binance Pay'}</button>{url&&<div className="flex flex-wrap gap-3 text-sm"><a href={url} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-[#D4AF37] px-3 py-2 font-bold text-black">Abrir comprobante</a><a href={download} className="flex items-center gap-1 rounded-lg border border-zinc-700 px-3 py-2"><Download size={16}/>Descargar</a><p className="w-full text-xs text-zinc-400">Enlaces privados válidos durante 2 minutos.</p></div>}{error&&<p role="alert" className="text-sm text-amber-300">{error}</p>}</div>
}
