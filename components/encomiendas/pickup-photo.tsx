'use client'
import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'

const bucket='fivip-zoom-retiro'
const types=['image/jpeg','image/png','image/webp']
export function PickupPhoto({guideId,admin=false,disabled=false}:{guideId:string;admin?:boolean;disabled?:boolean}){
 const [url,setUrl]=useState(''),[busy,setBusy]=useState(false),[msg,setMsg]=useState('')
 const path=guideId+'/retiro'
 async function view(){
  setBusy(true);setMsg('')
  try{
   const {data,error}=await createClient().storage.from(bucket).createSignedUrl(path,120)
   if(error||!data?.signedUrl) throw Error('Foto aún no disponible.')
   setUrl(data.signedUrl)
  }catch{setMsg('Foto aún no disponible.')}finally{setBusy(false)}
 }
 async function upload(file:File){
  if(!types.includes(file.type)||file.size>5*1024*1024){setMsg('Usa JPG, PNG o WebP de hasta 5 MB.');return}
  setBusy(true);setMsg('')
  try{
   const {error}=await createClient().storage.from(bucket).upload(path,file,{upsert:true,contentType:file.type,cacheControl:'60'})
   if(error)throw error
   setUrl('');setMsg('Foto guardada. El cliente podrá verla al confirmar Entregada.')
  }catch{setMsg('No se pudo guardar la foto. Verifica tus permisos e inténtalo nuevamente.')}finally{setBusy(false)}
 }
 return <div className="grid gap-2">
  {admin&&<label className="grid gap-1 text-xs font-medium">Foto de retiro
    <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy||disabled} onChange={e=>{const f=e.currentTarget.files?.[0];if(f)void upload(f);e.currentTarget.value=''}} className="max-w-48 text-xs"/>
  </label>}
  <button type="button" onClick={()=>void view()} disabled={busy||disabled} className="min-h-9 rounded-lg border px-3 text-sm">{busy?'Cargando…':'Ver foto de retiro'}</button>
  {msg&&<p role="status" className="text-xs">{msg}</p>}
  {url&&<div className="grid gap-2"><img src={url} alt="Evidencia de retiro de la encomienda" className="max-h-72 max-w-full rounded-lg object-contain"/><button type="button" onClick={()=>setUrl('')} className="text-xs underline">Cerrar foto</button></div>}
 </div>
}
