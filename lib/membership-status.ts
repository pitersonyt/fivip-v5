export const RENEWAL_WINDOW_DAYS = 7
const DAY=86400000
export type MembershipState='active'|'expiring'|'expired'|'inactive'|'standard'|'unknown'
export function classifyMembership(membership:{plan_code:string;status:string;expires_at:string|null}|null, now:Date):MembershipState {
 if(!membership)return 'unknown'
 if(membership.plan_code==='STANDARD')return 'standard'
 if(membership.plan_code!=='PREMIUM')return 'unknown'
 if(membership.status!=='ACTIVE')return 'inactive'
 if(!membership.expires_at)return 'inactive'
 const expires=Date.parse(membership.expires_at),current=now.getTime()
 if(!Number.isFinite(expires)||!Number.isFinite(current))return 'unknown'
 if(expires<=current)return 'expired'
 return expires<=current+RENEWAL_WINDOW_DAYS*DAY?'expiring':'active'
}
export function renewalCutoff(now:Date):string{return new Date(now.getTime()+RENEWAL_WINDOW_DAYS*DAY).toISOString()}
export function remainingMembershipDays(expiresAt:string|null,now:Date):number|null {
 const expiry=expiresAt?Date.parse(expiresAt):NaN
 return Number.isFinite(expiry)&&Number.isFinite(now.getTime())?Math.max(0,Math.ceil((expiry-now.getTime())/DAY)):null
}
export const membershipStateLabel:Record<MembershipState,string>={active:'Premium vigente',expiring:'Próxima a vencer',expired:'Premium vencida',inactive:'Premium inactiva',standard:'Estándar',unknown:'No disponible'}
