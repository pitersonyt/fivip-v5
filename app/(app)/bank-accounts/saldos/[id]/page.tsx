
import { randomUUID } from 'node:crypto'
import { redirect, notFound } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { SubmitButton } from '@/components/ui/submit-button'

const COMPANY_ID =
  '4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'

const PATH = '/bank-accounts/saldos'

const field =
  'w-full rounded-xl border border-zinc-700 bg-[#101010] p-3 text-white'

const operations = [
  { id: 'add', label: '+ Agregar' },
  { id: 'remove', label: '- Retirar' },
  { id: 'adjust', label: 'Conciliar' },
]

const movementLabels: Record<string, string> = {
  opening_balance: 'Saldo inicial',
  manual_deposit: 'Ingreso manual',
  manual_withdrawal: 'Retiro manual',
  balance_adjustment: 'Conciliacion',
  remittance_deposit: 'Ingreso de remesa',
  remittance_payout: 'Envio de remesa',
  bank_fee: 'Gasto bancario',
  remittance_correction: 'Correccion de remesa',
}

function money(value: number | string | null) {
  if (value == null) return '—'

  return Number(value).toLocaleString('es-PE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 8,
  })
}

async function requireAdmin() {

  const supabase = await createClient()

  if (!supabase) {
    throw new Error('Servicio no disponible')
  }

  const { data: { user }, error: userError } =
    await supabase.auth.getUser()

  if (!user || userError) redirect('/login')

  const { data, error } = await supabase.rpc(
    'fivip_is_super_admin'
  )

  if (error || data !== true) redirect('/login')

  return supabase
}

async function saveMovement(
  accountId: string,
  operation: string,
  requestId: string,
  form: FormData
) {

  'use server'

  const supabase = await requireAdmin()

  const target = `${PATH}/${accountId}?op=${operation}`

  const amount = String(
    form.get('amount') ?? ''
  ).trim()

  const reason = String(
    form.get('reason') ?? ''
  ).trim()

  if (
    !operations.some(o => o.id === operation) ||
    !/^-?\d{1,15}(\.\d{1,8})?$/.test(amount) ||
    Math.abs(Number(amount)) > 100000000000000 ||
    (operation !== 'adjust' && Number(amount) <= 0) ||
    reason.length < 3 ||
    reason.length > 300
  ) {
    redirect(`${target}&resultado=invalido`)
  }

  const { data, error } = await supabase.rpc(
    'fivip_manual_bank_movement',
    {
      p_request_id: requestId,
      p_account_id: accountId,
      p_operation: operation,
      p_amount: amount,
      p_reason: reason,
    }
  )

  if (error || !data) {

    if (error?.message.includes('saldo ya coincide')) {
      redirect(`${target}&resultado=sin_cambios`)
    }

    redirect(`${target}&resultado=error`)
  }

  revalidatePath(PATH)
  revalidatePath(`${PATH}/${accountId}`)

  redirect(`${target}&resultado=guardado`)
}

