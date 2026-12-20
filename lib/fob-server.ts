import 'server-only'
import {createClient} from '@/lib/supabase/server'
import {ValidationError} from '@/lib/form-utils'
import type {FobConfig} from '@/lib/fob-declaration'
export async function loadFobConfig():Promise<FobConfig>{
 const db=await createClient(),key=process.env.FIVIP_GUEST_INTAKE_KEY
 if(!db||!key)throw new ValidationError('No se pudo cargar la declaración. Intenta más tarde.')
 const {data,error}=await db.rpc('fivip_guest_fob_catalog',{p_key:key})
 if(error||!data||!Array.isArray(data.catalog)||!data.catalog.length)throw new ValidationError('No se pudo cargar la declaración. Intenta más tarde.')
 return data as FobConfig
}
