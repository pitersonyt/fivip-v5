'use client'
import {useState} from 'react'
import {useRouter} from 'next/navigation'
import {saveMhPhoto} from '@/app/actions/store-mh'
import {mhCategories,mhCodeFromFilename,mhPhotoBytes,type MhCategory} from '@/lib/store-mh'
const field='mt-1 block w-full min-w-0 rounded-lg border border-zinc-600 bg-[#101010] p-2 text-white'
type Entry={file:File;code:string|null}
async function squarePhoto(file:File){
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>20*1024*1024)throw Error('Usa JPG, PNG o WEBP de hasta 20 MB.')
 const image=await createImageBitmap(file)
 try{
  if(!image.width||!image.height)throw Error('No se pudo leer la imagen.')
  const canvas=document.createElement('canvas');canvas.width=1000;canvas.height=1000
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('No se pudo preparar la imagen.')
  ctx.fillStyle='#ffffff';ctx.fillRect(0,0,1000,1000)
  const scale=Math.min(1000/image.width,1000/image.height)
  const width=Math.round(image.width*scale),height=Math.round(image.height*scale)
  ctx.drawImage(image,(1000-width)/2,(1000-height)/2,width,height)
  for(const quality of [.9,.8,.7,.6,.5,.4,.3]){
   const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/jpeg',quality))
   if(blob&&blob.size<=mhPhotoBytes)return new File([blob],'foto.jpg',{type:'image/jpeg'})
  }
  throw Error('No se pudo reducir a 450 KB.')
 }finally{image.close()}
}
export function MhPhotoUpload({category:initial='regular',sourceCode,existing=false}:{category?:MhCategory;sourceCode?:string;existing?:boolean}){
 const router=useRouter()
 const [category,setCategory]=useState(initial),[entries,setEntries]=useState<Entry[]>([]),[authorized,setAuthorized]=useState(false),[replace,setReplace]=useState(false),[busy,setBusy]=useState(false),[progress,setProgress]=useState(0),[messages,setMessages]=useState<{code:string;message:string;ok:boolean;skipped?:boolean}[]>([]),[error,setError]=useState('')
 const single=!!sourceCode
 const valid=entries.length>0&&entries.every(x=>x.code)&&new Set(entries.map(x=>x.code)).size===entries.length
 async function upload(){
  if(!valid||!authorized||busy||(single&&existing&&!replace))return
  setBusy(true);setMessages([]);setProgress(0);setError('')
  try{for(let i=0;i<entries.length;i++){
   const e=entries[i];let result
   try{const photo=await squarePhoto(e.file),f=new FormData();f.set('category',category);f.set('source_code',e.code!);f.set('photo',photo);f.set('authorized','yes');f.set('replace',replace?'yes':'no');result=await saveMhPhoto(f)}catch(err){result={ok:false,message:err instanceof Error?err.message:'No se pudo preparar la foto.'}}
   setMessages(old=>[...old,{code:e.code!,...result}]);setProgress(i+1)
  }}finally{setBusy(false);router.refresh()}
 }
 return <div className="space-y-3">
 {!single&&<><label className="block text-sm">Corte<select className={field} value={category} disabled={busy} onChange={e=>setCategory(e.target.value as MhCategory)}>{Object.entries(mhCategories).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><p className="text-sm text-zinc-300">Nombra cada archivo con su código original, por ejemplo <span className="font-mono">1#ML0000.jpg</span>. Selecciona hasta 100 fotos del mismo corte por lote.</p></>}
 <label className="block text-sm">{single?'Foto de '+sourceCode:'Imágenes autorizadas (JPG, PNG, WEBP)'}<input type="file" className={field} accept="image/jpeg,image/png,image/webp" multiple={!single} disabled={busy} onChange={e=>{const files=Array.from(e.target.files??[]);setMessages([]);setProgress(0);setError('');if(files.length>100){setEntries([]);setError('Selecciona hasta 100 fotos por lote.');return}setEntries(files.map(file=>({file,code:sourceCode??mhCodeFromFilename(file.name)})))}}/></label>
 {!single&&entries.length>0&&<p className="text-xs text-zinc-300">{entries.length} seleccionadas · {entries.filter(x=>!x.code).length} nombres inválidos.{!valid&&' Revisa nombres y duplicados.'}</p>}
 <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={authorized} disabled={busy} onChange={e=>setAuthorized(e.target.checked)}/> Confirmo que estas fotos corresponden a las prendas y que tengo autorización para usarlas.</label>
 <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={replace} disabled={busy} onChange={e=>setReplace(e.target.checked)}/> Reemplazar fotos existentes (opcional)</label>
 <button type="button" disabled={!valid||!authorized||busy||(single&&existing&&!replace)} onClick={upload} className="rounded-xl bg-[#D4AF37] px-4 py-2 font-bold text-black disabled:opacity-40">{busy?'Guardando '+progress+' de '+entries.length:single?'Guardar foto':'Cargar lote de fotos'}</button>
 {error&&<p role="alert" className="text-sm text-red-300">{error}</p>}
 {messages.length>0&&<div className="space-y-1 rounded border border-zinc-700 p-2"><p role="status" className="text-sm">{messages.filter(x=>x.ok&&!x.skipped).length} guardadas · {messages.filter(x=>x.skipped).length} conservadas · {messages.filter(x=>!x.ok).length} con error</p><div className="max-h-44 overflow-y-auto">{messages.map(x=><p key={x.code} className={'text-xs '+(x.ok?'text-zinc-300':'text-red-300')}>{x.code} · {x.message}</p>)}</div></div>}
 </div>
}
