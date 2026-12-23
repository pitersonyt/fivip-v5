'use client'
import {useActionState} from 'react'
import {SenderDocumentFields} from './sender-document-fields'
import {saveSenderDocument} from '@/app/(app)/encomiendas/pre-registros/[id]/documento/actions'

export function SenderDocumentAdmin({id,guest,present}:{id:string;guest:boolean;present:boolean}){
 const [state,action,pending]=useActionState(saveSenderDocument,{error:null})
 return <form action={action} className="grid gap-3">
 <input type="hidden" name="id" value={id}/><input type="hidden" name="guest" value={guest?'1':'0'}/>
 <SenderDocumentFields required/>
 {present&&<p className="text-sm text-amber-400">Guardar reemplazará las dos fotos actuales.</p>}
 {state.error&&<p role="alert" className="text-sm text-red-400">{state.error}</p>}
 <button disabled={pending} className="rounded-lg bg-[#D4AF37] px-4 py-3 font-bold text-black disabled:opacity-50">{pending?'Guardando…':present?'Reemplazar fotos':'Guardar documento'}</button>
 </form>
}
