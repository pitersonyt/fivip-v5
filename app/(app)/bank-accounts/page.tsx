
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { SubmitButton } from '@/components/ui/submit-button'
import { Building2, Plus, Settings2 } from 'lucide-react'

export const metadata: Metadata = {
  title: 'Cuentas bancarias',
}

const COMPANY_ID =
  '4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'

const PATH = '/bank-accounts'

type Channel = {
  id: string
  country_code: string
  currency_code: string
  channel_code: string
  display_name: string
}

type Account = {
  id: string
  channel_id: string
  method_name: string
  account_label: string
  account_holder: string | null
  account_details: string | null
  instructions: string | null
  receive_enabled: boolean
  send_enabled: boolean
  active: boolean
}

const countries: Record<string, string> = {
  PE: '🇵🇪 Peru',
  CL: '🇨🇱 Chile',
  VE: '🇻🇪 Venezuela',
  CO: '🇨🇴 Colombia',
  US: '🇺🇸 Estados Unidos',
  EU: '🇪🇺 Europa',
  AR: '🇦🇷 Argentina',
  MX: '🇲🇽 Mexico',
  CR: '🇨🇷 Costa Rica',
  PA: '🇵🇦 Panama',
  EC: '🇪🇨 Ecuador',
  ZZ: 'Internacional',
}

function channelName(channel: Channel) {
  if (channel.channel_code === 'zelle') {
    return '🇺🇸 Estados Unidos - Zelle'
  }

  if (channel.channel_code === 'paypal') {
    return 'PayPal'
  }

  return `${
    countries[channel.country_code]
      ?? channel.country_code
  } - ${channel.currency_code}`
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

  if (!user || userError) {
    redirect('/login')
  }

  const { data, error } = await supabase.rpc(
    'fivip_is_super_admin'
  )

  if (error || data !== true) {
    redirect('/login')
  }

  return supabase
}

async function saveAccount(form: FormData) {
  'use server'

  const supabase = await requireAdmin()

  const read = (name: string) =>
    String(form.get(name) ?? '').trim()

  const { data, error } = await supabase.rpc(
    'fivip_save_remittance_account',
    {
      p_account_id: read('account_id') || null,
      p_channel_id: read('channel_id'),
      p_method_name: read('method_name'),
      p_account_label: read('account_label'),
      p_account_holder: read('account_holder'),
      p_account_details: read('account_details'),
      p_instructions: read('instructions'),
      p_receive_enabled:
        form.get('receive_enabled') === 'on',
      p_send_enabled:
        form.get('send_enabled') === 'on',
      p_active:
        form.get('active') === 'on',
    }
  )

  if (error || !data) {

    if (error?.code === '23505') {
      redirect(`${PATH}?resultado=duplicado`)
    }

    if (error?.message.includes('Completa')) {
      redirect(`${PATH}?resultado=incompleto`)
    }

    redirect(`${PATH}?resultado=error`)
  }

  redirect(`${PATH}?resultado=guardado`)
}

const field =
  'w-full rounded-xl border border-zinc-700 bg-[#101010] px-3 py-3 text-white'

function AccountForm({
  channels,
  account,
}: {
  channels: Channel[]
  account?: Account
}) {

  return (

    <form action={saveAccount}
      className="space-y-4">

      <input type="hidden"
        name="account_id"
        value={account?.id ?? ''}
      />

      {account ? (

        <input
          type="hidden"
          name="channel_id"
          value={account.channel_id}
        />

      ) : (

        <label className="block space-y-2">

          <span className="text-sm">
            Pais y moneda
          </span>

          <select
            name="channel_id"
            className={field}
            required
            defaultValue=""
          >

            <option value="" disabled>
              Seleccionar pais y moneda
            </option>

            {channels.map(channel => (

              <option
                key={channel.id}
                value={channel.id}
              >
                {channelName(channel)}
              </option>

            ))}

          </select>

        </label>

      )}

      <div className="grid gap-4 sm:grid-cols-2">

        <label className="space-y-2">

          <span className="text-sm">
            Metodo de pago
          </span>

          <input
            name="method_name"
            defaultValue={account?.method_name}
            placeholder="Yape, BCP, Zelle..."
            className={field}
            minLength={2}
            maxLength={100}
            required
          />

        </label>

        <label className="space-y-2">

          <span className="text-sm">
            Nombre interno de la cuenta
          </span>

          <input
            name="account_label"
            defaultValue={account?.account_label}
            placeholder="Ejemplo: Yape principal"
            className={field}
            minLength={2}
            maxLength={150}
            required
          />

        </label>

      </div>

      <label className="block space-y-2">

        <span className="text-sm">
          Titular
        </span>

        <input
          name="account_holder"
          defaultValue={account?.account_holder ?? ''}
          maxLength={200}
          className={field}
          placeholder="Nombre del titular"
        />

      </label>

      <label className="block space-y-2">

        <span className="text-sm">
          Datos de la cuenta
        </span>

        <textarea
          name="account_details"
          defaultValue={account?.account_details ?? ''}
          rows={4}
          maxLength={2000}
          className={field}
          placeholder="Numero de cuenta, celular, correo o CCI"
        />

      </label>

      <label className="block space-y-2">

        <span className="text-sm">
          Instrucciones adicionales
        </span>

        <textarea
          name="instructions"
          defaultValue={account?.instructions ?? ''}
          rows={2}
          maxLength={2000}
          className={field}
          placeholder="Opcional"
        />

      </label>

      <div className="grid gap-3 rounded-xl bg-[#242424] p-4">

        <label className="flex items-center gap-3">

          <input
            type="checkbox"
            name="receive_enabled"
            defaultChecked={
              account?.receive_enabled ?? true
            }
            className="accent-[#D4AF37]"
          />

          Recibir dinero

        </label>

        <label className="flex items-center gap-3">

          <input
            type="checkbox"
            name="send_enabled"
            defaultChecked={
              account?.send_enabled ?? false
            }
            className="accent-[#D4AF37]"
          />

          Enviar dinero

        </label>

        <label className="flex items-center gap-3">

          <input
            type="checkbox"
            name="active"
            defaultChecked={account?.active ?? false}
            className="accent-[#D4AF37]"
          />

          Cuenta activa

        </label>

      </div>

      <SubmitButton
        label={
          account
            ? 'GUARDAR CAMBIOS'
            : 'REGISTRAR CUENTA'
        }
        pendingLabel="Guardando cuenta..."
        className="w-full rounded-xl bg-[#D4AF37] p-3 font-bold text-black"
      />

    </form>

  )
}


