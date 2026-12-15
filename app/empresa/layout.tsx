import {createClient} from '@/lib/supabase/server'
import {BottomNav} from '@/components/pwa-bottom-nav'
export default async function Layout({children}:{children:React.ReactNode}){
 const db=await createClient()
 if(!db)return children
 const {data:{user}}=await db.auth.getUser()
 if(!user)return children
 const access=await db.rpc('fivip_can_manage_company',{p_company_id:'4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'})
 if(access.error||access.data!==true)return children
 return <div className="fivip-nav-shell">{children}<BottomNav role="empresa"/></div>
}
