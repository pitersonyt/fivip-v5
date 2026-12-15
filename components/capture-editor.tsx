'use client'
import {useState,useRef,useEffect} from 'react'
import type {PointerEvent,ClipboardEvent,ChangeEvent} from 'react'

const LIMIT=5*1024*1024
const types=['image/jpeg','image/png','image/webp']
type Rect={x:number;y:number;w:number;h:number}
type Point={x:number;y:number}
const full:Rect={x:0,y:0,w:1,h:1}
const clamp=(n:number)=>Math.max(0,Math.min(1,n))
const button='rounded-lg border border-[#D4AF37]/50 px-3 py-2 text-sm font-semibold text-[#D4AF37] disabled:opacity-40'
const primary='w-full rounded-lg bg-[#D4AF37] px-3 py-3 font-bold text-black disabled:opacity-40'
function blob(canvas:HTMLCanvasElement,type:string,quality?:number){return new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('No se pudo preparar la imagen.')),type,quality))}
function decode(file:File){return new Promise<HTMLImageElement>((resolve,reject)=>{const url=URL.createObjectURL(file),img=new Image();img.onload=()=>{URL.revokeObjectURL(url);resolve(img)};img.onerror=()=>{URL.revokeObjectURL(url);reject(Error('No se pudo abrir esta imagen.'))};img.src=url})}
export default function CaptureEditor({onChange,disabled=false}:{onChange:(file:File|null)=>void;disabled?:boolean}){
 const original=useRef<{file:File;img:HTMLImageElement}|null>(null),canvasRef=useRef<HTMLCanvasElement>(null),region=useRef<HTMLDivElement>(null),input=useRef<HTMLInputElement>(null)
 const drag=useRef<{pointer:number;start:Point}|null>(null),version=useRef(0),alive=useRef(true)
 const [size,setSize]=useState({w:0,h:0}),[turn,setTurn]=useState(0),[rect,setRect]=useState<Rect>(full),[editing,setEditing]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[info,setInfo]=useState(''),[final,setFinal]=useState<File|null>(null),[url,setUrl]=useState('')
 const locked=disabled||busy
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;version.current++}},[])
 useEffect(()=>{if(!final){setUrl('');return}const u=URL.createObjectURL(final);setUrl(u);return()=>URL.revokeObjectURL(u)},[final])
 const w=turn%2?size.h:size.w,h=turn%2?size.w:size.h
 useEffect(()=>{if(!editing||!w||!h)return;const c=canvasRef.current,src=original.current;if(!c||!src)return;const ctx=c.getContext('2d');if(!ctx)return;c.width=w;c.height=h;ctx.translate(w/2,h/2);ctx.rotate(turn*Math.PI/2);ctx.drawImage(src.img,-size.w/2,-size.h/2,size.w,size.h)},[editing,w,h,turn,size.w,size.h])
 function publish(file:File|null){setFinal(file);onChange(file)}
 async function load(file:File){
  if(locked)return
  if(!types.includes(file.type)||file.size<1||file.size>20*1024*1024){setError('Selecciona una imagen JPG, PNG o WEBP de hasta 20 MB.');return}
  const seq=++version.current;setBusy(true);setError('');setInfo('');publish(null);setEditing(false);original.current=null;setSize({w:0,h:0})
  try{const img=await decode(file);if(!alive.current||seq!==version.current)return
   if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>32000000)throw Error('Imagen demasiado grande. Usa una captura de pantalla más pequeña.')
   original.current={file,img};setSize({w:img.naturalWidth,h:img.naturalHeight});setTurn(0);setRect(full)
   if(file.size<=LIMIT){publish(file);setInfo('Imagen lista. Puedes recortarla antes de enviar.')}else{setEditing(true);setInfo('La imagen supera 5 MB. Recórtala o aplica el ajuste para prepararla.')}
  }catch(e){if(alive.current&&seq===version.current)setError(e instanceof Error?e.message:'Imagen no válida.')}finally{if(alive.current&&seq===version.current)setBusy(false)}
 }
 function paste(e:ClipboardEvent<HTMLDivElement>){if(locked)return;const item=Array.from(e.clipboardData.items).find(i=>i.kind==='file'&&types.includes(i.type));const file=item?.getAsFile();if(file){e.preventDefault();void load(file)}}
 async function readClipboard(){if(locked)return;region.current?.focus();setError('');try{if(!navigator.clipboard?.read)throw Error();const items=await navigator.clipboard.read();for(const item of items){const type=types.find(t=>item.types.includes(t));if(type){const b=await item.getType(type);await load(new File([b],'capture.'+(type==='image/jpeg'?'jpg':type.split('/')[1]),{type}));return}}setError('No hay una imagen compatible en el portapapeles.')}catch{setInfo('Haz clic en esta zona y pulsa Ctrl + V para pegar la captura.')}}
 function choose(e:ChangeEvent<HTMLInputElement>){const f=e.target.files?.[0];e.target.value='';if(f)void load(f)}
 function edit(){if(!original.current||locked)return;publish(null);setEditing(true);setInfo('Arrastra sobre la imagen para seleccionar la parte que deseas conservar.');setError('')}
 function rotate(by:number){setTurn(t=>(t+by+4)%4);setRect(full)}
 function point(e:PointerEvent<HTMLDivElement>):Point{const b=e.currentTarget.getBoundingClientRect();return{x:clamp((e.clientX-b.left)/b.width),y:clamp((e.clientY-b.top)/b.height)}}
 function begin(e:PointerEvent<HTMLDivElement>){if(locked||e.button!==0)return;e.preventDefault();const start=point(e);drag.current={pointer:e.pointerId,start};e.currentTarget.setPointerCapture(e.pointerId)}
 function move(e:PointerEvent<HTMLDivElement>){const a=drag.current;if(!a||a.pointer!==e.pointerId||locked)return;const p=point(e);const next={x:Math.min(a.start.x,p.x),y:Math.min(a.start.y,p.y),w:Math.abs(p.x-a.start.x),h:Math.abs(p.y-a.start.y)};if(next.w>=.015&&next.h>=.015)setRect(next)}
 function end(e:PointerEvent<HTMLDivElement>){move(e);if(drag.current?.pointer===e.pointerId){drag.current=null;if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId)}}
 async function apply(){
  const src=original.current,c=canvasRef.current;if(!src||!c||locked)return
  setBusy(true);setError('');const seq=++version.current
  try{
   let result:File
   if(turn===0&&rect.x===0&&rect.y===0&&rect.w===1&&rect.h===1&&src.file.size<=LIMIT){result=src.file}
   else{
    const x=Math.min(w-1,Math.floor(rect.x*w)),y=Math.min(h-1,Math.floor(rect.y*h)),cw=Math.max(1,Math.min(w-x,Math.ceil(rect.w*w))),ch=Math.max(1,Math.min(h-y,Math.ceil(rect.h*h)))
    if(cw<32||ch<32)throw Error('Selecciona un área más grande para que los datos sean legibles.')
    const out=document.createElement('canvas');out.width=cw;out.height=ch;const ctx=out.getContext('2d');if(!ctx)throw Error('El editor no está disponible.')
    ctx.fillStyle='#ffffff';ctx.fillRect(0,0,cw,ch);ctx.drawImage(c,x,y,cw,ch,0,0,cw,ch)
    let b=await blob(out,'image/png')
    if(b.size>LIMIT){for(const q of [.96,.92,.87]){b=await blob(out,'image/jpeg',q);if(b.size<=LIMIT)break}}
    if(b.size>LIMIT)throw Error('La imagen todavía supera 5 MB. Selecciona un área más pequeña.')
    result=new File([b],'capture.'+(b.type==='image/png'?'png':'jpg'),{type:b.type})
   }
   if(!alive.current||seq!==version.current)return;publish(result);setEditing(false);setInfo('Revisa la imagen final: conserva el monto, la fecha, la referencia y los datos de la transferencia.')
  }catch(e){if(alive.current&&seq===version.current)setError(e instanceof Error?e.message:'No se pudo aplicar el recorte.')}finally{if(alive.current&&seq===version.current)setBusy(false)}
 }
 function clear(){if(locked)return;version.current++;original.current=null;setSize({w:0,h:0});setEditing(false);setRect(full);setTurn(0);setError('');setInfo('');publish(null)}
 return <div ref={region} tabIndex={0} onPaste={paste} aria-label="Editor de comprobante" className="space-y-3 rounded-xl border border-zinc-700 bg-[#101010] p-3 focus-visible:outline-2 focus-visible:outline-[#D4AF37]">
  <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" onChange={choose} disabled={locked} className="sr-only" aria-label="Seleccionar captura"/>
  <div className="flex flex-wrap gap-2"><button type="button" className={button} disabled={locked} onClick={()=>input.current?.click()}>{original.current?'Cambiar imagen':'Seleccionar imagen'}</button><button type="button" className={button} disabled={locked} onClick={()=>void readClipboard()}>Pegar captura (Ctrl + V)</button>{original.current&&<button type="button" className="rounded-lg px-3 py-2 text-sm text-zinc-300 underline disabled:opacity-40" disabled={locked} onClick={clear}>Quitar</button>}</div>
  {!original.current&&!busy&&<p className="text-xs text-zinc-400">JPG, PNG o WEBP. Haz clic aquí y pega una captura, o selecciona un archivo.</p>}
  {editing&&w>0&&h>0&&<>
   <div className="flex flex-wrap gap-2"><button type="button" className={button} disabled={locked} onClick={()=>rotate(-1)}>↶ Girar izquierda</button><button type="button" className={button} disabled={locked} onClick={()=>rotate(1)}>↻ Girar derecha</button><button type="button" className={button} disabled={locked} onClick={()=>{setRect(full);setTurn(0)}}>Restablecer</button></div>
   <p className="text-xs text-zinc-300">Arrastra con el ratón o con el dedo para marcar lo que quieres conservar.</p>
   <div className="mx-auto overflow-hidden rounded-md border border-zinc-600"><div style={{width:'100%',maxWidth:Math.max(1,Math.min(720,Math.round(w*560/h)))}} className="relative mx-auto cursor-crosshair touch-none select-none" onPointerDown={begin} onPointerMove={move} onPointerUp={end} onPointerCancel={()=>{drag.current=null}}>
    <canvas ref={canvasRef} className="block h-auto w-full" aria-label="Imagen a recortar"/>
    <div aria-hidden="true" className="pointer-events-none absolute border-2 border-[#D4AF37]" style={{left:(rect.x*100)+'%',top:(rect.y*100)+'%',width:(rect.w*100)+'%',height:(rect.h*100)+'%',boxShadow:'0 0 0 200vmax rgba(0,0,0,.58)'}}/>
   </div></div>
   <details><summary className="cursor-pointer text-xs text-zinc-400">Ajustar bordes con controles</summary><div className="grid grid-cols-2 gap-2 pt-2">{(['Izquierda','Derecha','Arriba','Abajo'] as const).map((label,i)=>{const values=[rect.x,1-rect.x-rect.w,rect.y,1-rect.y-rect.h];return <label key={label} className="text-xs text-zinc-300">{label}<input type="range" min={0} max={95} step={1} disabled={locked} value={Math.round(values[i]*100)} className="block w-full accent-[#D4AF37]" onChange={e=>{const a=Number(e.target.value)/100;setRect(r=>{if(i===0){const edge=r.x+r.w,x=Math.min(a,edge-.05);return {...r,x,w:edge-x}}if(i===1)return {...r,w:Math.max(.05,1-a-r.x)};if(i===2){const edge=r.y+r.h,y=Math.min(a,edge-.05);return {...r,y,h:edge-y}}return {...r,h:Math.max(.05,1-a-r.y)}})}}/></label>})}</div></details>
   <button type="button" className={primary} disabled={locked} onClick={()=>void apply()}>{busy?'Preparando…':'Aplicar recorte y usar imagen'}</button>
  </>}
  {!editing&&final&&url&&<div className="space-y-2"><p className="text-sm font-semibold text-green-300">Vista previa del comprobante</p><img src={url} alt="Vista previa de la imagen que se enviará" className="mx-auto max-h-[58vh] max-w-full rounded-md object-contain"/><p className="text-xs text-zinc-400">{(final.size/1024/1024).toFixed(2)} MB · lista para enviar</p><button type="button" disabled={locked} className={button} onClick={edit}>Recortar / girar imagen</button></div>}
  {info&&<p role="status" className="text-xs text-zinc-300">{info}</p>}{error&&<p role="alert" className="text-sm text-red-300">{error}</p>}
 </div>
}