async function saveFavorite(
  channelId: string,
  accountId: string | null,
  direction: 'receive' | 'send'
) {

  'use server'

  const supabase = await requireAdmin()

  const { error } = await supabase.rpc(
    'fivip_set_bank_favorite',
    {
      p_channel_id: channelId,
      p_account_id: accountId,
      p_direction: direction,
    }
  )

  if (error) {
    redirect(`${PATH}?resultado=error`)
  }

  revalidatePath(PATH)
  revalidatePath('/remittances')

  redirect(`${PATH}?resultado=favorito`)
}

export default async function BankAccountsPage({

  searchParams,
}: {
  searchParams: Promise<{ resultado?: string }>
}) {

  const { resultado } = await searchParams

  const supabase = await requireAdmin()

  const channelsResult = await supabase
    .from('fivip_remittance_channels')
    .select('id,country_code,currency_code,channel_code,display_name')
    .eq('company_id', COMPANY_ID)
    .order('country_code')

  if (channelsResult.error) {
    throw new Error('No se pudieron cargar los canales')
  }

  const channels =
    (channelsResult.data ?? []) as Channel[]

  let accounts: Account[] = []

  if (channels.length) {

    const accountsResult = await supabase
      .from('fivip_remittance_accounts')
      .select('id,channel_id,method_name,account_label,account_holder,account_details,instructions,receive_enabled,send_enabled,active')
      .in('channel_id', channels.map(c => c.id))
      .order('account_label')

    if (accountsResult.error) {
      throw new Error('No se pudieron cargar las cuentas')
    }

    accounts =
      (accountsResult.data ?? []) as Account[]

  }

  const favoritesResult = await supabase
    .from('fivip_bank_favorites')
    .select('channel_id,account_id,direction')
    .eq('company_id', COMPANY_ID)

  if (favoritesResult.error) {
    throw new Error('No se pudieron cargar los favoritos')
  }

  const favorites = favoritesResult.data ?? []

  const messages: Record<string, string> = {
    favorito: 'Cuenta favorita actualizada.',
    guardado: 'Cuenta guardada correctamente.',
    duplicado: 'Ya existe una cuenta con ese nombre.',
    incompleto: 'Completa los datos antes de activar la cuenta.',
    error: 'No se pudo guardar la cuenta. Revisa los datos.',
  }

  const active = accounts.filter(a => a.active)
  const receiving = active.filter(a => a.receive_enabled)
  const sending = active.filter(a => a.send_enabled)

  return (

    <div className="space-y-6">

      <header>

        <p className="text-xs font-bold tracking-widest text-[#D4AF37]">
          FIVIP PRO V6 - FINANZAS
        </p>

        <h1 className="mt-2 flex items-center gap-3 text-2xl font-bold">

          <Building2 className="h-7 w-7 text-[#D4AF37]" />

          Cuentas bancarias

        </h1>

        <p className="mt-2 text-sm text-zinc-400">
          Administra las cuentas de recepcion y envio de remesas.
        </p>

   
        <a
          href="/bank-accounts/referencias"
          className="mt-4 inline-flex items-center gap-2 rounded-xl border border-[#D4AF37]/50 px-4 py-3 text-sm font-bold text-[#D4AF37] hover:bg-[#D4AF37]/10"
        >
          <Settings2 className="h-5 w-5" />
          Configurar referencias internacionales
        </a>

   
        <a
          href="/bank-accounts/saldos"
          className="ml-2 mt-4 inline-flex items-center gap-2 rounded-xl bg-[#D4AF37] px-4 py-3 text-sm font-bold text-black"
        >
          VER SALDOS BANCARIOS
        </a>

      </header>



      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">

        {[
          ['Total cuentas', accounts.length],
          ['Activas', active.length],
          ['Reciben dinero', receiving.length],
          ['Envian dinero', sending.length],
        ].map(([label, value]) => (

          <div
            key={label}
            className="rounded-xl border border-zinc-800 bg-[#181818] p-4"
          >

            <p className="text-xs text-zinc-400">
              {label}
            </p>

            <p className="mt-2 text-3xl font-bold text-[#D4AF37]">
              {value}
            </p>

          </div>

        ))}

      </section>

      {resultado && messages[resultado] && (

        <div role="status"
          className={`rounded-xl border p-4 ${
            resultado === 'guardado'
              ? 'border-green-700 text-green-400'
              : 'border-red-700 text-red-400'
          }`}
        >

          {messages[resultado]}

        </div>

      )}

      <details className="rounded-2xl border border-[#D4AF37]/40 bg-[#181818] p-5">

        <summary className="cursor-pointer list-none">

          <span className="flex items-center gap-2 font-bold text-[#D4AF37]">

            <Plus className="h-5 w-5" />
            Agregar nueva cuenta

          </span>

        </summary>

        <div className="mt-5">

          <AccountForm channels={channels} />

        </div>

      </details>

      {!accounts.length && (

        <div className="rounded-xl border border-zinc-800 bg-[#181818] p-8 text-center">

          <Building2 className="mx-auto mb-3 h-10 w-10 text-zinc-600" />

          <p className="font-semibold">
            No hay cuentas registradas
          </p>

          <p className="mt-2 text-sm text-zinc-400">
            Agrega tu primera cuenta bancaria.
          </p>

        </div>

      )}

      {channels.map(channel => {

        const list = accounts.filter(
          a => a.channel_id === channel.id
        )

        if (!list.length) return null

        return (

          <section
            key={channel.id}
            className="space-y-3"
          >

            <h2 className="text-lg font-bold text-[#D4AF37]">
              {channelName(channel)}
            </h2>

            {list.map(account => (

              <details
                key={account.id}
                className="rounded-xl border border-zinc-800 bg-[#181818] p-4"
              >

                <summary className="cursor-pointer list-none">

                  <div className="flex items-center gap-3">

                    <Building2 className="h-6 w-6 shrink-0 text-[#D4AF37]" />

                    <div className="min-w-0 flex-1">

                      <p className="break-words font-bold">
                        {account.account_label}
                                      </p>

                      {account.active && favorites.some(f =>
                        f.account_id === account.id &&
                        f.channel_id === channel.id &&
                        (f.direction === 'receive'
                          ? account.receive_enabled
                          : account.send_enabled)
                      ) && (
                        <p className="text-xs font-bold text-[#D4AF37]">
                          ★ Cuenta favorita
                        </p>
                      )}

                      <p className="text-xs text-zinc-400">
                        {account.method_name}
                        {account.receive_enabled && ' - Recibe'}
                        {account.send_enabled && ' - Envia'}
                      </p>

                    </div>

                    <span className={`text-xs ${
                      account.active
                        ? 'text-green-400'
                        : 'text-zinc-500'
                    }`}>

                      {account.active
                        ? 'Activa'
                        : 'Inactiva'}

                    </span>

                    <Settings2 className="h-5 w-5 text-zinc-400" />

                  </div>

                </summary>

             
                <div className="mt-4 grid grid-cols-2 gap-2">

                  {(['receive', 'send'] as const)
                    .filter(direction =>
                      account.active &&
                      (direction === 'receive'
                        ? account.receive_enabled
                        : account.send_enabled)
                    )
                    .map(direction => {

                      const selected = favorites.some(f =>
                        f.channel_id === channel.id &&
                        f.account_id === account.id &&
                        f.direction === direction
                      )

                      return (

                        <form
                          key={direction}
                          action={saveFavorite.bind(
                            null,
                            channel.id,
                            selected ? null : account.id,
                            direction
                          )}
                        >

                          <SubmitButton
                            label={`${selected ? '★' : '☆'} ${
                              direction === 'receive'
                                ? 'Recibir'
                                : 'Enviar'
                            }`}
                            pendingLabel="Guardando..."
                            className={`w-full rounded-xl border p-3 text-sm font-bold ${
                              selected
                                ? 'border-[#D4AF37] bg-[#D4AF37]/10 text-[#D4AF37]'
                                : 'border-zinc-700 text-zinc-400'
                            }`}
                          />

                        </form>

                      )
                    })}

                </div>

                <div className="mt-5 border-t border-zinc-800 pt-5">


                  <AccountForm
                    channels={channels}
                    account={account}
                  />

                </div>

              </details>

            ))}

          </section>

        )
      })}

    </div>

  )
}
