import { randomUUID } from 'node:crypto'
import Link from 'next/link'
import { redirect, notFound } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { Building2, Crown, ArrowLeft } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function requireAdmin() {
  const supabase = await createClient()

  if (!supabase) {
    throw new Error('Supabase no configurado.')
  }

  const { data: { user }, error: userError } =
    await supabase.auth.getUser()

  if (!user || userError) {
    redirect('/login')
  }

  const { data: isAdmin, error } =
    await supabase.rpc('fivip_is_super_admin')

  if (error || isAdmin !== true) {
    redirect('/cliente')
  }

  return supabase
}

function formatDate(value: string | null) {
  if (!value) return 'Sin activar'

  return new Intl.DateTimeFormat('es-PE', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'America/Lima',
  }).format(new Date(value))
}

async function renewSubscription(formData: FormData) {
  'use server'

  const supabase = await requireAdmin()

  const companyId = String(
    formData.get('company_id') ?? ''
  )

  const operationId = String(
    formData.get('operation_id') ?? ''
  )

  const paymentType = String(
    formData.get('payment_type') ?? ''
  )

  const method = String(
    formData.get('payment_method') ?? ''
  ).trim()

  const reference = String(
    formData.get('payment_reference') ?? ''
  ).trim()

  const notes = String(
    formData.get('notes') ?? ''
  ).trim()

  if (!uuidPattern.test(companyId)) {
    redirect('/empresas')
  }

  const path = `/empresas/${companyId}`

  if (
    !uuidPattern.test(operationId) ||
    !['payment', 'courtesy'].includes(paymentType) ||
    method.length > 100 ||
    reference.length > 150 ||
    notes.length > 1000 ||
    (paymentType === 'payment' && (!method || !reference)) ||
    (paymentType === 'courtesy' && !notes)
  ) {
    redirect(`${path}?resultado=invalido`)
  }

  const { error } = await supabase.rpc(
    'fivip_renew_company_subscription',
    {
      p_company_id: companyId,
      p_operation_id: operationId,
      p_payment_type: paymentType,
      p_payment_method: method || null,
      p_payment_reference: reference || null,
      p_notes: notes || null,
    }
  )

  if (error) {
    redirect(`${path}?resultado=error`)
  }

  revalidatePath('/empresas')
  revalidatePath(path)

  redirect(`${path}?resultado=renovado`)
}

