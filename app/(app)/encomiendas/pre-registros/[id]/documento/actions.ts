'use server'
import {createClient} from '@/lib/supabase/server'
import {readSenderDocument} from '@/lib/sender-document'
import {ValidationError} from '@/lib/form-utils'
import {isUuid} from '@/lib/encomiendas-data'
import {revalidatePath} from 'next/cache'
import {redirect} from 'next/navigation'

export async function saveSenderDocument(_prev:{error:string|null},form:FormData):Promise<{error:string|null}>{
 const id=String(form.get('id')??''),guest=form.get('guest')==='1'
 if(!isUuid(id))return {error:'Pre-registro inválido.'}
 const db=await createClient()
 if(!db)return {error:'Servicio no disponible.'}
 let document
 try{document=readSenderDocument(form)}catch(e){return {error:e instanceof ValidationError?e.message:'Revisa las fotos.'}}
 if(!document)return {error:'Adjunta ambas caras del documento.'}
 const {data,error}=await db.rpc('fivip_prereg_document_admin',{p_id:id,p_guest:guest,p_document:document,p_read:false})
 if(error||!data?.present)return {error:'No se pudo guardar el documento. Verifica tu acceso y las fotos.'}
 const path='/encomiendas/pre-registros/'+id+'/documento'
 revalidatePath(path)
 redirect(path+(guest?'?guest=1&saved=1':'?saved=1'))
}
