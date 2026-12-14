
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { SubmitButton } from '@/components/ui/submit-button'

const COMPANY_ID =
  '4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'

const PATH = '/bank-accounts/saldos'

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

async function initializeAccount(
  accountId: string,
  form: FormData
) {

  'use server'

  const supabase = await requireAdmin()

  const amount = String(
    form.get('amount') ?? ''
  ).trim()

  if (
    !/^\d{1,15}(\.\d{1,8})?$/.test(amount) ||
    Number(amount) > 100000000000000 ||
    form.get('confirmed') !== 'on'
  ) {
    redirect(`${PATH}?resultado=invalido`)
  }

  const { data, error } = await supabase.rpc(
    'fivip_initialize_bank_account',
    {
      p_account_id: accountId,
      p_amount: amount,
    }
  )

  if (error || !data) {
    redirect(`${PATH}?resultado=error`)
  }

  revalidatePath(PATH)
  revalidatePath('/bank-accounts')

  redirect(`${PATH}?resultado=guardado`)
}

export default async function BankBalancesPage({
  searchParams,
}: {
  searchParams: Promise<{ resultado?: string }>
}) {

  const { resultado } = await searchParams

  const supabase = await requireAdmin()

  const { data, error } = await supabase
     .from('fivip_bank_account_valuation')
    .select('*')
    .eq('company_id', COMPANY_ID)
    .order('currency_code')
    .order('account_label')

  if (error) {
    throw new Error('No se pudieron cargar los saldos')
  }

  const accounts = data ?? []

  const messages: Record<string, string> = {
    guardado: 'Saldo inicial registrado correctamente.',
    invalido: 'Revisa el importe y confirma la conciliacion.',
    error: 'No se pudo registrar el saldo. Revisa si la cuenta ya tiene movimientos.',
  }

  return (

    <div className="space-y-6">

      <header>

        <a
          href="/bank-accounts"
          className="text-sm font-bold text-[#D4AF37]"
        >
          ← VOLVER A CUENTAS BANCARIAS
        </a>

        <h1 className="mt-4 text-2xl font-bold">
          Saldos bancarios
        </h1>

        <p className="mt-2 text-sm text-zinc-400">
          Control contable individual de cada cuenta FIVIP.
        </p>

      </header>

      {resultado && messages[resultado] && (

        <p role="status"
          className={`rounded-xl border p-4 ${
            resultado === 'guardado'
              ? 'border-green-700 text-green-400'
              : 'border-red-700 text-red-400'
          }`}
        >
          {messages[resultado]}
        </p>

      )}

      <div className="grid grid-cols-2 gap-3">

        <div className="rounded-xl border border-zinc-800 bg-[#181818] p-4">
          <p className="text-xs text-zinc-400">
            Cuentas registradas
          </p>
          <p className="mt-2 text-2xl font-bold text-[#D4AF37]">
            {accounts.length}
          </p>
        </div>

     
        <div className="rounded-xl border border-zinc-800 bg-[#181818] p-4">

          <p className="text-xs text-zinc-400">
            Bancos por conciliar
          </p>

          <p className={`mt-2 text-2xl font-bold ${
            accounts.some(a =>
              a.initialized && Number(a.balance) < 0
            )
              ? 'text-red-400'
              : 'text-green-400'
          }`}>
            {accounts.filter(a =>
              a.initialized && Number(a.balance) < 0
            ).length}
          </p>

        </div>


      </div>

      <section className="space-y-3 rounded-2xl border border-[#D4AF37]/50 bg-[#181818] p-6">

        <p className="text-xs font-bold tracking-widest text-[#D4AF37]">
          CAPITAL BANCARIO GLOBAL
        </p>

        <p className="break-words text-4xl font-bold text-[#D4AF37] sm:text-5xl">

          {Number(
            accounts[0]?.total_usdt ?? 0
          ).toLocaleString('es-PE', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })} USDT

        </p>

        <p className="text-sm text-zinc-400">
          Valor estimado de todos los saldos contables.
        </p>

        {Number(accounts[0]?.unvalued_accounts ?? 0) > 0 && (
          <p className="text-sm text-amber-400">
            Total parcial: {
              accounts[0]?.unvalued_accounts
            } cuentas sin valoracion disponible.
          </p>
        )}

        {accounts[0]?.reference_at && (
          <p className="text-xs text-zinc-500">
            Ultima publicacion: {
              new Date(
                accounts[0].reference_at
              ).toLocaleString('es-PE', {
                timeZone: 'America/Lima',
              })
            }
          </p>
        )}

      </section>

      <div className="grid items-start gap-4 lg:grid-cols-2">

        {accounts.map(a => (

          <article
            key={a.id}
            className="space-y-5 rounded-2xl border border-zinc-800 bg-[#181818] p-5"
          >

            <div>

              <h2 className="font-bold text-[#D4AF37]">
                {a.method_name} - {a.account_label}
              </h2>

              <p className="mt-1 text-xs text-zinc-400">
                {a.currency_code} · {
                  a.active ? 'Activa' : 'Inactiva'
                }
              </p>

            </div>

            <div className="rounded-xl bg-[#242424] p-4">

              <p className="text-xs text-zinc-400">
                SALDO CONTABLE
              </p>

                       <p className={`mt-2 break-words text-3xl font-bold ${
                a.initialized && Number(a.balance) < 0
                  ? 'text-red-400'
                  : 'text-green-400'
              }`}>
                {a.initialized
                  ? Number(a.balance).toLocaleString(
                      'es-PE',
                      {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 8,
                      }
                    )
                  : '—'}

                {' '}{a.currency_code}

              </p>

              {!a.initialized && (
                <p className="mt-2 text-xs text-amber-400">
                  Saldo inicial pendiente
                </p>
              )}

         
              <div className="mt-4 border-t border-zinc-700 pt-3">

                <p className="text-xs text-zinc-400">
                  EQUIVALENTE ESTIMADO
                </p>

                <p className="mt-1 text-xl font-bold text-[#D4AF37]">
                  {a.equivalent_usdt == null
                    ? 'Sin valorar'
                    : `${Number(a.equivalent_usdt).toLocaleString(
                        'es-PE',
                        {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        }
                      )} USDT`}
                </p>

                <p className="mt-1 text-xs text-zinc-500">
                  {a.reference_usdt != null
                    ? `Referencia: ${a.reference_usdt} ${a.currency_code} por USDT`
                    : 'Sin referencia disponible'}
                </p>

              </div>

            </div>


            {a.initialized && Number(a.balance) < 0 && (

              <div className="rounded-xl border border-amber-700 p-3 text-sm text-amber-400">

                <p className="font-bold">
                  ⚠ Pendiente de conciliacion
                </p>

                <p className="mt-1 text-xs">
                  El saldo contable es negativo.
                  Revisa esta cuenta bancaria.
                </p>

              </div>

            )}

            <div className="grid grid-cols-3 gap-2">

              <a
                href={`${PATH}/${a.id}?op=add`}
                className="rounded-xl border border-green-700 p-3 text-center text-xs font-bold text-green-400"
              >
                + Agregar
              </a>

              <a
                href={`${PATH}/${a.id}?op=remove`}
                className="rounded-xl border border-red-700 p-3 text-center text-xs font-bold text-red-400"
              >
                - Retirar
              </a>

              <a
                href={`${PATH}/${a.id}?op=adjust`}
                className="rounded-xl border border-[#D4AF37]/50 p-3 text-center text-xs font-bold text-[#D4AF37]"
              >
                Conciliar
              </a>

            </div>

            <a
              href={`${PATH}/${a.id}#movimientos`}
              className="block rounded-xl border border-zinc-700 p-3 text-center text-sm font-bold text-[#D4AF37]"
            >
              VER MOVIMIENTOS BANCARIOS
            </a>

            {Number(a.pending_remittances) > 0 && (

              <div className="space-y-2 rounded-xl border border-amber-700 p-3 text-sm text-amber-400">

                <p>
                  Remesas pendientes: {a.pending_remittances}
                </p>

                <p>
                  Importe: {Number(a.pending_amount).toLocaleString(
                    'es-PE',
                    { maximumFractionDigits: 8 }
                  )} {a.currency_code}
                </p>

                <p className="text-xs">
                  No incluyas dos veces estos ingresos.
                  Concilia el saldo antes de contabilizarlos.
                </p>

              </div>

            )}

            {!a.initialized && a.active && (

              <form
                action={initializeAccount.bind(null, a.id)}
                className="space-y-3"
              >

                <label className="block space-y-2">

                  <span className="text-sm font-bold">
                    Registrar saldo inicial ({a.currency_code})
                  </span>

                  <input
                    name="amount"
                    type="number"
                    min="0"
                    max="100000000000000"
                    step="any"
                    placeholder="0.00"
                    required
                    className="w-full rounded-xl border border-zinc-700 bg-[#101010] p-4 text-xl font-bold"
                  />

                </label>

                <label className="flex items-start gap-3 text-sm text-zinc-400">

                  <input
                    type="checkbox"
                    name="confirmed"
                    required
                    className="mt-1 accent-[#D4AF37]"
                  />

                  Confirmo que el saldo esta conciliado
                  y excluye los ingresos que se
                  contabilizaran por separado.

                </label>

                <SubmitButton
                  label="GUARDAR SALDO INICIAL"
                  pendingLabel="Guardando..."
                  className="w-full rounded-xl bg-[#D4AF37] p-3 font-bold text-black"
                />

              </form>

            )}

          </article>

        ))}

      </div>

      {!accounts.length && (

        <p className="rounded-xl border border-zinc-800 p-5 text-zinc-400">
          Todavia no tienes cuentas registradas.
        </p>

      )}

    </div>

  )
}
