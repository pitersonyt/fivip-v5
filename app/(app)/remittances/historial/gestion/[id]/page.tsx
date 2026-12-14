
import { redirect, notFound } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { SubmitButton } from '@/components/ui/submit-button'

const COMPANY_ID =
  '4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'

const PATH = '/remittances/historial'

const field =
  'w-full rounded-xl border border-zinc-700 bg-[#101010] p-3 text-white'

const panel =
  'space-y-4 rounded-2xl border border-zinc-800 bg-[#181818] p-5'

const labels: Record<string, string> = {
  pending_payment: 'Pendiente de pago',
  payment_verified: 'Pago verificado',
  processing: 'Procesando',
  completed: 'Completada',
  cancelled: 'Cancelada',
  deleted: 'Eliminada',
  edit_details: 'Beneficiario editado',
  change_send_account: 'Cuenta de salida modificada',
  verify_payment: 'Deposito verificado',
  cancel: 'Remesa cancelada',
  delete: 'Remesa eliminada',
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
    'fivip_is_super_admin'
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

export default async function ManagePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ resultado?: string }>
}) {

  const { id } = await params
  const { resultado } = await searchParams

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

  const messages: Record<string, string> = {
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
            resultado === 'guardado'
              ? 'border-green-700 text-green-400'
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

              {labels[r.status] ?? r.status}

            </h2>

            <div className="grid grid-cols-2 gap-3">

              <div className="rounded-xl bg-[#242424] p-4">

                <p className="text-xs text-zinc-400">
                  Deposito requerido
                </p>

                <p className="mt-2 break-words text-xl font-bold text-[#D4AF37]">
                  {r.expected_deposit} {r.currency_code}
                </p>

              </div>

              <div className="rounded-xl bg-[#242424] p-4">

                <p className="text-xs text-zinc-400">
                  Beneficiario recibe
                </p>

                <p className="mt-2 break-words text-xl font-bold text-green-400">

                  {r.destination_amount ?? r.amount_ves}
                  {' '}
                  {r.destination_currency_code ?? 'VES'}

                </p>

              </div>

            </div>

            <p className="text-sm text-zinc-400">

              Referencia bancaria: {
                r.payment_reference ?? 'Pendiente'
              }

            </p>

          </section>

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
