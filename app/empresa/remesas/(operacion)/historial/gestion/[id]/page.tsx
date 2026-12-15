
import { redirect, notFound } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { SubmitButton } from '@/components/ui/submit-button'
import RemittanceAgentEditor from '@/components/remittance-agent-editor'

const COMPANY_ID =
  '4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'

const PATH = '/empresa/remesas/historial'

const field =
  'w-full rounded-xl border border-zinc-700 bg-[#101010] p-3 text-white'

const panel =
  'space-y-4 rounded-2xl border border-zinc-800 bg-[#181818] p-5'

const labels: Record<string, string> = {
  pending_payment: 'Pendiente de pago',
  payment_verified: 'Pendiente de envio',
  processing: 'Procesando',
  completed: 'Completada',
  cancelled: 'Cancelada',
  deleted: 'Eliminada',
  edit_details: 'Beneficiario editado',
  change_send_account: 'Cuenta de salida modificada',
  verify_payment: 'Deposito verificado',
  cancel: 'Remesa cancelada',
  delete: 'Remesa eliminada',
  complete: 'Remesa completada',
   correct_terms: 'Correccion comercial',
  correct_deposit: 'Correccion de monto o banco receptor',
  correct_agent: 'Correccion de agente y modalidad',
  void_registration: 'Anulacion de registro incorrecto',
  refund_payment: 'Devolucion bancaria al cliente',
}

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

  if (error || data !== true) redirect('/login')

  return supabase
}

async function manageRemittance(
  id: string,
  action: string,
  form: FormData
) {

  'use server'

  const supabase = await requireAdmin()

  const target = `${PATH}/gestion/${id}`

  function read(name: string) {
    return String(form.get(name) ?? '').trim()
  }

  let paidAmount: number | null = null

  if (action === 'verify_payment') {

    paidAmount = Number(read('paid_amount'))

    if (
      !Number.isFinite(paidAmount) ||
      paidAmount <= 0 ||
      form.get('payment_confirmed') !== 'on'
    ) {
      redirect(`${target}?resultado=confirmar`)
    }
  }

  const { data, error } = await supabase.rpc(
    'fivip_manage_remittance',
    {
      p_remittance_id: id,
      p_action: action,
      p_reason: read('reason') || null,
      p_beneficiary_details:
        read('beneficiary_details') || null,
      p_send_account_id:
        read('send_account_id') || null,
      p_payment_reference:
        read('payment_reference') || null,
      p_paid_amount: paidAmount,
      p_no_deposit_confirmed:
        form.get('no_deposit_confirmed') === 'on',
    }
  )

  if (error || !data) {

    if (error?.code === '23505') {
      redirect(`${target}?resultado=duplicado`)
    }

    if (
      error?.message.includes(
        'no coincide con el monto'
      )
    ) {
      redirect(`${target}?resultado=monto`)
    }

    redirect(`${target}?resultado=error`)
  }

  revalidatePath(PATH)
  revalidatePath(target)

  redirect(`${target}?resultado=guardado`)
}


function money(value: number | string | null) {

  return Number(value ?? 0).toLocaleString('es-PE', {

    minimumFractionDigits: 2,

    maximumFractionDigits: 8,

  })

}


async function completeRemittance(

  id: string,

  sendAccountId: string,

  expectedUpdatedAt: string,
  form: FormData

) {

  'use server'

  const supabase = await requireAdmin()

  const target = `${PATH}/gestion/${id}`

  const fee = String(
    form.get('bank_fee') ?? ''
  ).trim()

  const reference = String(
    form.get('payout_reference') ?? ''
  ).trim()

  if (

    !sendAccountId ||

    !/^\d{1,15}(\.\d{1,8})?$/.test(fee) ||

    Number(fee) > 100000000000000 ||

    (reference.length > 0 &&
      reference.length < 3) ||

    reference.length > 150

  ) {

    redirect(`${target}?resultado=gasto_invalido`)

  }


  const { data, error } = await supabase.rpc(

      'fivip_complete_remittance_v3',

    {

      p_remittance_id: id,

            p_expected_send_account_id: sendAccountId,

      p_expected_updated_at: expectedUpdatedAt,
      p_bank_fee: fee,

      p_payout_reference: reference || null,

    }

  )

  if (error?.message.includes('Actualiza la pantalla')) {

    redirect(`${target}?resultado=desactualizada`)

  }
  if (error || data?.success !== true) {

    if (error?.message.includes(
      'cuenta de salida ha cambiado'
    )) {

      redirect(`${target}?resultado=cuenta_cambiada`)

    }

    if (error?.message.includes(
      'no esta contabilizado'
    )) {

      redirect(`${target}?resultado=ingreso_pendiente`)

    }

    redirect(`${target}?resultado=error`)

  }


  revalidatePath(PATH)

  revalidatePath(target)

  revalidatePath('/bank-accounts/saldos')

  revalidatePath(`/bank-accounts/saldos/${sendAccountId}`)


  redirect(

    `${target}?resultado=${
      data.requires_reconciliation
        ? 'conciliar'
        : 'completada'
    }`

  )

}



async function correctRemittance(

  id: string,

  expectedUpdatedAt: string,

  form: FormData

) {

  'use server'

  const supabase = await requireAdmin()

  const target = `${PATH}/gestion/${id}`

  const read = (name: string) =>
    String(form.get(name) ?? '').trim()

  const rate = read('rate')

  const fee = read('bank_fee')

  const beneficiary = read('beneficiary_details')

  const reason = read('reason')


  if (

    !/^\d{1,12}(\.\d{1,12})?$/.test(rate) ||

    Number(rate) < 0.00000001 ||

    Number(rate) > 100000000000 ||

    !/^\d{1,11}(\.\d{1,8})?$/.test(fee) ||

    Number(fee) > 10000000000 ||

    beneficiary.length < 5 ||

    beneficiary.length > 3000 ||

    reason.length < 3 ||

    reason.length > 1000

  ) {

    redirect(
      `${target}?editar=1&resultado=correccion_invalida#editar`
    )

  }


  const { data, error } = await supabase.rpc(

    'fivip_correct_remittance_terms',

    {

      p_remittance_id: id,

      p_expected_updated_at: expectedUpdatedAt,

      p_rate: rate,

      p_bank_fee: fee,

      p_beneficiary_details: beneficiary,

      p_reason: reason,

    }

  )


  if (error || data?.success !== true) {

    if (error?.message.includes('genera una perdida')) {

      redirect(
        `${target}?editar=1&resultado=perdida#editar`
      )

    }

    if (error?.message.includes('Actualiza la pantalla')) {

      redirect(
        `${target}?editar=1&resultado=desactualizada#editar`
      )

    }

    redirect(
      `${target}?editar=1&resultado=correccion_invalida#editar`
    )

  }


  revalidatePath(PATH)

  revalidatePath(target)


  redirect(`${target}?resultado=corregida`)

}



