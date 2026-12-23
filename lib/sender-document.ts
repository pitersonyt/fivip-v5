import {ValidationError} from '@/lib/form-utils'

export const MAX_DOCUMENT_PHOTO_BYTES=280*1024
export function readSenderDocument(form:FormData){
 const front=String(form.get('sender_document_front')??'')
 const back=String(form.get('sender_document_back')??'')
 if(!front&&!back)return null
 if(!front||!back||form.get('sender_document_consent')!=='on')throw new ValidationError('Adjunta las dos caras del documento y confirma la autorización, o quita ambas fotos.')
 for(const photo of [front,back]){
  if(photo.length>382296||!/^\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(photo)||photo.length%4!==0)throw new ValidationError('La foto del documento no es válida. Vuelve a seleccionarla.')
  const bytes=Buffer.from(photo,'base64')
  if(bytes.length>MAX_DOCUMENT_PHOTO_BYTES||bytes.length<4||bytes[bytes.length-2]!==255||bytes[bytes.length-1]!==217)throw new ValidationError('La foto del documento no es válida o es demasiado grande.')
 }
 return {front,back}
}
