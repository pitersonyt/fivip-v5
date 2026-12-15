'use client'
import {useState,useEffect,useRef} from 'react'
import {createClient} from '@/lib/supabase/client'
export default function PaymentProof({path}:{path:string|null}){
 const [url,setUrl]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 const ref=useRef(''),alive=useRef(true)
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;if(ref.current)URL.revokeObjectURL(ref.current)}},[])
 async function open(){if(!path||busy)return;setBusy(true);setError('');try{const {data,error}=await createClient().storage.from('fivip-customer-payments').download(path);if(error||!data||!['image/jpeg','image/png','image/webp'].includes(data.type))throw Error('No se pudo abrir el capture.');if(!alive.current)return;if(ref.current)URL.revokeObjectURL(ref.current);ref.current=URL.createObjectURL(data);setUrl(ref.current)}catch(e){if(alive.current)setError(e instanceof Error?e.message:'No disponible')}finally{if(alive.current)setBusy(false)}}
 if(!path)return <p className="text-xs text-amber-300">Solicitud anterior sin capture adjunto.</p>
 return <div className="space-y-2 rounded-xl border border-[#D4AF37]/40 p-3"><p className="font-bold text-[#D4AF37]">Capture de pago del cliente</p>{url?<><img src={url} alt="Comprobante de depósito adjuntado por el cliente" className="max-h-[70vh] w-full rounded-lg object-contain"/><button type="button" onClick={()=>{URL.revokeObjectURL(ref.current);ref.current='';setUrl('')}} className="text-sm text-zinc-300 underline">Cerrar imagen</button></>:<button type="button" onClick={()=>void open()} disabled={busy} className="w-full rounded-lg border border-[#D4AF37]/60 p-3 text-[#D4AF37]">{busy?'Cargando…':'Ver capture del cliente'}</button>}{error&&<p role="alert" className="text-sm text-red-300">{error}</p>}<p className="text-xs text-zinc-400">Comprueba el abono real en el banco; una captura no acredita el pago.</p></div>
}