async function correctDeposit(

  id: string,

  expectedUpdatedAt: string,

  paymentMode: string,

  form: FormData

) {

  'use server'

  const supabase = await requireAdmin()

  const target = `${PATH}/gestion/${id}`

  const read = (name: string) =>
    String(form.get(name) ?? '').trim()

  const received = read('received_amount')

  const gross =
    paymentMode === 'net'
      ? read('gross_amount')
      : received

  const fee = read('bank_fee')

  const account = read('receive_account_id')

  const reason = read('reason')

  const amountPattern =
    /^\d{1,11}(\.\d{1,2})?$/

  const accountPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i


  function fail(result: string): never {

    redirect(
      `${target}?editar=1&resultado=${result}#editar`
    )

  }


  if (

    !['full', 'net'].includes(paymentMode) ||

    !amountPattern.test(received) ||

    !amountPattern.test(gross) ||

    !amountPattern.test(fee) ||

    Number(received) <= 0 ||

    Number(received) > 10000000000 ||

    Number(gross) <= 0 ||

    Number(gross) > 10000000000 ||

    Number(fee) > 10000000000 ||

    !accountPattern.test(account) ||

    reason.length < 3 ||

    reason.length > 1000

  ) {

    fail('deposito_invalido')

  }


  const { data, error } = await supabase.rpc(

    'fivip_correct_remittance_deposit',

    {

      p_remittance_id: id,

      p_expected_updated_at: expectedUpdatedAt,

      p_gross_amount: gross,

      p_received_amount: received,

      p_receive_account_id: account,

      p_bank_fee: fee,

      p_reason: reason,

    }

  )


  if (error || data?.success !== true) {

    if (error?.code === '23505') {

      fail('referencia_duplicada')

    }

    if (error?.message.includes(
      'Actualiza la pantalla'
    )) {

      fail('desactualizada')

    }

    if (error?.message.includes(
      'genera una perdida'
    )) {

      fail('perdida')

    }

    if (error?.message.includes(
      'no coincide con la modalidad'
    )) {

      fail('deposito_inconsistente')

    }

    if (error?.message.includes(
      'cuenta'
    )) {

      fail('banco_invalido')

    }

    fail('deposito_invalido')

  }


  const movements = Array.isArray(
    data.bank_movements
  )

    ? data.bank_movements

    : []


  const requiresReconciliation =
    movements.some(
      (movement: {
        account_id: string
        requires_reconciliation?: boolean
      }) => movement.requires_reconciliation === true
    )


  revalidatePath(PATH)

  revalidatePath(target)

  revalidatePath('/bank-accounts/saldos')


  for (const movement of movements) {

    if (
      typeof movement.account_id === 'string'
      && accountPattern.test(movement.account_id)
    ) {

      revalidatePath(
        `/bank-accounts/saldos/${movement.account_id}`
      )

    }

  }


  redirect(

    `${target}?resultado=${
      requiresReconciliation

        ? 'correccion_conciliar'

        : 'ingreso_corregido'
    }`

  )

}



async function correctAgent(

  id: string,

  expectedUpdatedAt: string,

  form: FormData

) {

  'use server'

  const supabase = await requireAdmin()

  const target = `${PATH}/gestion/${id}`

  const read = (name: string) =>
    String(form.get(name) ?? '').trim()

  const agentId = read('agent_id')

  const mode = read('payment_mode')

  const gross = read('gross_amount')

  const reason = read('reason')


  function fail(result: string): never {

    redirect(

      `${target}?editar=1&resultado=${result}#editar`

    )

  }


  if (

    !['full', 'net'].includes(mode) ||

    (!agentId && mode !== 'full') ||

    (

      agentId !== '' &&

      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

        .test(agentId)

    ) ||

    !/^\d{1,11}(\.\d{1,2})?$/.test(gross) ||

    Number(gross) <= 0 ||

    Number(gross) > 10000000000 ||

    reason.length < 3 ||

    reason.length > 1000

  ) {

    fail('agente_invalido')

  }


  const { data, error } = await supabase.rpc(

    'fivip_correct_remittance_agent',

    {

      p_remittance_id: id,

      p_expected_updated_at: expectedUpdatedAt,

      p_agent_id: agentId || null,

      p_payment_mode: mode,

      p_gross_amount: gross,

      p_reason: reason,

    }

  )


  if (error || data?.success !== true) {

    if (error?.message.includes(

      'Actualiza la pantalla'

    )) {

      fail('desactualizada')

    }


    if (error?.message.includes(

      'Agente no disponible'

    )) {

      fail('agente_no_disponible')

    }


    if (error?.message.includes(

      'deben coincidir con el ingreso'

    )) {

      fail('agente_deposito')

    }


    if (error?.message.includes(

      'genera una perdida'

    )) {

      fail('perdida')

    }


    fail('agente_invalido')

  }


  revalidatePath(PATH)

  revalidatePath(target)

  revalidatePath('/agents')


  redirect(`${target}?resultado=agente_corregido`)

}



async function voidRemittance(

  id: string,

  expectedUpdatedAt: string,

  form: FormData

) {

  'use server'

  const supabase = await requireAdmin()

  const target = `${PATH}/gestion/${id}`

  const reason = String(
    form.get('reason') ?? ''
  ).trim()

  const confirmed =
    form.get('confirm_invalid_deposit') === 'yes'


  if (!confirmed) {

    redirect(
      `${target}?resultado=anulacion_confirmar#anular`
    )

  }


  if (reason.length < 5 || reason.length > 1000) {

    redirect(
      `${target}?resultado=anulacion_invalida#anular`
    )

  }


  const { data, error } = await supabase.rpc(

    'fivip_void_remittance',

    {

      p_remittance_id: id,

      p_expected_updated_at: expectedUpdatedAt,

      p_reason: reason,

      p_confirm_invalid_deposit: confirmed,

    }

  )


  if (error || data?.success !== true) {

    if (error?.message.includes(
      'Actualiza la pantalla'
    )) {

      redirect(
        `${target}?resultado=desactualizada`
      )

    }


    if (error?.message.includes(
      'ya fue anulada'
    )) {

      redirect(
        `${target}?resultado=ya_anulada`
      )

    }


    redirect(
      `${target}?resultado=anulacion_invalida#anular`
    )

  }


  revalidatePath(PATH)

  revalidatePath(target)

  revalidatePath('/empresa/remesas/nueva')

  revalidatePath('/bank-accounts/saldos')


  if (data.account_id) {

    revalidatePath(
      `/bank-accounts/saldos/${data.account_id}`
    )

  }


  redirect(

    `${target}?resultado=${
      data.requires_reconciliation

        ? 'anulacion_conciliar'

        : 'anulada'
    }`

  )

}



