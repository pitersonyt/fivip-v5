'use client'

import {useRef,useState} from 'react'

const maxBytes=280*1024
async function preparePhoto(file:File){
 if(!file.type.startsWith('image/')||file.size>20*1024*1024)throw Error('Selecciona una foto de hasta 20 MB.')
 const url=URL.createObjectURL(file)
 try{
  const image=new Image()
  image.src=url
  await image.decode()
  if(!image.naturalWidth||!image.naturalHeight)throw Error('Foto inválida.')
  const canvas=document.createElement('canvas')
  const ctx=canvas.getContext('2d')
  if(!ctx)throw Error('No se pudo procesar la foto.')
  for(const size of [1800,1500,1200,1000]){
   const scale=Math.min(1,size/Math.max(image.naturalWidth,image.naturalHeight))
   canvas.width=Math.round(image.naturalWidth*scale);canvas.height=Math.round(image.naturalHeight*scale)
   ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height)
   for(const quality of [.88,.78,.68,.58]){
    const result=canvas.toDataURL('image/jpeg',quality)
    if(Math.floor(result.split(',')[1].length*3/4)<=maxBytes)return result
   }
  }
  throw Error('La foto es demasiado grande. Intenta con una foto más cercana al documento.')
 }finally{URL.revokeObjectURL(url)}
}

export function SenderDocumentFields({required=false}:{required?:boolean}){
 const [photos,setPhotos]=useState({front:'',back:''})
 const [errors,setErrors]=useState({front:'',back:''})
 const [busy,setBusy]=useState({front:false,back:false})
 const [consent,setConsent]=useState(false)
 const fields=useRef<{front:HTMLInputElement|null;back:HTMLInputElement|null}>({front:null,back:null})
 const rev=useRef({front:0,back:0})
 async function choose(side:'front'|'back',file?:File){
  const n=++rev.current[side];setPhotos(p=>({...p,[side]:''}));setErrors(p=>({...p,[side]:''}))
  if(!file){setBusy(p=>({...p,[side]:false}));fields.current[side]?.setCustomValidity('');return}
  setBusy(p=>({...p,[side]:true}));fields.current[side]?.setCustomValidity('Espera a que termine de preparar la foto.')
  try{
   const result=await preparePhoto(file)
   if(rev.current[side]!==n)return
   setPhotos(p=>({...p,[side]:result}));fields.current[side]?.setCustomValidity('')
  }catch(e){
   if(rev.current[side]!==n)return
   const msg=e instanceof Error?e.message:'No se pudo abrir esta foto. Usa JPG o PNG.'
   setErrors(p=>({...p,[side]:msg}));fields.current[side]?.setCustomValidity(msg)
  }finally{if(rev.current[side]===n)setBusy(p=>({...p,[side]:false}))}
 }
 function remove(side:'front'|'back'){
  if(fields.current[side])fields.current[side]!.value=''
  void choose(side)
 }
 const hasPhoto=!!(photos.front||photos.back||busy.front||busy.back)
 return <section className="grid gap-3 rounded-xl border border-zinc-700 bg-card p-4">
  <div><h3 className="font-bold">Documento del remitente {required?'':'(opcional)'}</h3><p className="mt-1 text-sm text-muted-foreground">Foto clara del frente y reverso, sin recortes ni reflejos. FIVIP las reunirá en una hoja A4 privada. Si no las tienes, podrás presentarlas en almacén.</p></div>
  <div className="grid gap-3 sm:grid-cols-2">{(['front','back'] as const).map(side=><div key={side} className="grid gap-2 rounded-lg border border-zinc-700 p-3">
   <label className="grid gap-2 text-sm font-medium">{side==='front'?'Parte delantera':'Parte trasera'}<input ref={el=>{fields.current[side]=el}} type="file" accept="image/*" required={required||!!photos[side==='front'?'back':'front']} onChange={e=>void choose(side,e.target.files?.[0])} className="w-full min-w-0 text-xs file:mr-2 file:rounded-md file:border-0 file:bg-[#D4AF37] file:px-2 file:py-2 file:font-semibold file:text-black"/></label>
   <input name={'sender_document_'+side} type="hidden" value={photos[side].split(',')[1]??''}/>
   {busy[side]&&<p role="status" className="text-xs">Preparando foto…</p>}{errors[side]&&<p role="alert" className="text-xs text-red-400">{errors[side]}</p>}
   {photos[side]&&<img className="max-h-44 w-full rounded bg-white object-contain" src={photos[side]} alt={side==='front'?'Vista delantera':'Vista trasera'}/>}
   {(photos[side]||errors[side]||busy[side])&&<button type="button" className="text-left text-xs text-[#D4AF37] underline" onClick={()=>remove(side)}>Quitar foto</button>}
  </div>)}</div>
  {hasPhoto&&<label className="flex gap-2 text-xs"><input name="sender_document_consent" type="checkbox" checked={consent} required onChange={e=>setConsent(e.target.checked)}/> Autorizo el uso de las fotos del documento del remitente exclusivamente para gestionar y verificar esta encomienda.</label>}
 </section>
}
