import type { SupabaseClient } from '@supabase/supabase-js'
export async function isCustomer(db: SupabaseClient): Promise<boolean> {
  const { data: { user }, error } = await db.auth.getUser()
  if (error || !user || !user.email_confirmed_at) return false
  const [admin, agents, companies, profile] = await Promise.all([
    db.rpc('fivip_is_super_admin'),
    db.rpc('fivip_my_agent_access'),
    db.rpc('fivip_my_company_access'),
    db.from('customer_profiles').select('id').eq('id', user.id).maybeSingle()
  ])
  return !admin.error && admin.data === false &&
    !agents.error && Array.isArray(agents.data) && agents.data.length === 0 &&
    !companies.error && Array.isArray(companies.data) && companies.data.length === 0 &&
    !profile.error && profile.data?.id === user.id
}