export default async function EmpresaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ resultado?: string }>
}) {
  const supabase = await requireAdmin()
  const { id } = await params
  const { resultado } = await searchParams

  if (!uuidPattern.test(id)) {
    notFound()
  }

  const companyResult = await supabase
    .from('fivip_companies')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  if (companyResult.error) {
    throw new Error('No se pudo consultar la empresa.')
  }

  if (!companyResult.data) {
    notFound()
  }

  const company = companyResult.data
  const principal = company.company_type === 'principal'

  const subscriptionResult = await supabase
    .from('fivip_company_subscriptions')
    .select('*')
    .eq('company_id', id)
    .maybeSingle()

  if (subscriptionResult.error) {
    throw new Error('No se pudo consultar la suscripcion.')
  }

  const subscription = subscriptionResult.data

  const historyResult = subscription
    ? await supabase
        .from('fivip_company_subscription_payments')
        .select('*', { count: 'exact' })
        .eq('subscription_id', subscription.id)
        .order('paid_at', { ascending: false })
        .order('id')
        .limit(50)
    : { data: [], error: null, count: 0 }

  if (historyResult.error) {
    throw new Error('No se pudo consultar el historial.')
  }

  const history = historyResult.data ?? []

  const suspended = company.status === 'suspended'

  const valid =
    company.status === 'active' &&
    Boolean(
      subscription?.expires_at &&
      Date.parse(subscription.expires_at) > Date.now()
    )

  const status = suspended
    ? 'SUSPENDIDO'
    : principal
      ? 'PERMANENTE'
      : valid
        ? 'ACTIVO'
        : subscription?.expires_at
          ? 'VENCIDO'
          : 'PENDIENTE'

  const messages: Record<string, string> = {
    renovado: 'Suscripcion actualizada correctamente.',
    invalido: 'Completa correctamente los datos.',
    error: 'No se pudo registrar. Revisa el historial, la referencia y el estado de la empresa antes de reintentar.',
  }

  const inputClass =
    'w-full rounded-lg border bg-background px-3 py-3 text-sm'

  return (
    <div className="flex flex-col gap-6">

      <Link
        href="/empresas"
        className="flex items-center gap-2 text-sm font-semibold"
      >
        <ArrowLeft className="h-4 w-4" />
        Volver a empresas y socios
      </Link>

      <header className="flex items-center gap-4">

        <Building2 className="h-12 w-12 text-[#D4AF37]" />

        <div>
          <p className="text-sm text-muted-foreground">
            FIVIP PRO V6 / GESTION EMPRESARIAL
          </p>

          <h1 className="text-3xl font-bold">
            {company.commercial_name}
          </h1>

          <p className="text-sm text-muted-foreground">
            {company.legal_name}
          </p>
        </div>

      </header>

      <section className="grid gap-4 sm:grid-cols-3">

        <div className="rounded-xl border bg-card p-5">
          <Crown className="mb-3 h-7 w-7 text-[#D4AF37]" />

          <p className="text-sm text-muted-foreground">
            Mensualidad
          </p>

          <p className="mt-2 text-2xl font-bold">
            {principal ? 'Exonerado' : 'US$30.00'}
          </p>
        </div>

        <div className="rounded-xl border bg-card p-5">

          <p className="text-sm text-muted-foreground">
            Estado
          </p>

          <p className={`mt-3 text-xl font-bold ${
            !suspended && (valid || principal)
              ? 'text-green-600'
              : 'text-amber-600'
          }`}>
            {status}
          </p>

        </div>

        <div className="rounded-xl border bg-card p-5">

          <p className="text-sm text-muted-foreground">
            Vencimiento (hora de Lima)
          </p>

          <p className="mt-3 text-lg font-bold">
            {principal
              ? 'Sin vencimiento'
              : formatDate(subscription?.expires_at ?? null)}
          </p>

        </div>

      </section>

      {resultado && messages[resultado] && (
        <p
          role="status"
          className={`rounded-lg border p-4 text-sm ${
            resultado === 'renovado'
              ? 'bg-green-500/10 text-green-700'
              : 'bg-red-500/10 text-red-700'
          }`}
        >
          {messages[resultado]}
        </p>
      )}

      {!principal && !suspended && (

        <section className="grid gap-4 xl:grid-cols-2">

          <div className="rounded-xl border bg-card p-5">

            <h2 className="mb-4 text-xl font-bold">
              Registrar mensualidad
            </h2>

            <form
              action={renewSubscription}
              className="space-y-4"
            >

              <input
                type="hidden"
                name="company_id"
                value={id}
              />

              <input
                type="hidden"
                name="operation_id"
                value={randomUUID()}
              />

              <input
                type="hidden"
                name="payment_type"
                value="payment"
              />

              <label className="block space-y-2 text-sm">
                <span>Metodo de pago</span>
                <select
                  name="payment_method"
                  required
                  className={inputClass}
                >
                  <option value="">Seleccionar</option>
                  <option value="Transferencia">
                    Transferencia bancaria
                  </option>
                  <option value="Yape">Yape</option>
                  <option value="Plin">Plin</option>
                  <option value="Efectivo">Efectivo</option>
                  <option value="Otro">Otro</option>
                </select>
              </label>

              <label className="block space-y-2 text-sm">
                <span>Referencia del pago recibido</span>
                <input
                  name="payment_reference"
                  required
                  maxLength={150}
                  className={inputClass}
                />
              </label>

              <label className="block space-y-2 text-sm">
                <span>Observaciones</span>
                <textarea
                  name="notes"
                  maxLength={1000}
                  className={inputClass}
                />
              </label>

              <button
                type="submit"
                className="w-full rounded-xl bg-[#D4AF37] px-4 py-3 font-bold text-black"
              >
                Confirmar pago de US$30
              </button>

            </form>

          </div>

          <div className="rounded-xl border bg-card p-5">

            <h2 className="mb-4 text-xl font-bold">
              Otorgar mes de cortesia
            </h2>

            <form
              action={renewSubscription}
              className="space-y-4"
            >

              <input
                type="hidden"
                name="company_id"
                value={id}
              />

              <input
                type="hidden"
                name="operation_id"
                value={randomUUID()}
              />

              <input
                type="hidden"
                name="payment_type"
                value="courtesy"
              />

              <p className="text-sm text-muted-foreground">
                Agrega un mes de acceso sin registrar
                ningun ingreso economico.
              </p>

              <label className="block space-y-2 text-sm">
                <span>Motivo de la cortesia</span>
                <textarea
                  name="notes"
                  required
                  maxLength={1000}
                  className={inputClass}
                />
              </label>

              <button
                type="submit"
                className="w-full rounded-xl border border-[#D4AF37] px-4 py-3 font-bold"
              >
                Activar un mes gratis
              </button>

            </form>

          </div>

        </section>

      )}

      {suspended && (
        <p className="rounded-xl border bg-amber-500/10 p-4 text-sm">
          Empresa suspendida. Requiere revision administrativa.
        </p>
      )}

      <section className="space-y-3">

        <h2 className="text-xl font-bold">
          Historial de renovaciones
        </h2>

        <p className="text-xs text-muted-foreground">
          Mostrando {history.length} de {historyResult.count ?? '—'} registros.
        </p>

        {history.length === 0 && (
          <p className="rounded-xl border bg-card p-5 text-sm">
            No hay renovaciones registradas.
          </p>
        )}

        {history.map((payment) => (
          <article
            key={payment.id}
            className="rounded-xl border bg-card p-4"
          >

            <div className="flex flex-wrap justify-between gap-3">

              <div>
                <p className="font-bold">
                  {payment.payment_type === 'courtesy'
                    ? 'Mes de cortesia'
                    : 'Pago mensual'}
                </p>

                <p className="text-xs text-muted-foreground">
                  {formatDate(payment.paid_at)}
                </p>
              </div>

              <p className="text-xl font-bold text-green-600">
                US${Number(payment.amount_usd).toFixed(2)}
              </p>

            </div>

            <p className="mt-3 text-sm">
              Periodo: {formatDate(payment.period_start)}
              {' — '}
              {formatDate(payment.period_end)}
            </p>

            {payment.payment_method && (
              <p className="mt-2 text-sm">
                Metodo: {payment.payment_method}
              </p>
            )}

            {payment.payment_reference && (
              <p className="break-all text-sm">
                Referencia: {payment.payment_reference}
              </p>
            )}

            {payment.notes && (
              <p className="mt-2 break-words text-sm text-muted-foreground">
                {payment.notes}
              </p>
            )}

          </article>
        ))}

      </section>

    </div>
  )
}