export default async function BankMovementPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{
    op?: string
    resultado?: string
  }>
}) {

  const { id } = await params

  const { op, resultado } = await searchParams

  const operation = operations.some(o => o.id === op)
    ? op!
    : 'add'

  const supabase = await requireAdmin()

  const accountResult = await supabase
    .from('fivip_bank_account_valuation')
    .select('*')
    .eq('id', id)
    .eq('company_id', COMPANY_ID)
    .maybeSingle()

  if (accountResult.error) {
    throw new Error('No se pudo cargar la cuenta')
  }

  const account = accountResult.data

  if (!account) notFound()

  const movementsResult = await supabase
    .from('fivip_bank_movements')
    .select('id,movement_type,amount,description,balance_before,balance_after,reference,created_at')
    .eq('company_id', COMPANY_ID)
    .eq('account_id', id)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(50)

  if (movementsResult.error) {
    throw new Error('No se pudieron cargar los movimientos')
  }

  const movements = movementsResult.data ?? []

  const negative =
    account.initialized && Number(account.balance) < 0

  const messages: Record<string, string> = {
    guardado: 'Movimiento registrado correctamente.',
    invalido: 'Revisa el importe y el motivo.',
    sin_cambios: 'El saldo ya coincide con el importe indicado.',
    error: 'No se pudo registrar el movimiento.',
  }

  return (

    <div className="space-y-6">

      <a href={PATH}
        className="text-sm font-bold text-[#D4AF37]">
        ← VOLVER A SALDOS BANCARIOS
      </a>

      <section className="space-y-3 rounded-2xl border border-zinc-800 bg-[#181818] p-5">

        <h1 className="text-xl font-bold text-[#D4AF37]">
          {account.method_name} - {account.account_label}
        </h1>

        <p className="text-xs text-zinc-400">
          SALDO CONTABLE ACTUAL
        </p>

        <p className={`break-words text-4xl font-bold ${
          negative ? 'text-red-400' : 'text-green-400'
        }`}>
          {money(account.balance)} {account.currency_code}
        </p>

        <p className="text-sm text-[#D4AF37]">
          Equivalente: {money(account.equivalent_usdt)} USDT
        </p>

        {negative && (
          <div className="rounded-xl border border-amber-700 p-3 text-sm text-amber-400">

            <p className="font-bold">
              ⚠ PENDIENTE DE CONCILIACION
            </p>

            <p className="mt-2">
              El saldo contable es negativo.
              Revisa los movimientos del banco.
            </p>

          </div>
        )}

      </section>

      {resultado && messages[resultado] && (
        <p role="status"
          className={`rounded-xl border p-4 ${
            resultado === 'guardado'
              ? 'border-green-700 text-green-400'
              : 'border-amber-700 text-amber-400'
          }`}>
          {messages[resultado]}
        </p>
      )}

      <section className="space-y-4 rounded-2xl border border-zinc-800 bg-[#181818] p-5">

        <h2 className="font-bold text-[#D4AF37]">
          Registrar movimiento
        </h2>

        <div className="grid grid-cols-3 gap-2">

          {operations.map(o => (

            <a
              key={o.id}
              href={`${PATH}/${id}?op=${o.id}`}
              className={`rounded-xl border p-3 text-center text-sm font-bold ${
                operation === o.id
                  ? 'border-[#D4AF37] bg-[#D4AF37] text-black'
                  : 'border-zinc-700 text-zinc-300'
              }`}
            >
              {o.label}
            </a>

          ))}

        </div>

        <form
          action={saveMovement.bind(
            null, id, operation, randomUUID()
          )}
          className="space-y-4"
        >

          <label className="block space-y-2">

            <span className="text-sm font-bold">
              {operation === 'adjust'
                ? 'Nuevo saldo real del banco'
                : 'Importe del movimiento'}

              {' '}({account.currency_code})
            </span>

            <input
              name="amount"
              type="number"
              min={
                operation === 'adjust'
                  ? -100000000000000
                  : 0.00000001
              }
              max="100000000000000"
              step="any"
              placeholder="0.00"
              required
              className={field}
            />

          </label>

          <label className="block space-y-2">

            <span className="text-sm font-bold">
              Motivo del movimiento
            </span>

            <textarea
              name="reason"
              required
              minLength={3}
              maxLength={300}
              rows={3}
              placeholder="Ejemplo: deposito, retiro o conciliacion"
              className={field}
            />

          </label>

          {operation === 'adjust' && (
            <p className="text-sm text-amber-400">
              Introduce el saldo real actualizado.
              El sistema registrara la diferencia
              sin eliminar movimientos anteriores.
            </p>
          )}

          <p className="text-xs text-zinc-400">
            Los saldos negativos estan permitidos.
            Registra solamente movimientos realmente
            realizados. Esto no transfiere dinero.
          </p>

          <SubmitButton
            label={
              operation === 'add'
                ? 'AGREGAR SALDO'
                : operation === 'remove'
                  ? 'RETIRAR SALDO'
                  : 'CONCILIAR CUENTA'
            }
            pendingLabel="Registrando..."
            className="w-full rounded-xl bg-[#D4AF37] p-4 font-bold text-black"
          />

        </form>

      </section>

      <section id="movimientos"
        className="space-y-4 rounded-2xl border border-zinc-800 bg-[#181818] p-5">

        <h2 className="font-bold text-[#D4AF37]">
          Historial de movimientos
        </h2>

        <p className="text-xs text-zinc-400">
          Ultimos 50 movimientos registrados.
        </p>

        {!movements.length && (
          <p className="text-sm text-zinc-400">
            Todavia no hay movimientos.
          </p>
        )}

        {movements.map(m => (

          <article key={m.id}
            className="space-y-2 rounded-xl bg-[#242424] p-4">

            <div className="flex flex-wrap items-center justify-between gap-2">

              <p className="font-bold">
                {movementLabels[m.movement_type]
                  ?? m.movement_type}
              </p>

              <p className={`font-bold ${
                Number(m.amount) < 0
                  ? 'text-red-400'
                  : 'text-green-400'
              }`}>
                {Number(m.amount) > 0 ? '+' : ''}
                {money(m.amount)} {account.currency_code}
              </p>

            </div>

            <p className="break-words text-sm text-zinc-300">
              {m.description}
            </p>

            <p className="text-xs text-zinc-500">
              {new Date(m.created_at).toLocaleString(
                'es-PE',
                { timeZone: 'America/Lima' }
              )}
            </p>

            {m.balance_before != null && (
              <p className="text-xs text-zinc-400">
                Saldo anterior: {money(m.balance_before)}
              </p>
            )}

            {m.balance_after != null && (
              <p className={`text-sm font-bold ${
                Number(m.balance_after) < 0
                  ? 'text-red-400'
                  : 'text-green-400'
              }`}>
                Saldo resultante: {money(m.balance_after)}
                {' '}{account.currency_code}
              </p>
            )}

          </article>

        ))}

      </section>

    </div>

  )
}
