import {PDFDocument,StandardFonts,rgb} from 'pdf-lib'

export async function createSenderDocumentPDF(front:Uint8Array,back:Uint8Array,reference:string,name:string){
 const pdf=await PDFDocument.create()
 pdf.setTitle('FIVIP PRO - Documento del remitente')
 const page=pdf.addPage([595.28,841.89])
 const font=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold)
 const clean=(s:string)=>Array.from(s.replace(/\s+/g,' ').trim()).map(c=>font.getCharacterSet().includes(c.codePointAt(0)!)?c:'?').join('')
 function line(s:string,y:number,size=12,strong=false){
  const f=strong?bold:font;let t=clean(s)
  while(t.length&&f.widthOfTextAtSize(t,size)>515)t=t.slice(0,-1)
  page.drawText(t,{x:(595.28-f.widthOfTextAtSize(t,size))/2,y,size,font:f,color:rgb(.1,.1,.1)})
 }
 line('FIVIP PRO · DOCUMENTO DEL REMITENTE',800,16,true)
 line(reference+' · '+name,773,11)
 line('PARTE DELANTERA',730,12,true)
 line('PARTE TRASERA',380,12,true)
 for(const [bytes,top] of [[front,713],[back,363]] as const){
  const image=await pdf.embedJpg(Uint8Array.from(bytes))
  const scale=Math.min(475/image.width,300/image.height)
  const width=image.width*scale,height=image.height*scale
  page.drawImage(image,{x:(595.28-width)/2,y:top-height-(300-height)/2,width,height})
 }
 line('Uso privado · Documentación para la gestión de la encomienda',28,9)
 return pdf.save()
}
