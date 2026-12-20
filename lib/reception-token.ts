const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export function accountReceptionToken(id: string) { return 'FIVIP-P1-' + id.toLowerCase() }
export function parseReceptionToken(value: string) {
  const token = value.trim()
  if (token.length > 120) return null
  if (token.startsWith('FIVIP-P1-') && uuid.test(token.slice(9))) return {kind:'account' as const,id:token.slice(9).toLowerCase()}
  if (token.startsWith('FIVIP-G1-') && /^[A-Za-z0-9_-]{86}$/.test(token.slice(9))) return {kind:'guest' as const,encrypted:token.slice(9)}
  return null
}
