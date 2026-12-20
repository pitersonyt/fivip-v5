import {PDFDocument, StandardFonts, rgb, type PDFFont} from 'pdf-lib'
import QRCode from 'qrcode'

export type PreregistroReceipt = {
  reference?:string|null
  sender?:string|null
  destination?:string|null
  delivery?:string|null
  packages?:number|null
  expiresAt?:string|null
  validityDays:7|14
}

export function receiptFilename(reference?:string|null) {
  const safe=reference?.replace(/[^a-z0-9-]/gi,'-').slice(0,64)
  return 'FIVIP-PRE-'+(safe||'registro')+'.pdf'
}

export async function createPreregistroPDF(token:string, receipt:PreregistroReceipt, logo?:Uint8Array) {
  if(!/^FIVIP-(?:P1-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|G1-[A-Za-z0-9_-]{86})$/.test(token))throw Error('QR de recepción inválido.')
  const pdf=await PDFDocument.create()
  pdf.setTitle('FIVIP PRO - Comprobante de pre-registro')
  pdf.setAuthor('Corporativo Fivip SAC')
  const page=pdf.addPage([595.28,841.89]),{width:W,height:H}=page.getSize()
  const regular=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold)
  const black=rgb(.067,.067,.067), gold=rgb(.82,.67,.23), ink=rgb(.10,.10,.10), darkGold=rgb(.46,.34,.10), gray=rgb(.31,.31,.31), white=rgb(1,1,1), pale=rgb(.97,.95,.89)
  const rect=(x:number,top:number,width:number,height:number,color:ReturnType<typeof rgb>)=>page.drawRectangle({x,y:H-top-height,width,height,color})
  const clean=(value:string,font:PDFFont)=>Array.from(value.normalize('NFC').replace(/\s+/g,' ').trim()).map(c=>font.getCharacterSet().includes(c.codePointAt(0)!)?c:'?').join('')
  const line=(value:string,x:number,top:number,size=12,font=regular,color=ink)=>page.drawText(clean(value,font),{x,y:H-top-size,size,font,color})
  const centered=(value:string,top:number,size=12,font=regular,color=ink)=>{const s=clean(value,font);line(s,(W-font.widthOfTextAtSize(s,size))/2,top,size,font,color)}
  const wrap=(value:string,x:number,top:number,width:number,size=12,font=regular,color=ink,maxLines=2)=>{
    const text=clean(value,font)
    const chunks:string[]=[];let buf=''
    for(const word of text.split(' ')){
      const next=buf?buf+' '+word:word
      if(font.widthOfTextAtSize(next,size)<=width){buf=next;continue}
      if(buf){chunks.push(buf);buf=''}
      for(const ch of word){if(buf&&font.widthOfTextAtSize(buf+ch,size)>width){chunks.push(buf);buf=''}buf+=ch}
    }
    if(buf)chunks.push(buf)
    const visible=chunks.slice(0,maxLines)
    if(chunks.length>maxLines){let last=visible[maxLines-1];while(font.widthOfTextAtSize(last+'...',size)>width&&last.length)last=last.slice(0,-1);visible[maxLines-1]=last+'...'}
    visible.forEach((s,i)=>line(s,x,top+i*(size+4),size,font,color))
  }
  rect(0,0,W,150,black)
  rect(0,150,W,4,gold)
  if(logo){try{const img=await pdf.embedPng(logo);page.drawImage(img,{x:38,y:H-121,width:89,height:89})}catch{/* optional brand image */}}
  line('FIVIP PRO',146,29,22,bold,gold)
  line('COMPROBANTE DE PRE-REGISTRO',146,62,17,bold,white)
  line('Perú - Venezuela',146,90,12,regular,white)
  rect(38,175,W-76,54,pale)
  line('PENDIENTE DE RECEPCIÓN',52,186,13,bold,darkGold)
  line('Presenta este documento al entregar tu encomienda.',52,205,10,regular,gray)
  line('REFERENCIA',38,248,10,bold,darkGold)
  wrap(receipt.reference||'Consultar mediante QR',38,263,245,15,bold,ink,2)
  line('VIGENCIA',314,248,10,bold,darkGold)
  const expiry=receipt.expiresAt&&Number.isFinite(Date.parse(receipt.expiresAt))?new Intl.DateTimeFormat('es-PE',{timeZone:'America/Lima',day:'2-digit',month:'2-digit',year:'numeric'}).format(new Date(receipt.expiresAt)):null
  line(expiry?'Vence: '+expiry:receipt.validityDays+' días desde el registro',314,263,13,bold)
  if(expiry)line(receipt.validityDays+' días desde el registro',314,282,10,regular,gray)
  const sender=receipt.sender?.trim()
  if(sender){line('REMITENTE',38,310,10,bold,darkGold);wrap(sender,38,325,W-76,14,bold,ink,2)}
  line('DESTINO',38,365,10,bold,darkGold)
  wrap(receipt.destination||'Venezuela',38,380,350,13,bold,ink,2)
  line('PAQUETES',438,365,10,bold,darkGold)
  line(receipt.packages!=null?String(receipt.packages):'Por confirmar',438,380,13,bold)
  if(receipt.delivery)wrap(receipt.delivery,38,414,W-76,11,regular,gray,2)
  // The QR is vector artwork with a four-module white quiet zone, not a JPEG.
  const qr=QRCode.create(token,{errorCorrectionLevel:'M'}).modules
  const full=230, moduleSize=full/(qr.size+8), qrLeft=(W-full)/2, qrTop=452
  rect(qrLeft,qrTop,full,full,white)
  for(let y=0;y<qr.size;y++)for(let x=0;x<qr.size;x++)if(qr.get(y,x))rect(qrLeft+(x+4)*moduleSize,qrTop+(y+4)*moduleSize,moduleSize,moduleSize,black)
  centered('Escanear únicamente desde FIVIP PRO',qrTop+full+4,11,bold)
  centered('Código de recepción (alternativa manual)',qrTop+full+22,9,regular,gray)
  const tokenLines=token.match(/.{1,58}/g)??[]
  tokenLines.forEach((part,i)=>centered(part,qrTop+full+36+i*12,9,regular,ink))
  rect(38,755,W-76,1,gold)
  centered('Este documento no acredita recepción, pago ni despacho.',769,10,bold,ink)
  centered('El estado y la vigencia se verifican en el sistema al recibir el paquete.',786,9,regular,gray)
  centered('FIVIP PRO  |  Atención: +51 903 471 428',810,10,bold,darkGold)
  return pdf.save()
}
