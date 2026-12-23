'use client'
import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'

// Build a single A4 PDF with a high-resolution JPEG page. PDF offsets are byte offsets.
function jpegPdf(jpeg:Uint8Array,w:number,h:number):Blob{
 const enc=new TextEncoder(), parts:Uint8Array[]=[];let size=0
 const append=(value:string|Uint8Array)=>{const b=typeof value==='string'?enc.encode(value):value;parts.push(b);size+=b.byteLength}
 const offsets=[0]
 const object=(number:number,content:string|(()=>void))=>{offsets[number]=size;append(number+' 0 obj\n');typeof content==='string'?append(content+'\n'):content();append('endobj\n')}
 append('%PDF-1.4\n')
 object(1,'<< /Type /Catalog /Pages 2 0 R >>')
 object(2,'<< /Type /Pages /Kids [3 0 R] /Count 1 >>')
 object(3,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>')
 object(4,()=>{append('<< /Type /XObject /Subtype /Image /Width '+w+' /Height '+h+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpeg.byteLength+' >>\nstream\n');append(jpeg);append('\nendstream\n')})
 const page='q\n595.28 0 0 841.89 0 0 cm\n/Im0 Do\nQ\n'
 object(5,()=>{append('<< /Length '+enc.encode(page).byteLength+' >>\nstream\n'+page+'endstream\n')})
 const xref=size;append('xref\n0 6\n0000000000 65535 f \n')
 for(let i=1;i<=5;i++)append(String(offsets[i]).padStart(10,'0')+' 00000 n \n')
 append('trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n')
 return new Blob(parts.map(p=>p.buffer.slice(p.byteOffset,p.byteOffset+p.byteLength) as ArrayBuffer),{type:'application/pdf'})
}
type Receipt=Record<string,string|number|null>
async function receiptImage(r:Receipt){
 const canvas=document.createElement('canvas');canvas.width=1240;canvas.height=1754
 const g=canvas.getContext('2d');if(!g)throw Error('No se puede generar el PDF.')
 const ink='#171717',gold='#a78125',muted='#565656'
 g.fillStyle='#fff';g.fillRect(0,0,1240,1754)
 const text=(s:string,x:number,y:number,font='28px Arial',color=ink)=>{g.font=font;g.fillStyle=color;g.fillText(s,x,y)}
 const val=(k:string)=>String(r[k]??'—')
 const money=(k:string,c:string)=>r[k]==null?'Por confirmar':c+' '+Number(r[k]).toFixed(2)
 const wrap=(s:string,x:number,y:number,width:number,font='26px Arial',color=ink,max=4)=>{
  g.font=font;let line='',lines:string[]=[]
  for(const word of s.replace(/\s+/g,' ').split(' ')){
   const chunks=word.match(/.{1,34}/gu)||['']
   for(const chunk of chunks){const next=line?line+' '+chunk:chunk;if(g.measureText(next).width>width&&line){lines.push(line);line=chunk}else line=next}
  }
  if(line)lines.push(line)
  if(lines.length>max){lines=lines.slice(0,max);lines[max-1]=lines[max-1].slice(0,Math.max(1,lines[max-1].length-2))+'…'}
  lines.forEach((l,i)=>text(l,x,y+i*35,font,color));return y+lines.length*35
 }
 const door=r.delivery_mode==='DOOR'
 // Wrap the complete destination address without clipping or adding ellipses.
 const addressText='DIRECCIÓN EXACTA: '+val('delivery_address').replace(/\s+/g,' ')
 let addressFont=22
 const addressLayout=(font:number)=>{
  g.font=font+'px Arial'
  const lines:string[]=[];let line=''
  for(const word of addressText.split(' ')){
   const next=line?line+' '+word:word
   if(g.measureText(next).width<=1048){line=next;continue}
   if(line){lines.push(line);line=''}
   for(const ch of word){if(g.measureText(line+ch).width>1048&&line){lines.push(line);line=''}line+=ch}
  }
  if(line)lines.push(line)
  return lines
 }
 let addressLines=door?addressLayout(addressFont):[]
 while(door&&addressLines.length>7&&addressFont>17){addressFont--;addressLines=addressLayout(addressFont)}
 const doorOffset=door?Math.max(0,824+Math.max(0,addressLines.length-1)*24+25-903):0
 const logo=new Image();logo.src='/fivip-logo.webp';try{await logo.decode();g.drawImage(logo,72,65,140,140)}catch{text('FIVIP PRO',72,130,'bold 28px Arial',gold)}
 text('COMPROBANTE DE SERVICIO',240,109,'bold 39px Arial')
 text('Corporativo Fivip SAC · Perú → Venezuela',240,150,'26px Arial',muted)
 text(r.demo?'DEMOSTRACIÓN · SIN VALIDEZ':'Documento comercial no tributario',240,187,'23px Arial',r.demo?'#a30d0d':muted)
 g.fillStyle=gold;g.fillRect(72,231,1096,4)
 g.fillStyle='#f6f2e7';g.fillRect(72,270,1096,106)
 text('CÓDIGO DE ENVÍO',96,308,'bold 21px Arial',gold);wrap(val('codigo'),96,350,660,'bold 32px Arial',ink,1)
 text('Recepción: '+val('fecha_recepcion'),770,337,'22px Arial')
 text('REMITENTE',72,435,'bold 23px Arial',gold);wrap(val('remitente'),72,475,520,'bold 29px Arial',ink,2)
 wrap('Documento: '+val('remitente_documento'),72,555,520,'24px Arial',muted,2)
 if(r.remitente_telefono)wrap('Celular: '+val('remitente_telefono'),72,625,520,'21px Arial',muted,1)
 text('DESTINATARIO',650,435,'bold 23px Arial',gold);wrap(val('destinatario'),650,475,518,'bold 29px Arial',ink,2)
 wrap('Documento: '+val('destinatario_documento'),650,555,518,'24px Arial',muted,2)
 if(r.destinatario_telefono)wrap('Celular: '+val('destinatario_telefono'),650,625,518,'21px Arial',muted,1)
 g.fillStyle='#f6f6f6';g.fillRect(72,645,1096,258+doorOffset)
 text('DESTINO Y ENTREGA',96,687,'bold 23px Arial',gold);wrap(val('destino'),96,728,1048,'bold 29px Arial',ink,2)
 if(door){
  text('PUERTA A PUERTA',96,795,'bold 25px Arial')
  addressLines.forEach((line,i)=>text(line,96,824+i*24,addressFont+'px Arial',muted))
 }else{
  let y=wrap('Agencia: '+val('agencia'),96,800,1048,'25px Arial',ink,2)
  if(r.direccion)wrap(val('direccion'),96,y,1048,'22px Arial',muted,2)
 }
 text('SERVICIO INTERNACIONAL',72,965+doorOffset,'bold 23px Arial',gold)
 text('Paquetes: '+val('paquetes'),72,1014+doorOffset,'28px Arial')
 text('Peso facturable: '+val('peso')+' kg',570,1014+doorOffset,'28px Arial')
 text('FOB declarado: '+money('fob','US$'),72,1061+doorOffset,'26px Arial',muted)
 if(Number(r.premium_kg)>0)text('Beneficio Premium incluido: '+r.premium_kg+' kg',72,1106+doorOffset,'24px Arial',muted)
 if(r.cargo_fob_usd!=null)text('Flete: '+money('flete_usd','US$')+'   ·   Cargo FOB: '+money('cargo_fob_usd','US$'),72,1136+doorOffset,'22px Arial',muted)
 g.fillStyle='#f6f2e7';g.fillRect(72,1150+doorOffset,1096,185)
 text('IMPORTE REGISTRADO DEL SERVICIO',96,1195+doorOffset,'bold 22px Arial',gold)
 text(money('usd','US$'),96,1260+doorOffset,'bold 42px Arial')
 text(money('pen','S/'),670,1260+doorOffset,'bold 42px Arial')
 text('USD',96,1300+doorOffset,'22px Arial',muted);text('PEN',670,1300+doorOffset,'22px Arial',muted)
 wrap('Salida: '+val('fecha_salida')+' · Llegada estimada: '+val('fecha_llegada'),72,1390+doorOffset,1096,'25px Arial',ink,2)
 wrap('Importes según el registro del servicio. Este documento no acredita el pago ni sustituye una factura o boleta electrónica de SUNAT.',72,1465+doorOffset,1096,'25px Arial',muted,3)
 g.fillStyle=gold;g.fillRect(72,1630,1096,3)
 text('FIVIP PRO · Atención: +51 903 471 428',72,1680,'25px Arial',muted)
 const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('No se pudo crear el documento.')),'image/jpeg',0.94))
 return jpegPdf(new Uint8Array(await blob.arrayBuffer()),canvas.width,canvas.height)
}
export function DownloadShipmentReceipt({id,demo=false}:{id?:string;demo?:boolean}){
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('')
 async function download(){
  setBusy(true);setMessage('')
  try{
   let data:Receipt
   if(demo){
    data={demo:1,codigo:'SUC-DEMO-00001',remitente:'Remitente de demostración',destinatario:'Destinatario de demostración',destino:'Cumaná, Sucre, Venezuela',agencia:'Agencia ZOOM de ejemplo',paquetes:1,peso:3,fob:100,usd:33,pen:117.81}
   }else{
    const result=await createClient().rpc('fivip_my_shipment_receipt',{p_id:id})
    if(result.error||!result.data)throw Error('Comprobante no disponible.')
    data=result.data as Receipt
   }
   const pdf=await receiptImage(data)
   const url=URL.createObjectURL(pdf)
   const a=document.createElement('a');a.href=url;a.download='FIVIP-'+String(data.codigo??'encomienda').replace(/[^a-z0-9-]/gi,'-')+'.pdf';document.body.appendChild(a);a.click();a.remove()
   setTimeout(()=>URL.revokeObjectURL(url),30000)
   setMessage('Comprobante preparado en PDF.')
  }catch{setMessage('No se pudo descargar. Inténtalo nuevamente.')}finally{setBusy(false)}
 }
 return <div className="grid gap-1"><button type="button" onClick={()=>void download()} disabled={busy} className="min-h-11 rounded-xl border border-[#D4AF37]/60 px-4 text-sm font-bold text-[#D4AF37]">{busy?'Preparando PDF…':demo?'Descargar comprobante de prueba':'Descargar comprobante PDF'}</button>{message&&<p role="status" className="text-xs">{message}</p>}</div>
}
