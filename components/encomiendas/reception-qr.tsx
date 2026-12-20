'use client'
import {useEffect,useState,useRef} from 'react'
import QRCode from 'qrcode'
import type {PreregistroReceipt} from '@/lib/preregistro-pdf'

export function ReceptionQR({token,receipt}:{token:string;receipt?:PreregistroReceipt}) {
  const [open,setOpen]=useState(false)
  const [src,setSrc]=useState('')
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  const [prepared,setPrepared]=useState<{token:string;file:File}|null>(null)
  const shareFile=prepared?.token===token?prepared.file:null
  const cache=useRef<{token:string;url:Promise<File>}|null>(null)
  useEffect(()=>{
    if(!open)return
    let active=true
    QRCode.toDataURL(token,{width:260,margin:4,errorCorrectionLevel:'M'}).then(s=>{if(active)setSrc(s)}).catch(()=>{if(active)setSrc('')})
    return ()=>{active=false}
  },[open,token])
  async function prepare() {
    if(!receipt)throw Error('Comprobante no disponible')
    if(cache.current?.token===token)return cache.current.url
    const promise=(async()=>{
      const {createPreregistroPDF,receiptFilename}=await import('@/lib/preregistro-pdf')
      const logo=await fetch('/fivip-icon-512.png',{cache:'force-cache'}).then(r=>r.ok?r.arrayBuffer():null).catch(()=>null)
      const bytes=await createPreregistroPDF(token,receipt,logo?new Uint8Array(logo):undefined)
      return new File([new Uint8Array(bytes)],receiptFilename(receipt.reference),{type:'application/pdf'})
    })()
    cache.current={token,url:promise}
    try{return await promise}catch(e){cache.current=null;throw e}
  }
  function downloadFile(file:File){
    const url=URL.createObjectURL(file)
    const a=document.createElement('a');a.href=url;a.download=file.name;document.body.appendChild(a);a.click();a.remove()
    setTimeout(()=>URL.revokeObjectURL(url),60000)
  }
  async function download(){
    setBusy(true);setMessage('')
    try{const file=await prepare();downloadFile(file);setPrepared({token,file});setMessage('PDF preparado. Puedes guardarlo o imprimirlo.')}
    catch{setMessage('No pudimos preparar el PDF. Intenta nuevamente.')}
    finally{setBusy(false)}
  }
  async function share(){
    try{
      if(shareFile&&typeof navigator.share==='function'&&navigator.canShare?.({files:[shareFile]})){
        await navigator.share({files:[shareFile],title:'Pre-registro FIVIP PRO'})
        setMessage('Comprobante compartido según la opción seleccionada.')
        return
      }
      setBusy(true);setMessage('')
      const file=await prepare()
      setPrepared({token,file})
      if(typeof navigator.share==='function'&&navigator.canShare?.({files:[file]})){
        setMessage('PDF listo. Pulsa nuevamente Compartir PDF y elige WhatsApp.')
      }else{
        downloadFile(file);setMessage('Descarga el PDF y adjúntalo en WhatsApp. Este navegador no permite compartir archivos directamente.')
      }
    }catch(e){if(!(e instanceof DOMException&&e.name==='AbortError'))setMessage('No pudimos compartir el PDF. Puedes descargarlo.')}
    finally{setBusy(false)}
  }
  return <div className="grid gap-2 text-center">
    <button type="button" className="rounded-xl border border-[#D4AF37]/60 p-3 font-semibold text-[#D4AF37]" onClick={()=>setOpen(v=>!v)}>{open?'Ocultar QR':'Mostrar QR de recepción'}</button>
    {open&&<div className="grid justify-items-center gap-2 rounded-xl border border-zinc-700 p-3">
      {src?<img src={src} alt="QR de recepción FIVIP" width={260} height={260} className="max-w-full rounded-md bg-white"/>:<p className="text-sm">Si el QR no aparece, utiliza el código de recepción.</p>}
      <p className="text-xs">Presenta este QR en FIVIP al entregar tu paquete. No acredita recepción ni pago.</p>
      <code className="max-w-full break-all text-xs select-all">{token}</code>
      <p className="text-xs text-muted-foreground">Este código es diferente al código privado de cancelación.</p>
    </div>}
    {receipt&&<>
      <button type="button" disabled={busy} onClick={()=>void download()} className="min-h-11 rounded-xl bg-[#D4AF37] px-3 text-sm font-bold text-black disabled:opacity-60">{busy?'Preparando PDF…':'Descargar PDF de pre-registro'}</button>
      <button type="button" disabled={busy} onClick={()=>void share()} className="min-h-11 rounded-xl border border-[#D4AF37]/60 px-3 text-sm font-bold text-[#D4AF37] disabled:opacity-60">{shareFile?'Compartir PDF preparado':'Compartir PDF / WhatsApp'}</button>
      {message&&<p role="status" className="text-xs">{message}</p>}
    </>}
  </div>
}
