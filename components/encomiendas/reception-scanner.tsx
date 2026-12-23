'use client'
import {useEffect,useRef,useState} from 'react'
import jsQR from 'jsqr'
import {lookupReception} from '@/app/empresa/encomiendas/almacen/reception'

type Result=Awaited<ReturnType<typeof lookupReception>>
export function ReceptionScanner({mode='admin'}:{mode?:'admin'|'agent'}) {
  const video=useRef<HTMLVideoElement>(null)
  const stream=useRef<MediaStream|null>(null)
  const timer=useRef<ReturnType<typeof setTimeout>|null>(null)
  const busy=useRef(false)
  const generation=useRef(0)
  const [camera,setCamera]=useState(false)
  const [value,setValue]=useState('')
  const [status,setStatus]=useState('')
  const [result,setResult]=useState<Result|null>(null)
  const [pending,setPending]=useState(false)
  function stop(){
    generation.current++
    if(timer.current!==null)clearTimeout(timer.current)
    timer.current=null
    stream.current?.getTracks().forEach(t=>t.stop())
    stream.current=null
    if(video.current)video.current.srcObject=null
    setCamera(false)
  }
  useEffect(()=>()=>{generation.current++;if(timer.current!==null)clearTimeout(timer.current);stream.current?.getTracks().forEach(t=>t.stop())},[])
  async function check(code:string,accept=false) {
    if(busy.current)return
    stop()
    busy.current=true;setPending(true);setStatus('');setResult(null);setValue(code)
    try{setResult(await lookupReception(code,mode,accept))}
    catch{setStatus('No pudimos consultar el código. Intenta nuevamente.')}
    finally{busy.current=false;setPending(false)}
  }
  async function start(){
    stop()
    setResult(null);setStatus('')
    const session=generation.current
    try{
      if(!navigator.mediaDevices?.getUserMedia)throw Error('No disponible')
      setCamera(true)
      const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false})
      if(generation.current!==session){media.getTracks().forEach(t=>t.stop());return}
      stream.current=media
      if(!video.current)throw Error('No disponible')
      video.current.srcObject=media
      await video.current.play()
      const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true})
      if(!ctx)throw Error('No disponible')
      function frame(){
        if(generation.current!==session)return
        const v=video.current
        if(v&&v.readyState>=2&&v.videoWidth&&ctx){
          const scale=Math.min(1,640/v.videoWidth)
          canvas.width=Math.round(v.videoWidth*scale);canvas.height=Math.round(v.videoHeight*scale)
          ctx.drawImage(v,0,0,canvas.width,canvas.height)
          const pixels=ctx.getImageData(0,0,canvas.width,canvas.height)
          const decoded=jsQR(pixels.data,pixels.width,pixels.height,{inversionAttempts:'attemptBoth'})
          if(decoded){void check(decoded.data);return}
        }
        timer.current=setTimeout(frame,180)
      }
      frame()
    }catch{
      if(generation.current===session){stop();setStatus('No se pudo abrir la cámara. Revisa el permiso o ingresa el código manualmente.')}
    }
  }
  return <section className="grid gap-3 rounded-2xl border border-[#D4AF37]/40 bg-[#181818] p-4 text-white">
    <h2 className="font-bold text-lg">Recepción y control por QR</h2>
    <p className="text-xs text-zinc-300">Escaneo interno FIVIP. La cámara se procesa en tu dispositivo; no se envían imágenes a ningún servicio.</p>
    <video ref={video} muted playsInline autoPlay className={camera?'w-full max-h-80 rounded-xl bg-black':'hidden'}/>
    <button type="button" onClick={camera?stop:start} disabled={pending} className="rounded-xl bg-[#D4AF37] p-3 font-bold text-black disabled:opacity-50">{camera?'Cerrar cámara':'Escanear QR'}</button>
    <form onSubmit={e=>{e.preventDefault();void check(value)}} className="grid gap-2">
      <label className="grid gap-1 text-sm">Código o referencia manual<input value={value} onChange={e=>setValue(e.target.value)} maxLength={120} required autoComplete="off" className="min-w-0 rounded-xl border border-zinc-700 bg-[#111] p-3" placeholder="Código de recepción, control o referencia"/></label>
      <button disabled={pending||!value.trim()} className="rounded-xl border border-zinc-600 p-3 font-semibold text-[#D4AF37] disabled:opacity-50">{pending?'Consultando…':'Consultar pre-registro o paquete'}</button>
    </form>
    {status&&<p role="alert" className="text-sm text-amber-300">{status}</p>}
    {result&&<div role="status" className="grid gap-2 rounded-xl border border-zinc-700 p-3">
      {result.title&&<strong>{result.title}</strong>}
      <p className={'text-sm '+(result.ok?'text-zinc-200':'text-amber-300')}>{result.message}</p>
      {result.href&&<a className="rounded-xl bg-[#D4AF37] p-3 text-center font-bold text-black" href={result.href}>Abrir registro</a>}
      {result.documentHref&&<a className="rounded-xl border border-zinc-600 p-3 text-center text-[#D4AF37]" href={result.documentHref}>Ver declaración y contenido</a>}
      {result.senderDocHref&&<a className="rounded-xl border border-zinc-600 p-3 text-center text-[#D4AF37]" href={result.senderDocHref}>Documento del remitente · A4</a>}
      {result.acceptGuest&&<button type="button" disabled={pending} className="rounded-xl bg-[#D4AF37] p-3 font-bold text-black" onClick={()=>void check(value,true)}>Aceptar y revisar pre-registro</button>}
    </div>}
  </section>
}
