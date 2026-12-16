'use client'
import {useEffect,useRef,useState} from 'react'
import {useRouter} from 'next/navigation'
import {Download,Share2} from 'lucide-react'
import {createClient} from '@/lib/supabase/client'
const extensions:Record<string,string>={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}
export default function CustomerReceipt({id,path,seen}:{id:string;path:string;seen:boolean}){
 const [url,setUrl]=useState(''),[busy,setBusy]=useState(false),[sharing,setSharing]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('')
 const active=useRef(true),ref=useRef(''),file=useRef<File|null>(null),router=useRouter()
 useEffect(()=>{active.current=true;return()=>{active.current=false;file.current=null;if(ref.current)URL.revokeObjectURL(ref.current);ref.current=''}},[])
 function close(){if(ref.current)URL.revokeObjectURL(ref.current);ref.current='';file.current=null;setUrl('');setMessage('');setError('')}
 async function view(){
  if(busy)return;setBusy(true);setError('');setMessage('')
  try{const db=createClient();const {data,error}=await db.storage.from('fivip-customer-receipts').download(path);if(error||!data||!extensions[data.type]){if(active.current)setError('El comprobante no está disponible. Consulta con FIVIP.');return}
  if(!active.current)return
  if(ref.current)URL.revokeObjectURL(ref.current)
  file.current=new File([data],'FIVIP-'+id.slice(0,8)+'.'+extensions[data.type],{type:data.type})
  ref.current=URL.createObjectURL(file.current);setUrl(ref.current)
  await db.rpc('fivip_mark_customer_receipt_seen',{p_id:id});if(active.current)router.refresh()
  }catch{if(active.current)setError('No se pudo cargar el comprobante. Intenta nuevamente.')}finally{if(active.current)setBusy(false)}
 }
 async function share(){
  const image=file.current;if(!image||sharing)return
  setMessage('');setError('')
  try{
   const data={files:[image]}
   if(typeof navigator.share!=='function'||typeof navigator.canShare!=='function'||!navigator.canShare(data)){
    setMessage('Este dispositivo no permite compartir imágenes directamente. Descarga el comprobante y adjúntalo en WhatsApp.');return
   }
   setSharing(true)
   await navigator.share(data)
  }catch(e){
   if(!(e instanceof DOMException&&e.name==='AbortError')&&active.current)setMessage('No se pudo compartir directamente. Descarga el comprobante y adjúntalo en WhatsApp.')
  }finally{if(active.current)setSharing(false)}
 }
 return <div className="space-y-3 rounded-xl border border-green-700 bg-[#17231b] p-3"><p className="font-bold text-green-300">{seen?'Comprobante de tu remesa':'Nuevo comprobante de envío'}</p>{url?<><img src={url} alt="Captura del comprobante de la transferencia" className="max-h-[70vh] w-full rounded-lg object-contain"/><div className="grid gap-2 sm:grid-cols-2"><button type="button" disabled={sharing} onClick={()=>void share()} className="flex min-h-12 items-center justify-center gap-2 rounded-lg bg-[#25D366] p-3 text-center text-sm font-bold text-[#102218] disabled:opacity-50"><Share2 className="h-5 w-5 shrink-0"/>{sharing?'Compartiendo…':'Compartir por WhatsApp u otra app'}</button><a href={url} download={file.current?.name??'FIVIP-'+id.slice(0,8)+'.'+path.split('.').pop()} className="flex min-h-12 items-center justify-center gap-2 rounded-lg bg-[#D4AF37] p-3 text-center text-sm font-bold text-black"><Download className="h-5 w-5 shrink-0"/>Descargar captura</a></div><p className="text-xs text-zinc-300">Para enviar por WhatsApp, selecciona WhatsApp y el contacto en el menú de compartir. Comparte solo con personas de confianza.</p>{message&&<p role="status" className="rounded-lg border border-amber-700 p-2 text-sm text-amber-200">{message}</p>}<button type="button" disabled={sharing} onClick={close} className="text-sm text-zinc-300 underline">Cerrar imagen</button></>:<button type="button" disabled={busy} onClick={()=>void view()} className="w-full rounded-lg bg-[#D4AF37] p-3 font-bold text-black disabled:opacity-50">{busy?'Cargando…':'Ver comprobante'}</button>}{error&&<p role="alert" className="text-sm text-red-300">{error}</p>}</div>
}
