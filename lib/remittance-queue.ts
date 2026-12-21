export const REMITTANCE_QUEUE_PAGE_SIZE = 30
export const OPEN_CUSTOMER_REQUESTS = ['PENDING_REVIEW', 'IN_REVIEW', 'PROCESSING'] as const
export const PENDING_REMITTANCES = ['pending_payment', 'payment_verified', 'processing'] as const
export function queuePage(raw: unknown): number {
  if (typeof raw !== 'string' || !/^\d{1,6}$/.test(raw)) return 1
  const value = Number(raw)
  return value > 0 ? value : 1
}
export function queueRange(page: number) { const from = (page - 1) * REMITTANCE_QUEUE_PAGE_SIZE; return { from, to: from + REMITTANCE_QUEUE_PAGE_SIZE - 1 } }
export function queueCount(result: {count: number | null; error: unknown}): number | null {
  return result.error || !Number.isSafeInteger(result.count) || (result.count ?? -1) < 0 ? null : result.count
}

export function previousLimaDay(now: Date): string {
  const today = new Intl.DateTimeFormat('en-CA',{timeZone:'America/Lima',year:'numeric',month:'2-digit',day:'2-digit'}).format(now)
  return new Date(Date.parse(today+'T00:00:00Z') - 86400000).toISOString().slice(0,10)
}