async function refundRemittance(

  id: string,

  expectedUpdatedAt: string,

  amount: string,

  form: FormData

) {

  'use server'

  const supabase = await requireAdmin()

  const target = `${PATH}/gestion/${id}`

  const reason = String(
    form.get('reason') ?? ''
  ).trim()

  const reference = String(
    form.get('refund_reference') ?? ''
  ).trim()

  const confirmed =
    form.get('confirm_refund') === 'yes'


  function fail(result: string): never {

    redirect(
      `${target}?resultado=${result}#devolver`
    )

  }


  if (!confirmed) {

    fail('devolucion_confirmar')

  }


  if (

    reason.length < 5 ||

    reason.length > 1000 ||

    reference.length > 150 ||

    (reference.length > 0 && reference.length < 3) ||

    !/^\d{1,15}(\.\d{1,8})?$/.test(amount) ||

    Number(amount) <= 0 ||

    Number(amount) > 100000000000000

  ) {

    fail('devolucion_invalida')

  }


  const { data, error } = await supabase.rpc(

    'fivip_refund_remittance',

    {

      p_remittance_id: id,

      p_expected_updated_at: expectedUpdatedAt,

      p_refunded_amount: amount,

      p_refund_reference: reference || null,

      p_reason: reason,

      p_confirm_refund: confirmed,

    }

  )


  if (error || data?.success !== true) {

    if (

      error?.code === '23505' ||

      error?.message.includes('ya fue devuelta')

    ) {

      fail('devolucion_duplicada')

    }


    if (error?.message.includes(
      'Actualiza la pantalla'
    )) {

      fail('desactualizada')

    }


    fail('devolucion_invalida')

  }


  revalidatePath(PATH)

  revalidatePath(target)

  revalidatePath('/empresa/remesas/nueva')

  revalidatePath('/bank-accounts/saldos')


  if (data.account_id) {

    revalidatePath(
      `/bank-accounts/saldos/${data.account_id}`
    )

  }


  redirect(

    `${target}?resultado=${
      data.requires_reconciliation

        ? 'devolucion_conciliar'

        : 'devuelta'
    }`

  )

}


