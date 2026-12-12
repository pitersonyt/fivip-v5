import { redirect } from 'next/navigation'
import {
  Users,
  Crown,
  ShieldCheck,
  UserCircle,
  Search,
  MapPin,
  Phone,
  Wallet,
} from 'lucide-react'

import { createClient } from '@/lib/supabase/server'
import { PremiumForm } from '@/components/clientes/premium-form'
import { FivipPointsForm } from '@/components/clientes/fivip-points-form'
import {
  FivipPointsHistory,
  type FivipPointMovement,
} from '@/components/clientes/fivip-points-history'

export default async function ClientesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>
}) {
  const supabase = await createClient()

  if (!supabase) {
    throw new Error('Supabase V6 no configurado.')
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (!user || userError) {
    redirect('/login')
  }

  const { data: isAdmin, error: roleError } =
    await supabase.rpc('fivip_is_super_admin')

  if (roleError || typeof isAdmin !== 'boolean') {
    throw new Error('No se pudieron verificar los permisos.')
  }

  if (isAdmin !== true) {
    redirect('/cliente')
  }

  const params = await searchParams
  const rawQuery = Array.isArray(params.q) ? params.q[0] : params.q
  // Limitar caracteres para construir filtros PostgREST seguros.
  const query = (rawQuery ?? '')
    .slice(0, 100)
    .replace(/[^\p{L}\p{M}\p{N}\s+.'-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  let profilesQuery = supabase
    .from('customer_profiles')
    .select('id, full_name, country, whatsapp', { count: 'exact' })

  if (query) {
    const pattern = `"%${query}%"`
    const filters = [
      `full_name.ilike.${pattern}`,
      `country.ilike.${pattern}`,
      `whatsapp.ilike.${pattern}`,
    ]
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(query)) {
      filters.push(`id.eq.${query}`)
    }
    profilesQuery = profilesQuery.or(filters.join(','))
  }

  const [
    profilesResult,
    totalProfilesResult,
    methodsResult,
    premiumResult,
  ] = await Promise.all([
    profilesQuery.order('full_name').order('id').limit(50),

    supabase
      .from('customer_profiles')
      .select('id', { count: 'exact', head: true }),

    supabase
      .from('payment_methods')
      .select('id, country_code, currency, method_name')
      .eq('active', true)
      .order('country_code')
      .order('method_name'),
