'use server'

import { createClient } from '@/lib/supabase/server'
import { isUuid } from '@/lib/encomiendas-data'
import { fetchZoomTracking, getZoomTrackingConfig, type ProviderTrackingResult } from '@/lib/zoom/official-tracking'

const company = '4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'
type Result = { data: ProviderTrackingResult; error: null } | { data: null; error: string }
export async function consultOfficialZoom(guideId: string): Promise<Result> {
  const fail = (error: string): Result => ({data:null,error})
  if (!isUuid(guideId)) return fail('Guía inválida.')
  const db = await createClient()
  if (!db) return fail('No se pudo verificar el acceso.')
  const {data:auth,error:authError} = await db.auth.getUser()
  if (authError || !auth.user) return fail('No autorizado.')
  const [admin,access] = await Promise.all([db.rpc('fivip_is_super_admin'),db.rpc('fivip_can_manage_company',{p_company_id:company})])
  if (admin.error || access.error || admin.data !== true || access.data !== true) return fail('No autorizado.')
  const config = getZoomTrackingConfig(process.env)
  if (!config) return fail('Pendiente: código de cliente ZOOM y URL de producción autorizada.')
  const guide = await db.from('encomienda_guias').select('numero_guia,encomienda_id').eq('id',guideId).maybeSingle()
  if (guide.error || !guide.data) return fail('Guía no disponible.')
  const shipment = await db.from('encomiendas').select('id').eq('id',guide.data.encomienda_id).eq('company_id',company).eq('source_system','V6').maybeSingle()
  if (shipment.error || !shipment.data) return fail('Guía no disponible.')
  try { return {data:await fetchZoomTracking(config,String(guide.data.numero_guia).trim()),error:null} }
  catch { return fail('ZOOM no devolvió un historial verificable. No se modificó ningún estado.') }
}
