'use client'
import {useEffect,useState} from 'react'
import QRCode from 'qrcode'

export function ReceptionQR({token}:{token:string}) {
  const [open,setOpen]=useState(false)
  const [src,setSrc]=useState('')
  useEffect(()=>{
    if(!open)return
    let active=true
    QRCode.toDataURL(token,{width:260,margin:4,errorCorrectionLevel:'M'}).then(s=>{if(active)setSrc(s)}).catch(()=>{if(active)setSrc('')})
    return ()=>{active=false}
  },[open,token])
  return <div className="grid gap-2 text-center">
    <button type="button" className="rounded-xl border border-[#D4AF37]/60 p-3 font-semibold text-[#D4AF37]" onClick={()=>setOpen(v=>!v)}>{open?'Ocultar QR':'Mostrar QR de recepción'}</button>
    {open&&<div className="grid justify-items-center gap-2 rounded-xl border border-zinc-700 p-3">
      {src?<img src={src} alt="QR de recepción FIVIP" width={260} height={260} className="max-w-full rounded-md bg-white"/>:<p className="text-sm">Si el QR no aparece, utiliza el código de recepción.</p>}
      <p className="text-xs">Presenta este QR en FIVIP al entregar tu paquete. No acredita recepción ni pago.</p>
      <code className="max-w-full break-all text-xs select-all">{token}</code>
      <p className="text-xs text-muted-foreground">Este código es diferente al código privado de cancelación.</p>
    </div>}
  </div>
}
