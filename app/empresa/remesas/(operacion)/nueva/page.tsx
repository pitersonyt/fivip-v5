
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import RemittanceCalculator from '@/components/remittance-calculator'
import type {
  Channel,
  Quote,
  QuoteInput,
  QuoteResult,
  RegisterInput,
  RegisterResult,
} from '@/components/remittance-calculator'
export const metadata: Metadata = {
  title: 'Remesas internacionales',
}

const COMPANY_ID =
  '4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'

async function requireAdmin() {

  const supabase = await createClient()

  if (!supabase) {
    throw new Error('Servicio no disponible')
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (!user || userError) redirect('/login')

  const { data, error } = await supabase.rpc(
    'fivip_can_manage_company', { p_company_id: COMPANY_ID }
  )

  if (error || data !== true) {
    redirect('/login')
  }

  return supabase
}

async function quoteRemittance(
  input: QuoteInput
): Promise<QuoteResult> {

  'use server'

  const supabase = await requireAdmin()

  const amount = Number(input.amount)

  const extraFee = Number(input.extraFee)

  if (
    !Number.isFinite(amount) ||
    amount <= 0 ||
    amount > 10000000000 ||
    !Number.isFinite(extraFee) ||
    extraFee < 0 ||
    extraFee > 10000000000
  ) {
    return { error: 'Revisa los montos ingresados.' }
  }

  const { data, error } = await supabase.rpc(
     'fivip_quote_remittance_v5',
    {
      p_origin_id: input.origin,
      p_destination_id: input.destination,
      p_amount: amount,
      p_amount_mode: input.amountMode,
      p_customer_type: input.customer,
      p_payment_mode: input.paymentMode,
      p_apply_bank_fee: input.bankFee === true,
         p_extra_fee_destination: extraFee,
      p_manual_rate: input.manualRate?.trim()
        ? Number(input.manualRate)
        : null,
        p_allow_below_target: input.allowBelowTarget === true,
      p_agent_id: input.customer === 'agent'
        ? input.agentId || null
        : null,
    }
  )

  if (error || !data) {

    return {
      error: error?.message
        ?? 'Cotizacion no disponible.',
    }

  }

  return { quote: data as Quote }
}

async function registerRemittance(
  input: RegisterInput
): Promise<RegisterResult> {

  'use server'

  const supabase = await requireAdmin()

  const amount = Number(input.amount)
  const extraFee = Number(input.extraFee)

  if (
    !Number.isFinite(amount) ||
    amount <= 0 ||
    amount > 10000000000 ||
    !Number.isFinite(extraFee) ||
    extraFee < 0 ||
    extraFee > 10000000000
  ) {
    return { error: 'Revisa los montos ingresados.' }
  }

  const { data, error } = await supabase.rpc(
     'fivip_register_paid_remittance',
    {
      p_request_id: input.requestId,
      p_quote_token: input.quoteToken,
      p_origin_id: input.origin,
      p_destination_id: input.destination,
      p_amount: amount,
      p_amount_mode: input.amountMode,
      p_customer_type: input.customer,
      p_payment_mode: input.paymentMode,
      p_agent_id: input.agentId || null,
      p_customer_user_id: input.customerId || null,
      p_receive_account_id: input.receiveAccountId || null,
      p_send_account_id: input.sendAccountId || null,
      p_destination_method: input.destinationMethod,
      p_beneficiary_details: input.beneficiaryDetails,
      p_apply_bank_fee: input.bankFee === true,
          p_extra_fee_destination: extraFee,
      p_manual_rate: input.manualRate?.trim()
        ? Number(input.manualRate)
        : null,
        p_allow_below_target: input.allowBelowTarget === true,
      p_payment_reference: input.paymentReference,
      p_paid_amount: input.paidAmount,
    }
  )

  if (error || !data) {
    return {
      error: error?.message
        ?? 'No se pudo registrar la remesa.',
    }
  }

  return { id: String(data) }
}


export default async function RemittancesPage() {

  const supabase = await requireAdmin()

  const { data, error } = await supabase
    .from('fivip_remittance_channels')
    .select('id,country_code,currency_code,channel_code,display_name,receive_enabled,send_enabled')
    .eq('company_id', COMPANY_ID)
    .order('country_code')

  if (error) {
    throw new Error('No se pudieron cargar las monedas')
  }

 
  const channels = (data ?? []) as Channel[]

  const [accountsResult, agentsResult] =
    await Promise.all([

      supabase
        .from('fivip_remittance_accounts')
        .select('id,channel_id,method_name,account_label,account_holder,account_details,instructions,receive_enabled,send_enabled')
        .in('channel_id', channels.map(c => c.id))
        .eq('active', true)
        .order('account_label'),

      supabase
        .from('fivip_agents')
        .select('id,display_name')
        .eq('company_id', COMPANY_ID)
        .eq('status', 'active')
        .order('display_name'),

    ])

  if (accountsResult.error || agentsResult.error) {
    throw new Error(
      'No se pudieron cargar las cuentas o agentes'
    )
  }

 
  const favoritesResult = await supabase
    .from('fivip_bank_favorites')
    .select('channel_id,account_id,direction')
    .eq('company_id', COMPANY_ID)

  if (favoritesResult.error) {
    throw new Error('No se pudieron cargar los favoritos')
  }

  const favorites = favoritesResult.data ?? []

  const accounts = (accountsResult.data ?? []).map(a => ({
    ...a,

    favorite_receive: favorites.some(f =>
      f.channel_id === a.channel_id &&
      f.account_id === a.id &&
      f.direction === 'receive'
    ),

    favorite_send: favorites.some(f =>
      f.channel_id === a.channel_id &&
      f.account_id === a.id &&
      f.direction === 'send'
    ),
  }))

  const agents = agentsResult.data ?? []

  const globalAccess = await supabase.rpc('fivip_is_super_admin')
  const memberships = globalAccess.data === true && !globalAccess.error ? await supabase
    .from('customer_memberships')
    .select('user_id')
    .eq('plan_code', 'PREMIUM')
    .eq('status', 'ACTIVE')
    .gt('expires_at', new Date().toISOString()) : { data: [], error: null }

  if (memberships.error) {
    throw new Error('No se pudieron consultar las membresias')
  }

  const premiumIds = [
    ...new Set(
      (memberships.data ?? []).map(m => m.user_id)
    ),
  ]

  const profiles = premiumIds.length
    ? await supabase
        .from('customer_profiles')
        .select('id,full_name')
        .in('id', premiumIds)
        .order('full_name')
    : { data: [], error: null }

  if (profiles.error) {
    throw new Error('No se pudieron cargar los clientes Premium')
  }

  const premiumCustomers = (profiles.data ?? []).map(p => ({
    id: p.id,
    name: p.full_name || p.id,
  }))


  return (

    <div className="space-y-6">

      <header>

        <p className="text-xs font-bold tracking-widest text-[#D4AF37]">
          FIVIP PRO V6 - OPERACIONES
        </p>

        <h1 className="mt-2 text-2xl font-bold">
          Remesas internacionales
        </h1>

        <p className="mt-2 text-sm text-zinc-400">
          Cotiza operaciones y consulta
          la rentabilidad antes de registrar.
        </p>

   
        <a
          href="/empresa/remesas/historial"
          className="mt-4 inline-flex items-center gap-2 rounded-xl border border-[#D4AF37]/50 px-5 py-3 text-sm font-bold text-[#D4AF37]"
        >
          VER HISTORIAL DE REMESAS
        </a>

      </header>


      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">

        {[
          ['Canales', channels.length],
          ['Standard', '10%'],
          ['Premium', '5%'],
          ['FIVIP + Agente', '7% + 3%'],
        ].map(([label, value]) => (

          <div
            key={label}
            className="rounded-xl border border-zinc-800 bg-[#181818] p-4"
          >

            <p className="text-xs text-zinc-400">
              {label}
            </p>

            <p className="mt-2 text-2xl font-bold text-[#D4AF37]">
              {value}
            </p>

          </div>

        ))}

      </section>

    
     
      <RemittanceCalculator
        newRemittanceHref="/empresa/remesas/nueva"
        channels={channels}
        accounts={accounts}
        agents={agents}
        quoteAction={quoteRemittance}
        premiumCustomers={premiumCustomers}
        registerAction={registerRemittance}
      />



      <p className="text-xs text-zinc-500">
        Los porcentajes son objetivos comerciales.
        Las tasas publicadas hacia Venezuela
        pueden tener una rentabilidad diferente.
      </p>

    </div>

  )
}