export default async function ManagePage({




  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
   searchParams: Promise<{
    resultado?: string
    editar?: string
  }>
}) {

  const { id } = await params
  const { resultado, editar } = await searchParams

  const supabase = await requireAdmin()

  const [remittanceResult, eventsResult] =
    await Promise.all([

      supabase
        .from('fivip_remittances')
        .select('*')
        .eq('id', id)
        .eq('company_id', COMPANY_ID)
        .maybeSingle(),

      supabase
        .from('fivip_remittance_events')
        .select('id,action,previous_status,new_status,reason,created_at')
        .eq('company_id', COMPANY_ID)
        .eq('remittance_id', id)
        .order('created_at', { ascending: false }),

    ])

  if (remittanceResult.error || eventsResult.error) {
    throw new Error('No se pudo cargar la operacion')
  }

  const r = remittanceResult.data
  const events = eventsResult.data ?? []

  if (!r && !events.length) notFound()

  const pending =
    r?.registration_version === 2 &&
    r?.status === 'pending_payment' &&
    !r.payment_verified_at

  const canChangeAccount =
    r?.registration_version === 2 &&
    ['pending_payment', 'payment_verified']
      .includes(r.status)

  const canRemove =
    pending &&
    !r?.payment_reference &&
    !r?.completed_at &&
    Number(r?.requested_balance_amount) === 0

  const accountsResult =
    canChangeAccount && r?.destination_channel_id

      ? await supabase
          .from('fivip_remittance_accounts')
          .select('id,method_name,account_label')
          .eq('channel_id', r.destination_channel_id)
          .eq('active', true)
          .eq('send_enabled', true)
          .order('account_label')

      : { data: [], error: null }

  if (accountsResult.error) {
    throw new Error('No se pudieron cargar las cuentas')
  }

  const accounts = accountsResult.data ?? []


  const canCorrectDeposit =
    r?.registration_version === 2 &&
    r.status === 'payment_verified' &&
    Number(r.requested_balance_amount) === 0

  const receiveAccountsResult =
    canCorrectDeposit && r?.origin_channel_id

      ? await supabase
          .from('fivip_remittance_accounts')
          .select('id,method_name,account_label,active,receive_enabled')
          .eq('channel_id', r.origin_channel_id)
          .order('account_label')

      : { data: [], error: null }

  if (receiveAccountsResult.error) {

    throw new Error(
      'No se pudieron consultar las cuentas receptoras'
    )

  }

  const receiveAccounts =
    (receiveAccountsResult.data ?? []).filter(a =>

      a.id === r?.receive_account_id ||

      (a.active && a.receive_enabled)

    )

  const canComplete =
    r?.registration_version === 2 &&
    ['payment_verified', 'processing']
      .includes(r.status) &&
    Number(r.requested_balance_amount) === 0


  const canCorrectAgent =

    canCorrectDeposit &&

    r?.rate_type === 'standard'


  let correctionAgents: {

    id: string

    name: string

    pct: number

  }[] = []


  if (canCorrectAgent && r) {

    const [

      agentResult,

      ruleResult,

      publicationResult

    ] = await Promise.all([

      supabase

        .from('fivip_agents')

        .select('id,display_name')

        .eq('company_id', COMPANY_ID)

        .eq('status', 'active')

        .order('display_name'),

      supabase

        .from('fivip_agent_commission_rules')

        .select('agent_id,commission_pct')

        .eq('company_id', COMPANY_ID)

        .eq('channel_id', r.origin_channel_id),

      supabase

        .from('fivip_fx_publications')

        .select('agent_commission_pct')

        .eq('company_id', COMPANY_ID)

        .eq('id', r.publication_id)

        .single(),

    ])


    if (

      agentResult.error ||

      ruleResult.error ||

      publicationResult.error ||

      publicationResult.data?.agent_commission_pct == null

    ) {

      throw new Error(

        'No se pudieron cargar las comisiones de agentes'

      )

    }


    const rules = new Map<string, number>(

      (ruleResult.data ?? []).map(rule => [

        rule.agent_id,

        Number(rule.commission_pct),

      ])

    )


    correctionAgents =

      (agentResult.data ?? []).map(a => ({

        id: a.id,

        name: a.display_name,

        pct: a.id === r.agent_id

          ? Number(r.agent_commission_pct)

          : rules.get(a.id)

            ?? Number(
              publicationResult.data.agent_commission_pct
            ),

      })).filter(a =>

        Number.isFinite(a.pct)

        && a.pct >= 0

        && a.pct < 93

      )

  }


  const estimatedFee =

    Number(r?.quote_snapshot?.bank_fee_destination ?? 0)

  const sendBalanceResult =
    canComplete && r?.send_account_id
      ? await supabase
          .from('fivip_bank_account_balances')
          .select('id,balance,currency_code')
          .eq('company_id', COMPANY_ID)
          .eq('id', r.send_account_id)
          .maybeSingle()
      : { data: null, error: null }

  if (sendBalanceResult.error) {
    throw new Error('No se pudo consultar el saldo bancario')
  }

  const sendBalance = sendBalanceResult.data



 
 

  const messages: Record<string, string> = {

    devuelta: 'Devolucion contabilizada correctamente. La remesa fue cancelada.',

    devolucion_conciliar: 'Devolucion registrada. La cuenta bancaria quedo en negativo y requiere conciliacion.',

    devolucion_invalida: 'Revisa los datos y el estado de la remesa.',

    devolucion_confirmar: 'Debes confirmar que realizaste la devolucion bancaria.',

    devolucion_duplicada: 'Esta devolucion o referencia ya fue registrada.',


    anulada: 'Remesa anulada correctamente. El ingreso incorrecto fue revertido.',

    anulacion_conciliar: 'Remesa anulada. La cuenta receptora quedo en negativo y requiere conciliacion.',

    anulacion_invalida: 'No se pudo anular la remesa. Revisa el motivo y el estado de la operacion.',

    anulacion_confirmar: 'Debes confirmar que el ingreso es duplicado o inexistente.',

    ya_anulada: 'Esta remesa ya fue anulada.',


    agente_corregido: 'Agente y comision actualizados. El ingreso bancario permanece intacto.',

    agente_invalido: 'Revisa el agente, la modalidad de pago y el monto bruto.',

    agente_no_disponible: 'El agente seleccionado no esta disponible.',

    agente_deposito: 'El monto bruto y la comision no coinciden con el dinero recibido.',

    ingreso_corregido: 'Ingreso corregido correctamente. Los saldos bancarios y el envio fueron actualizados.',

    correccion_conciliar: 'Correccion guardada. Una cuenta bancaria quedo en negativo y requiere conciliacion.',

    deposito_invalido: 'Revisa los importes, la cuenta receptora y el motivo de la correccion.',

    deposito_inconsistente: 'El monto recibido no coincide con la modalidad de pago de la remesa.',

    banco_invalido: 'La cuenta seleccionada no admite esta correccion.',

    referencia_duplicada: 'La referencia bancaria ya existe en la cuenta receptora seleccionada.',


    corregida: 'Remesa corregida correctamente. El ingreso bancario no fue modificado.',

    correccion_invalida: 'Revisa la tasa, el gasto bancario y los datos de la correccion.',

    perdida: 'La tasa o el gasto indicado genera una perdida. Revisa los importes.',

    desactualizada: 'La remesa cambio. Revisa los datos actualizados antes de continuar.',


    completada: 'Remesa completada y salida bancaria contabilizada.',

    conciliar: 'Remesa completada correctamente. El banco quedo en negativo y requiere conciliacion.',

    cuenta_cambiada: 'La cuenta de salida cambio. Revisa los datos antes de completar.',

    gasto_invalido: 'Revisa el gasto bancario y la referencia de envio.',

    ingreso_pendiente: 'El ingreso de esta remesa todavia no esta contabilizado.',

    guardado: 'Operacion actualizada correctamente.',
    duplicado: 'Esta referencia bancaria ya fue utilizada.',
    monto: 'El importe recibido no coincide con el deposito requerido.',
    confirmar: 'Ingresa el importe y confirma la revision bancaria.',
    error: 'No se pudo realizar la accion. Revisa los datos y el estado de la remesa.',
  }

  return (

    <div className="space-y-6">

      <header>

        <a href={PATH}
          className="text-sm font-bold text-[#D4AF37]">
          ← VOLVER AL HISTORIAL
        </a>

        <h1 className="mt-4 text-2xl font-bold">
          Gestionar operacion
        </h1>

        <p className="mt-2 break-all text-xs text-zinc-400">
          ID: {id}
        </p>

      </header>

      {resultado && messages[resultado] && (

      
      
     
        <div role="status"
          className={`rounded-xl border p-4 ${

            [
              'guardado',
              'corregida',
              'ingreso_corregido',
              'agente_corregido',
              'completada',
              'anulada',
              'devuelta',
            ].includes(resultado)

              ? 'border-green-700 text-green-400'

              : [
                  'conciliar',
                  'correccion_conciliar',
                  'anulacion_conciliar',
                  'devolucion_conciliar',
                ].includes(resultado)

                ? 'border-amber-700 text-amber-400'

                : 'border-red-700 text-red-400'

          }`}>



          {messages[resultado]}

        </div>

      )}

      {r ? (

        <>

          <section className={panel}>

            <p className="text-sm font-bold text-[#D4AF37]">

              {r.country_code} - {r.currency_code}
              {' → '}
              {r.destination_country_code ?? 'VE'}
              {' - '}
              {r.destination_currency_code ?? 'VES'}

            </p>

            <h2 className="text-xl font-bold">

                         {r.refunded_at
                ? 'Devuelta'
                : r.voided_at
                  ? 'Anulada'
                  : labels[r.status] ?? r.status}
            </h2>

            <div className="grid grid-cols-2 gap-3">

              <div className="rounded-xl bg-[#242424] p-4">

                <p className="text-xs text-zinc-400">
                                 {r.refunded_at
                    ? 'Ingreso original devuelto'
                    : r.voided_at
                      ? 'Ingreso original revertido'
                      : 'Deposito requerido'}
                </p>

                <p className="mt-2 break-words text-xl font-bold text-[#D4AF37]">
                  {r.expected_deposit} {r.currency_code}
                </p>

              </div>

              <div className="rounded-xl bg-[#242424] p-4">

                <p className="text-xs text-zinc-400">
                           {r.refunded_at || r.voided_at
                    ? 'Envio cancelado'
                    : 'Beneficiario recibe'}
                </p>

                <p className="mt-2 break-words text-xl font-bold text-green-400">

                  {r.destination_amount ?? r.amount_ves}
                  {' '}
                  {r.destination_currency_code ?? 'VES'}

                </p>

              </div>

            </div>

            <p className="text-sm text-zinc-400">

                          Referencia de recepcion: {
                r.payment_reference ?? 'Sin referencia'
              }
            </p>

          </section>

        
          {r.registration_version === 2 &&
            r.status === 'payment_verified' &&
            Number(r.requested_balance_amount) === 0 && (

            <details
              id="editar"
              open={editar === '1' ? true : undefined}
              className={panel}
            >

              <summary className="cursor-pointer font-bold text-[#D4AF37]">

                ✎ EDITAR REMESA

              </summary>

              <div className="grid grid-cols-2 gap-3">

                <div className="rounded-xl bg-[#242424] p-3">

                  <p className="text-xs text-zinc-400">
                    Dinero recibido
                  </p>

                  <p className="mt-1 font-bold text-green-400">
                    {money(r.verified_deposit_amount)}
                    {' '}{r.currency_code}
                  </p>

                </div>

                <div className="rounded-xl bg-[#242424] p-3">

                  <p className="text-xs text-zinc-400">
                    Envio actual
                  </p>

                  <p className="mt-1 font-bold text-[#D4AF37]">
                    {money(r.destination_amount)}
                    {' '}{r.destination_currency_code}
                  </p>

                </div>

              </div>

              <form
                action={correctRemittance.bind(
                  null, id, r.updated_at
                )}
                className="space-y-4"
              >

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">

                  <label className="block space-y-2">

                    <span className="text-sm font-bold">
                      Tasa comercial
                    </span>

                    <input
                      name="rate"
                      type="number"
                      min="0.00000001"
                      max="100000000000"
                      step="any"
                      defaultValue={
                        r.quote_snapshot?.manual_rate
                          ?? r.quoted_rate
                      }
                      required
                      className={field}
                    />

                  </label>

                  <label className="block space-y-2">

                    <span className="text-sm font-bold">
                      Gasto bancario estimado
                      ({r.destination_currency_code})
                    </span>

                    <input
                      name="bank_fee"
                      type="number"
                      min="0"
                      max="10000000000"
                      step="any"
                      defaultValue={estimatedFee}
                      required
                      className={field}
                    />

                  </label>

                </div>

                <label className="block space-y-2">

                  <span className="text-sm font-bold">
                    Datos del beneficiario
                  </span>

                  <textarea
                    name="beneficiary_details"
                    defaultValue={r.beneficiary_details ?? ''}
                    required
                    minLength={5}
                    maxLength={3000}
                    rows={5}
                    className={field}
                  />

                </label>

                <label className="block space-y-2">

                  <span className="text-sm font-bold">
                    Motivo de la correccion
                  </span>

                  <input
                    name="reason"
                    placeholder="Ejemplo: tasa registrada incorrectamente"
                    minLength={3}
                    maxLength={1000}
                    required
                    className={field}
                  />

                </label>

                <div className="rounded-xl border border-green-700/50 p-3 text-sm text-green-400">

                  El dinero recibido permanecera intacto.
                  Se recalculara el envio y la rentabilidad
                  conservando las referencias originales.

                </div>

                <p className="text-xs text-zinc-400">
                  Si modificas la tasa, revisa tambien
                  el gasto bancario estimado.
                  La correccion no recalcula ese gasto
                  automaticamente.
                </p>

                <SubmitButton
                  label="GUARDAR CORRECCION"
                  pendingLabel="Recalculando..."
                  className="w-full rounded-xl bg-[#D4AF37] p-4 font-bold text-black"
                />

              </form>

              <details className="space-y-4 rounded-xl border border-[#D4AF37]/30 bg-[#101010] p-4">

                <summary className="cursor-pointer font-bold text-[#D4AF37]">

                  CORREGIR MONTO O BANCO RECEPTOR

                </summary>

                <form
                  action={correctDeposit.bind(
                    null,
                    id,
                    r.updated_at,
                    r.payment_mode
                  )}
                  className="space-y-4"
                >

                  <div className="rounded-xl bg-[#242424] p-3">

                    <p className="text-xs text-zinc-400">
                      Ingreso contabilizado actualmente
                    </p>

                    <p className="mt-1 text-xl font-bold text-green-400">

                      {money(r.verified_deposit_amount)}
                      {' '}
                      {r.currency_code}

                    </p>

                    <p className="mt-2 text-xs text-zinc-400">

                      {r.receive_account_snapshot?.account_label}

                    </p>

                  </div>

                  {r.payment_mode === 'net' && (

                    <label className="block space-y-2">

                      <span className="text-sm font-bold">
                        Monto bruto de la remesa
                        ({r.currency_code})
                      </span>

                      <input
                        name="gross_amount"
                        type="number"
                        min="0.01"
                        max="10000000000"
                        step={
                          ['CLP', 'COP'].includes(r.currency_code)
                            ? '1' : '0.01'
                        }
                        defaultValue={r.gross_amount}
                        required
                        className={field}
                      />

                    </label>

                  )}

                  <label className="block space-y-2">

                    <span className="text-sm font-bold">
                      Monto realmente recibido
                      ({r.currency_code})
                    </span>

                    <input
                      name="received_amount"
                      type="number"
                      min="0.01"
                      max="10000000000"
                      step={
                        ['CLP', 'COP'].includes(r.currency_code)
                          ? '1' : '0.01'
                      }
                      defaultValue={r.verified_deposit_amount}
                      required
                      className={field}
                    />

                  </label>

                  {r.payment_mode === 'net' && (

                    <p className="text-xs text-zinc-400">

                      Modalidad de pago neto.
                      El deposito debe coincidir con
                      el monto bruto menos la comision
                      del agente del {r.agent_commission_pct}%.

                    </p>

                  )}

                  <label className="block space-y-2">

                    <span className="text-sm font-bold">
                      Cuenta donde recibiste el dinero
                    </span>

                    <select
                      name="receive_account_id"
                      defaultValue={r.receive_account_id ?? ''}
                      required
                      className={field}
                    >

                      <option value="">
                        Seleccionar cuenta
                      </option>

                      {receiveAccounts.map(a => (

                        <option
                          key={a.id}
                          value={a.id}
                        >

                          {a.method_name} - {a.account_label}

                          {!a.active || !a.receive_enabled
                            ? ' (Inactiva)'
                            : ''}

                        </option>

                      ))}

                    </select>

                  </label>

                  <label className="block space-y-2">

                    <span className="text-sm font-bold">

                      Gasto bancario estimado
                      ({r.destination_currency_code})

                    </span>

                    <input
                      name="bank_fee"
                      type="number"
                      min="0"
                      max="10000000000"
                      step={
                        ['CLP', 'COP'].includes(
                          r.destination_currency_code
                        )
                          ? '1' : '0.01'
                      }
                      defaultValue={estimatedFee}
                      required
                      className={field}
                    />

                  </label>

                  <label className="block space-y-2">

                    <span className="text-sm font-bold">
                      Motivo de la correccion
                    </span>

                    <textarea
                      name="reason"
                      placeholder="Ejemplo: registre 150 soles pero recibi 200"
                      minLength={3}
                      maxLength={1000}
                      rows={2}
                      required
                      className={field}
                    />

                  </label>

                  <div className="rounded-xl border border-amber-700/50 p-3 text-xs text-amber-400">

                    <p className="font-bold">
                      IMPORTANTE
                    </p>

                    <p className="mt-2">

                      Si corriges el importe, se ajustara
                      solamente la diferencia bancaria.

                    </p>

                    <p className="mt-2">

                      Si cambias de cuenta, el ingreso
                      contabilizado se reasignara al banco correcto.

                    </p>

                    <p className="mt-2">

                      Esta accion no transfiere dinero
                      ni realiza devoluciones bancarias.

                    </p>

                  </div>

                  <SubmitButton
                    label="GUARDAR CORRECCION DE INGRESO"
                    pendingLabel="Ajustando contabilidad..."
                    disabled={!receiveAccounts.length}
                    className="w-full rounded-xl bg-[#D4AF37] p-4 font-bold text-black"
                  />

                </form>

              </details>

              {canCorrectAgent && (

                <details className="space-y-4 rounded-xl border border-[#D4AF37]/30 bg-[#101010] p-4">

                  <summary className="cursor-pointer font-bold text-[#D4AF37]">

                    CORREGIR AGENTE O MODALIDAD DE PAGO

                  </summary>

                  <RemittanceAgentEditor

                    key={`${r.id}:${r.updated_at}`}

                    agents={correctionAgents}

                    currentAgentId={r.agent_id ?? ''}

                    currentPaymentMode={r.payment_mode}

                    currentGross={Number(r.gross_amount)}

                    currentPayout={Number(r.destination_amount)}

                    received={Number(r.verified_deposit_amount)}

                    rate={Number(

                      r.quote_snapshot?.manual_rate

                      ?? (

                        r.quote_snapshot?.uses_published_rate

                          ? r.quote_snapshot?.published_rate

                          : null

                      )

                      ?? r.quoted_rate

                    )}

                    baseRate={

                      Number(
                        r.quote_snapshot?.destination_reference_usdt
                      )

                      /

                      Number(
                        r.quote_snapshot?.origin_reference_usdt
                      )

                    }

                    bankFee={estimatedFee}

                    originCurrency={r.currency_code}

                    destinationCurrency={r.destination_currency_code}

                    action={correctAgent.bind(

                      null,

                      id,

                      r.updated_at

                    )}

                  />

                </details>

              )}

            </details>

          )}

                 {Number(r.correction_revision ?? 0) > 0 &&
            r.status !== 'cancelled' && (

            <section className={panel}>

              <p className="font-bold text-[#D4AF37]">
                REMESA CORREGIDA
              </p>

              <p className="text-sm text-zinc-400">
                Revisiones: {r.correction_revision}
              </p>

              <div className="grid grid-cols-2 gap-3">

                <div className="rounded-xl bg-[#242424] p-3">

                  <p className="text-xs text-zinc-400">
                    Tasa actual
                  </p>

                  <p className="mt-1 font-bold">
                    {r.quote_snapshot?.manual_rate
                      ?? r.quoted_rate}
                  </p>

                </div>

                <div className="rounded-xl bg-[#242424] p-3">

                  <p className="text-xs text-zinc-400">
                    Ganancia estimada
                  </p>

                  <p className="mt-1 font-bold text-green-400">
                    {money(r.quote_snapshot?.net_profit)}
                    {' '}{r.currency_code}
                  </p>

                  <p className="text-xs text-zinc-400">
                    {Number(
                      r.quote_snapshot?.net_profit_pct
                        ?? 0
                    ).toFixed(2)}%
                  </p>

                </div>

              </div>

              {r.quote_snapshot?.target_met === false && (

                <p className="text-sm text-amber-400">
                  Rentabilidad inferior al objetivo comercial.
                </p>

              )}

            </section>

          )}

          {canComplete && (

            <section className="space-y-4 rounded-2xl border border-[#D4AF37]/50 bg-[#181818] p-5">

              <h2 className="text-xl font-bold text-[#D4AF37]">
                COMPLETAR REMESA
              </h2>

              <div className="rounded-xl bg-[#242424] p-4">

                <p className="text-xs text-zinc-400">
                  CUENTA DE SALIDA
                </p>

                <p className="mt-2 font-bold">
                  {r.send_account_snapshot?.account_label
                    ?? 'Sin cuenta asignada'}
                </p>

                <p className="mt-1 text-xs text-zinc-400">
                  {r.send_account_snapshot?.method_name}
                </p>

                {sendBalance && (

                  <p className={`mt-3 text-lg font-bold ${
                    Number(sendBalance.balance) < 0
                      ? 'text-red-400'
                      : 'text-green-400'
                  }`}>

                    Saldo: {
                      money(sendBalance.balance)
                    } {r.destination_currency_code}

                  </p>

                )}

              </div>

              <div className="rounded-xl bg-[#101010] p-4">

                <p className="mb-2 text-sm font-bold text-[#D4AF37]">
                  DATOS DEL BENEFICIARIO
                </p>

                <p className="whitespace-pre-wrap break-words text-sm">
                  {r.beneficiary_details}
                </p>

                <p className="mt-3 text-xs text-zinc-400">
                  Metodo: {r.destination_method}
                </p>

              </div>

              <div className="rounded-xl bg-[#242424] p-4">

                <p className="text-xs text-zinc-400">
                  IMPORTE A TRANSFERIR
                </p>

                <p className="mt-2 break-words text-3xl font-bold text-[#D4AF37]">

                  {money(r.destination_amount)}
                  {' '}
                  {r.destination_currency_code}

                </p>

              </div>

              {sendBalance &&
                Number(sendBalance.balance) <
                  Number(r.destination_amount) +
                  estimatedFee && (

                <div className="rounded-xl border border-amber-700 p-4 text-sm text-amber-400">

                  <p className="font-bold">
                    ⚠ SALDO CONTABLE INSUFICIENTE
                  </p>

                  <p className="mt-2">
                    Con el gasto estimado,
                    la cuenta quedara en negativo.
                    Puedes registrar la transferencia
                    realizada y conciliar posteriormente.
                  </p>

                </div>

              )}

              <form
                action={completeRemittance.bind(
                             null, id, r.send_account_id, r.updated_at
                )}
                className="space-y-4"
              >

                <label className="block space-y-2">

                  <span className="text-sm font-bold">
                    Gasto bancario real
                    ({r.destination_currency_code})
                  </span>

                  <input
                    name="bank_fee"
                    type="number"
                    min="0"
                    max="100000000000000"
                    step="0.00000001"
                    defaultValue={estimatedFee}
                    required
                    className={field}
                  />

                </label>

                <p className="text-xs text-zinc-400">

                  Gasto estimado: {
                    money(estimatedFee)
                  } {r.destination_currency_code}.

                  Puedes modificarlo o colocar 0
                  si no hubo comision bancaria.

                </p>

                <label className="block space-y-2">

                  <span className="text-sm font-bold">
                    Referencia de envio (opcional)
                  </span>

                  <input
                    name="payout_reference"
                    minLength={3}
                    maxLength={150}
                    placeholder="Numero de transferencia"
                    className={field}
                  />

                </label>

                <p className="text-xs text-zinc-400">
                  Completa la remesa solamente despues
                  de realizar la transferencia al beneficiario.
                  El sistema registrara la salida contable.
                  No realiza transferencias bancarias.
                </p>

                <SubmitButton
                  label="COMPLETAR REMESA"
                  pendingLabel="Contabilizando..."
                  disabled={!r.send_account_id}
                  className="w-full rounded-xl bg-[#D4AF37] p-4 font-bold text-black"
                />

              </form>

            </section>

          )}

          {canCorrectDeposit && !r.voided_at && (

            <section
              id="anular"
              className="space-y-4 rounded-2xl border border-red-900 bg-[#181818] p-5"
            >

              <h2 className="text-xl font-bold text-red-400">

                ANULAR REGISTRO INCORRECTO

              </h2>

              <p className="text-sm text-zinc-400">

                Utiliza esta opcion solamente si el ingreso
                registrado es duplicado o nunca fue recibido.

              </p>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">

                <div className="rounded-xl bg-[#242424] p-4">

                  <p className="text-xs text-zinc-400">

                    Ingreso contabilizado

                  </p>

                  <p className="mt-2 text-xl font-bold">

                    {money(r.verified_deposit_amount)}
                    {' '}{r.currency_code}

                  </p>

                  <p className="mt-2 text-xs text-zinc-400">

                    {r.receive_account_snapshot?.account_label}

                  </p>

                </div>

                <div className="rounded-xl bg-[#242424] p-4">

                  <p className="text-xs text-zinc-400">

                    Reversion bancaria

                  </p>

                  <p className="mt-2 text-xl font-bold text-red-400">

                    -{money(r.verified_deposit_amount)}
                    {' '}{r.currency_code}

                  </p>

                </div>

              </div>

              <form
                action={voidRemittance.bind(
                  null,
                  id,
                  r.updated_at
                )}
                className="space-y-4"
              >

                <label className="block space-y-2">

                  <span className="text-sm font-bold">

                    Motivo de la anulacion

                  </span>

                  <textarea
                    name="reason"
                    placeholder="Ejemplo: registre dos veces el mismo ingreso"
                    minLength={5}
                    maxLength={1000}
                    required
                    rows={3}
                    className={field}
                  />

                </label>

                <label className="flex items-start gap-3 rounded-xl border border-red-900 p-4 text-sm">

                  <input
                    type="checkbox"
                    name="confirm_invalid_deposit"
                    value="yes"
                    required
                    className="mt-1 h-5 w-5 accent-red-600"
                  />

                  <span>

                    Confirmo que el ingreso registrado
                    es duplicado o inexistente y que
                    no se realizo el envio al beneficiario.

                  </span>

                </label>

                <p className="text-xs text-amber-400">

                  Si recibiste el dinero realmente,
                  utiliza el editor para corregir la operacion.
                  Si corresponde devolverlo al cliente,
                  no utilices esta anulacion.

                </p>

                <SubmitButton

                  label="ANULAR REMESA"

                  pendingLabel="Revirtiendo registro..."

                  className="w-full rounded-xl bg-red-800 p-4 font-bold text-white"

                />

              </form>

            </section>

          )}

          {canCorrectDeposit &&
            !r.voided_at &&
            !r.refunded_at && (

            <details
              id="devolver"
              className="space-y-4 rounded-2xl border border-amber-800 bg-[#181818] p-5"
            >

              <summary className="cursor-pointer font-bold text-amber-400">

                CANCELAR Y DEVOLVER DINERO

              </summary>

              <div className="rounded-xl bg-[#242424] p-4">

                <p className="text-xs text-zinc-400">
                  Importe completo a devolver
                </p>

                <p className="mt-2 text-3xl font-bold text-amber-400">

                  {money(r.verified_deposit_amount)}
                  {' '}{r.currency_code}

                </p>

                <p className="mt-2 text-xs text-zinc-400">

                  Cuenta: {
                    r.receive_account_snapshot?.account_label
                  }

                </p>

              </div>

              <form
                action={refundRemittance.bind(
                  null,
                  id,
                  r.updated_at,
                  String(r.verified_deposit_amount)
                )}
                className="space-y-4"
              >

                <label className="block space-y-2">

                  <span className="text-sm font-bold">
                    Referencia de devolucion (opcional)
                  </span>

                  <input
                    name="refund_reference"
                    minLength={3}
                    maxLength={150}
                    placeholder="Referencia bancaria"
                    className={field}
                  />

                </label>

                <label className="block space-y-2">

                  <span className="text-sm font-bold">
                    Motivo de la devolucion
                  </span>

                  <textarea
                    name="reason"
                    minLength={5}
                    maxLength={1000}
                    required
                    rows={2}
                    placeholder="Ejemplo: el cliente cancelo el envio"
                    className={field}
                  />

                </label>

                <label className="flex items-start gap-3 rounded-xl border border-amber-800 p-4 text-sm">

                  <input
                    type="checkbox"
                    name="confirm_refund"
                    value="yes"
                    required
                    className="mt-1 h-5 w-5 accent-amber-500"
                  />

                  <span>

                    Confirmo que devolvi todo el dinero
                    recibido desde la cuenta receptora
                    y que no realice el envio al beneficiario.

                  </span>

                </label>

                <p className="text-xs text-amber-400">

                  El sistema contabilizara la devolucion.
                  No realiza transferencias bancarias.
                  La operacion quedara cancelada, sin
                  ganancias ni comisiones por liquidar.

                </p>

                <SubmitButton

                  label="REGISTRAR DEVOLUCION"

                  pendingLabel="Contabilizando devolucion..."

                  className="w-full rounded-xl bg-amber-600 p-4 font-bold text-black"

                />

              </form>

            </details>

          )}

          {r.refunded_at && (

            <section className="space-y-3 rounded-2xl border border-amber-800 bg-[#181818] p-5">

              <h2 className="text-xl font-bold text-amber-400">

                REMESA DEVUELTA

              </h2>

              <p className="text-sm">
                Importe devuelto:
              </p>

              <p className="text-3xl font-bold text-amber-400">

                {money(r.refunded_amount)}
                {' '}{r.currency_code}

              </p>

              <p className="text-sm">
                Referencia: {
                  r.refund_reference ?? 'Sin referencia'
                }
              </p>

              <p className="text-sm">

                Motivo: {
                  events.find(
                    e => e.action === 'refund_payment'
                  )?.reason ?? 'Consultar auditoria'
                }

              </p>

              <p className="text-xs text-zinc-400">

                Fecha: {
                  new Date(r.refunded_at).toLocaleString(
                    'es-PE',
                    { timeZone: 'America/Lima' }
                  )
                }

              </p>

              <p className="text-sm text-green-400">

                Ingreso neto de esta remesa: 0 {r.currency_code}

              </p>

              <a
                href={PATH}
                className="block rounded-xl border border-[#D4AF37]/50 p-3 text-center font-bold text-[#D4AF37]"
              >

                VOLVER AL HISTORIAL

              </a>

            </section>

          )}

          {r.voided_at && (

            <section className="space-y-3 rounded-2xl border border-red-900 bg-[#181818] p-5">

              <h2 className="text-xl font-bold text-red-400">

                REMESA ANULADA

              </h2>

              <p className="text-sm">

                Ingreso revertido: {
                  money(r.verified_deposit_amount)
                } {r.currency_code}

              </p>

              <p className="text-sm text-green-400">

                Ingreso valido de esta remesa: 0 {r.currency_code}

              </p>

              <p className="text-sm">

                Motivo: {r.void_reason}

              </p>

              <p className="text-xs text-zinc-400">

                Fecha: {
                  new Date(r.voided_at).toLocaleString(
                    'es-PE',
                    { timeZone: 'America/Lima' }
                  )
                }

              </p>

              <p className="text-xs text-zinc-400">

                Se conserva el historial contable.
                No se realizo ninguna devolucion bancaria.

              </p>

              <a
                href={PATH}
                className="block rounded-xl border border-[#D4AF37]/50 p-3 text-center font-bold text-[#D4AF37]"
              >

                VOLVER AL HISTORIAL

              </a>

            </section>

          )}

          {r.status === 'completed' && (

            <section className="space-y-3 rounded-2xl border border-green-700 bg-[#181818] p-5">

              <h2 className="text-xl font-bold text-green-400">
                ✓ REMESA COMPLETADA
              </h2>

              <p>
                Transferencia: {
                  money(r.destination_amount)
                } {r.destination_currency_code}
              </p>

              <p>
                Gasto bancario real: {
                  r.actual_bank_fee_destination == null
                    ? 'No disponible'
                    : money(r.actual_bank_fee_destination)
                } {r.destination_currency_code}
              </p>

              <p className="text-sm text-zinc-400">
                Referencia de envio: {
                  r.payout_reference ?? 'Sin referencia'
                }
              </p>

              {r.completed_at && (
                <p className="text-xs text-zinc-400">

                  Completada: {
                    new Date(r.completed_at)
                      .toLocaleString('es-PE', {
                        timeZone: 'America/Lima',
                      })
                  }

                </p>
              )}

              {r.registration_version === 2 &&
                r.completed_at && (

                <a
                  href={`${PATH}/comprobante/${id}`}
                  className="block rounded-xl bg-[#D4AF37] p-4 text-center font-bold text-black"
                >

                  GENERAR COMPROBANTE DE ENVIO

                </a>

              )}

              <a
                href="/bank-accounts/saldos"
                className="block rounded-xl border border-[#D4AF37]/50 p-3 text-center font-bold text-[#D4AF37]"
              >
                VER SALDOS BANCARIOS
              </a>

            </section>

          )}

          <div className="grid items-start gap-4 lg:grid-cols-2">

            {pending && (

              <section className={panel}>

                <h2 className="font-bold text-[#D4AF37]">
                  Editar beneficiario
                </h2>

                <form
                  action={manageRemittance.bind(
                    null, id, 'edit_details'
                  )}
                  className="space-y-3"
                >

                  <textarea
                    name="beneficiary_details"
                    aria-label="Datos del beneficiario"
                    defaultValue={r.beneficiary_details ?? ''}
                    required
                    minLength={5}
                    maxLength={3000}
                    rows={5}
                    className={field}
                  />

                  <input
                    name="reason"
                    placeholder="Motivo del cambio"
                    maxLength={1000}
                    className={field}
                  />

                  <SubmitButton
                    label="GUARDAR BENEFICIARIO"
                    pendingLabel="Guardando..."
                    className="w-full rounded-xl bg-[#D4AF37] p-3 font-bold text-black"
                  />

                </form>

              </section>

            )}

            {canChangeAccount && (

              <section className={panel}>

                <h2 className="font-bold text-[#D4AF37]">
                  Cambiar cuenta de salida
                </h2>

                <form
                  action={manageRemittance.bind(
                    null, id, 'change_send_account'
                  )}
                  className="space-y-3"
                >

                  <select
                    name="send_account_id"
                    aria-label="Cuenta de salida"
                    defaultValue={
                      accounts.some(a => a.id === r.send_account_id)
                        ? r.send_account_id
                        : ''
                    }
                    required
                    className={field}
                  >

                    <option value="">
                      Seleccionar cuenta
                    </option>

                    {accounts.map(a => (

                      <option key={a.id} value={a.id}>
                        {a.method_name} - {a.account_label}
                      </option>

                    ))}

                  </select>

                  <input
                    name="reason"
                    placeholder="Motivo del cambio"
                    maxLength={1000}
                    className={field}
                  />

                  <p className="text-xs text-zinc-400">
                    Utiliza otra cuenta solamente si
                    conserva los costos acordados.
                  </p>

                  <SubmitButton
                    label="CAMBIAR CUENTA"
                    pendingLabel="Actualizando..."
                    disabled={!accounts.length}
                    className="w-full rounded-xl border border-[#D4AF37]/50 p-3 font-bold text-[#D4AF37]"
                  />

                </form>

              </section>

            )}

            {pending && (

              <section className={panel}>

                <h2 className="font-bold text-green-400">
                  Verificar deposito
                </h2>

                <form
                  action={manageRemittance.bind(
                    null, id, 'verify_payment'
                  )}
                  className="space-y-3"
                >

                  <p className="text-sm text-zinc-400">

                    Cuenta de recepcion: {
                      r.receive_account_snapshot?.account_label
                      ?? 'No disponible'
                    }

                  </p>

                  <label className="block space-y-2">

                    <span className="text-sm">
                      Importe realmente recibido
                      ({r.currency_code})
                    </span>

                    <input
                      name="paid_amount"
                      type="number"
                      min="0.00000001"
                      step="any"
                      required
                      className={field}
                    />

                  </label>

                  <input
                    name="payment_reference"
                                      placeholder="Referencia bancaria (opcional)"
                    minLength={3}
                    maxLength={150}
                    className={field}
                  />

                  <label className="flex items-start gap-3 text-sm">

                    <input
                      name="payment_confirmed"
                      type="checkbox"
                      required
                      className="mt-1 accent-green-500"
                    />

                    Confirmo que revise el abono
                    directamente en la cuenta bancaria.

                  </label>

                  <SubmitButton
                    label="CONFIRMAR DEPOSITO"
                    pendingLabel="Verificando..."
                    className="w-full rounded-xl bg-green-600 p-3 font-bold text-white"
                  />

                </form>

              </section>

            )}

            {canRemove && (

              <section className={panel}>

                <h2 className="font-bold text-red-400">
                  Cancelar o eliminar
                </h2>

                {['cancel', 'delete'].map(action => (

                  <details
                    key={action}
                    className="rounded-xl border border-zinc-700 p-3"
                  >

                    <summary className="cursor-pointer font-bold text-sm">

                      {action === 'cancel'
                        ? 'Cancelar remesa'
                        : 'Eliminar definitivamente'}

                    </summary>

                    <form
                      action={manageRemittance.bind(
                        null, id, action
                      )}
                      className="mt-4 space-y-3"
                    >

                      <textarea
                        name="reason"
                        placeholder="Motivo obligatorio"
                        required
                        minLength={5}
                        maxLength={1000}
                        rows={2}
                        className={field}
                      />

                      <label className="flex items-start gap-3 text-sm">

                        <input
                          type="checkbox"
                          name="no_deposit_confirmed"
                          required
                          className="mt-1 accent-red-500"
                        />

                        Confirmo que no se ha recibido
                        dinero ni realizado transferencias
                        relacionadas con esta operacion.

                      </label>

                      <SubmitButton
                        label={
                          action === 'cancel'
                            ? 'CONFIRMAR CANCELACION'
                            : 'CONFIRMAR ELIMINACION'
                        }
                        pendingLabel="Procesando..."
                        className="w-full rounded-xl border border-red-700 p-3 font-bold text-red-400"
                      />

                    </form>

                  </details>

                ))}

              </section>

            )}

          </div>

        </>

      ) : (

        <section className={panel}>
          <h2 className="font-bold text-red-400">
            Remesa eliminada
          </h2>
          <p className="text-sm text-zinc-400">
            Se conserva su registro de auditoria.
          </p>
        </section>

      )}

      <section className={panel}>

        <h2 className="font-bold text-[#D4AF37]">
          Historial de modificaciones
        </h2>

        {!events.length && (

          <p className="text-sm text-zinc-400">
            No hay modificaciones registradas.
          </p>

        )}

        {events.map(event => (

          <div
            key={event.id}
            className="space-y-2 rounded-xl bg-[#242424] p-4"
          >

            <p className="font-bold">

              {labels[event.action] ?? event.action}

            </p>

            <p className="text-xs text-zinc-400">

              {new Date(event.created_at)
                .toLocaleString('es-PE', {
                  timeZone: 'America/Lima',
                })}

            </p>

            <p className="text-xs">

              {labels[event.previous_status]
                ?? event.previous_status}

              {' → '}

              {labels[event.new_status]
                ?? event.new_status}

            </p>

            {event.reason && (

              <p className="whitespace-pre-wrap break-words text-sm">
                Motivo: {event.reason}
              </p>

            )}

          </div>

        ))}

      </section>

    </div>

  )
}
