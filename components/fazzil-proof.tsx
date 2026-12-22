'use client'
import {useState,useEffect,useRef} from 'react'
import {createClient} from '@/lib/supabase/client'
export default function FazzilProof({path}:{path:string}){
 const [url,setUrl]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 const object=useRef('')
 useEffect(()=>()=>{if(object.current)URL.revokeObjectURL(object.current)},[])
 async function open(){setBusy(true);setError('');try{const db=createClient();const {data,error}=await db.storage.from('fivip-fazzil-payments').download(path);if(error||!data)throw Error('No se pudo cargar el comprobante.');if(!['image/jpeg','image/png','image/webp'].includes(data.type))throw Error('Formato no permitido.');if(object.current)URL.revokeObjectURL(object.current);object.current=URL.createObjectURL(data);setUrl(object.current)}catch(e){setError(e instanceof Error?e.message:'Error al abrir comprobante')}finally{setBusy(false)}}
 return <div className="space-y-2">{url?<><img src={url} alt="Comprobante de pago FAZZIL TV" className="max-h-[70vh] rounded-lg object-contain"/><button type="button" className="text-sm underline" onClick={()=>{URL.revokeObjectURL(object.current);object.current='';setUrl('')}}>Cerrar comprobante</button></>:<button type="button" onClick={()=>void open()} disabled={busy} className="rounded-lg border px-4 py-2 text-sm text-[#D4AF37]">{busy?'Cargando…':'Ver comprobante de pago'}</button>}{error&&<p role="alert" className="text-sm text-red-400">{error}</p>}</div>
}
