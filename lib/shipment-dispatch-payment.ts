import {createClient} from '@/lib/supabase/server'
export type DispatchPayment={id:string;quoted:number|null;paid:number;ready:boolean}
export async function loadDispatchPayments(ids:string[]){
 const out=new Map<string,DispatchPayment>()
 if(!ids.length)return out
 const db=await createClient()
 if(!db)return out
 for(let i=0;i<ids.length;i+=200){
  const batch=ids.slice(i,i+200)
  const result=await db.rpc('fivip_dispatch_payment_status',{p_ids:batch})
  if(result.error||!Array.isArray(result.data))continue
  for(const row of result.data){
   if(batch.includes(row.id))out.set(row.id,{id:row.id,quoted:row.quoted===null?null:Number(row.quoted),paid:Number(row.paid),ready:row.ready===true})
  }
 }
 return out
}
