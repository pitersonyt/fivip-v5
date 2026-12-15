import {createClient} from '@/lib/supabase/server'
import {BottomNav} from '@/components/pwa-bottom-nav'
export default async function Layout({children}:{children:React.ReactNode}){
 const db=await createClient()
 if(!db)return children
 const {data:{user}}=await db.auth.getUser()
 if(!user)return children
 const access=await db.rpc('fivip_my_agent_access')
 if(access.error||!Array.isArray(access.data)||access.data[0]?.agent_status!=='active')return children
 return <div className="fivip-nav-shell">{children}<BottomNav role="agente"/></div>
}
