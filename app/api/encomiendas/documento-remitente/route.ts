import {createClient} from '@/lib/supabase/server'
import {isUuid} from '@/lib/encomiendas-data'
import {createSenderDocumentPDF} from '@/lib/sender-document-pdf'
export const dynamic='force-dynamic'
const headers={'Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'}
export async function GET(request:Request){
 const url=new URL(request.url),id=url.searchParams.get('id'),guest=url.searchParams.get('guest')==='1'
 if(!isUuid(id))return new Response('Documento no disponible.',{status:404,headers})
 const db=await createClient()
 if(!db)return new Response('Servicio no disponible.',{status:503,headers})
 const {data,error}=await db.rpc('fivip_prereg_document_admin',{p_id:id,p_guest:guest,p_read:true})
 if(error||!data?.present||!data?.front||!data?.back)return new Response('Documento no disponible.',{status:404,headers})
 try{
  const bytes=await createSenderDocumentPDF(Buffer.from(data.front,'base64'),Buffer.from(data.back,'base64'),String(data.reference??''),String(data.name??''))
  const file=String(data.reference??'remitente').replace(/[^a-zA-Z0-9-]/g,'-').slice(0,72)
  return new Response(Buffer.from(bytes),{headers:{...headers,'Content-Type':'application/pdf','Content-Disposition':'inline; filename="FIVIP-DOCUMENTO-'+file+'.pdf"'}})
 }catch{return new Response('Las fotos no se pudieron abrir. Vuelve a cargarlas.',{status:422,headers})}
}
