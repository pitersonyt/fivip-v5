import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { Building2, Users, Clock, Crown } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { SubmitButton } from '@/components/ui/submit-button'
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

async function createCompany(formData: FormData) {
  'use server'

  const supabase = await requireAdmin()

  const legalName = String(
    formData.get('legal_name') ?? ''
  ).trim()

  const commercialName = String(
    formData.get('commercial_name') ?? ''
  ).trim()

  const slug = String(
    formData.get('slug') ?? ''
  ).trim().toLowerCase()

  const country = String(
    formData.get('country') ?? ''
  ).trim().toUpperCase()

  const email = String(
    formData.get('email') ?? ''
  ).trim().toLowerCase()

  const whatsapp = String(
    formData.get('whatsapp') ?? ''
  ).trim()

  if (
    legalName.length < 2 ||
    legalName.length > 150 ||
    commercialName.length < 2 ||
    commercialName.length > 100 ||
    !/^[a-z0-9][a-z0-9-]{1,49}$/.test(slug) ||
    !/^[A-Z]{2}$/.test(country) ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    whatsapp.length > 30
  ) {
    redirect('/empresas?resultado=invalido')
  }

  const { error } = await supabase
    .from('fivip_companies')
    .insert({
      legal_name: legalName,
      commercial_name: commercialName,
      slug,
      country,
      email,
      whatsapp: whatsapp || null,
      company_type: 'partner',
    })

  if (error) {
    if (error.code === '23505') {
      redirect('/empresas?resultado=duplicado')
    }

    redirect('/empresas?resultado=error')
  }

  revalidatePath('/empresas')
  redirect('/empresas?resultado=creado')
}

export default async function EmpresasPage({
  searchParams,
}: {
  searchParams: Promise<{
    resultado?: string | string[]
  }>
}) {
  const supabase = await requireAdmin()

  const [
    companiesResult,
    activeResult,
    pendingResult,
  ] = await Promise.all([
    supabase
      .from('fivip_companies')
      .select(
        'id, legal_name, commercial_name, slug, company_type, country, email, whatsapp, status',
        { count: 'exact' }
      )
      .order('created_at', { ascending: true })
      .limit(100),

    supabase
      .from('fivip_companies')
      .select('id', { count: 'exact', head: true })
      .eq('company_type', 'partner')
      .eq('status', 'active'),

    supabase
      .from('fivip_companies')
      .select('id', { count: 'exact', head: true })
      .eq('company_type', 'partner')
      .eq('status', 'pending'),
  ])

  if (
    companiesResult.error ||
    activeResult.error ||
    pendingResult.error
  ) {
    throw new Error(
      'No se pudieron consultar las empresas.'
    )
  }

  const companies = companiesResult.data ?? []
  const params = await searchParams

  const resultado = Array.isArray(params.resultado)
    ? params.resultado[0]
    : params.resultado

  const messages: Record<string, string> = {
    creado: 'Empresa registrada correctamente.',
    duplicado: 'El identificador ya está registrado.',
    invalido: 'Revisa los datos del formulario.',
    error: 'No se pudo registrar la empresa.',
  }

  const inputClass =
    'w-full rounded-lg border bg-background px-3 py-3 text-sm'

  return (
    <div className="flex flex-col gap-6">

      <header className="flex items-center justify-between">
        <div>
          <p className="text-sm text-muted-foreground">
            FIVIP PRO V6 / SUPER ADMIN
          </p>

          <h1 className="mt-1 text-3xl font-bold">
            Empresas y socios
          </h1>

          <p className="mt-2 text-sm text-muted-foreground">
            Administración de la red empresarial FIVIP.
          </p>
        </div>

        <Building2 className="h-10 w-10 text-[#D4AF37]" />
      </header>

      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">

        <div className="rounded-xl border bg-card p-4">
          <Building2 className="mb-3 h-6 w-6 text-[#D4AF37]" />
          <p className="text-sm text-muted-foreground">
            Empresas registradas
          </p>
          <p className="mt-2 text-3xl font-bold">
            {companiesResult.count ?? '—'}
          </p>
        </div>

        <div className="rounded-xl border bg-card p-4">
          <Users className="mb-3 h-6 w-6 text-green-600" />
          <p className="text-sm text-muted-foreground">
            Socios activos
          </p>
          <p className="mt-2 text-3xl font-bold">
            {activeResult.count ?? '—'}
          </p>
        </div>

        <div className="rounded-xl border bg-card p-4">
          <Clock className="mb-3 h-6 w-6 text-amber-500" />
          <p className="text-sm text-muted-foreground">
            Socios pendientes
          </p>
          <p className="mt-2 text-3xl font-bold">
            {pendingResult.count ?? '—'}
          </p>
        </div>

        <div className="rounded-xl border bg-card p-4">
          <Crown className="mb-3 h-6 w-6 text-[#D4AF37]" />
          <p className="text-sm text-muted-foreground">
            Plan empresarial
          </p>
          <p className="mt-2 text-2xl font-bold">
            US$30/mes
          </p>
        </div>

      </section>

      <section className="rounded-2xl border bg-card p-5">

        <h2 className="mb-2 text-xl font-bold">
          Registrar nuevo socio
        </h2>

        <p className="mb-5 text-sm text-muted-foreground">
          Todos los módulos incluidos en el plan empresarial.
        </p>

        {resultado && messages[resultado] && (
          <p
            role="status"
            className={`mb-5 rounded-lg border p-3 text-sm ${
              resultado === 'creado'
                ? 'border-green-500/30 bg-green-500/10 text-green-700'
                : 'border-red-500/30 bg-red-500/10 text-red-700'
            }`}
          >
            {messages[resultado]}
          </p>
        )}

        <form action={createCompany} className="space-y-5">

          <div className="grid gap-4 sm:grid-cols-2">

            <label className="space-y-2 text-sm font-medium">
              <span>Razón social</span>
              <input
                name="legal_name"
                required
                minLength={2}
                maxLength={150}
                className={inputClass}
              />
            </label>

            <label className="space-y-2 text-sm font-medium">
              <span>Nombre comercial</span>
              <input
                name="commercial_name"
                required
                minLength={2}
                maxLength={100}
                className={inputClass}
              />
            </label>

            <label className="space-y-2 text-sm font-medium">
              <span>Identificador</span>
              <input
                name="slug"
                required
                pattern="[a-z0-9][a-z0-9\-]{1,49}"
                maxLength={50}
                placeholder="nombre-del-socio"
                className={inputClass}
              />
            </label>

            <label className="space-y-2 text-sm font-medium">
              <span>País (código de 2 letras)</span>
              <input
                name="country"
                required
                pattern="[A-Za-z]{2}"
                maxLength={2}
                placeholder="PE"
                className={inputClass}
              />
            </label>

            <label className="space-y-2 text-sm font-medium">
              <span>Correo electrónico</span>
              <input
                name="email"
                type="email"
                required
                maxLength={254}
                className={inputClass}
              />
            </label>

            <label className="space-y-2 text-sm font-medium">
              <span>WhatsApp</span>
              <input
                name="whatsapp"
                type="tel"
                maxLength={30}
                placeholder="+51"
                className={inputClass}
              />
            </label>

          </div>

                  <SubmitButton
            label="Registrar empresa"
            pendingLabel="Registrando empresa..."
            className="w-full rounded-xl bg-[#D4AF37] px-5 py-3 font-bold text-black sm:w-auto"
          />

        </form>

      </section>

      <section className="space-y-3">

        <h2 className="text-xl font-bold">
          Empresas registradas
        </h2>

        <p className="text-xs text-muted-foreground">
          Mostrando {companies.length} de{' '}
          {companiesResult.count ?? '—'} empresas.
        </p>

        {companies.map((company) => (
          <article
            key={company.id}
            className="rounded-xl border bg-card p-5"
          >

            <div className="flex flex-wrap items-start justify-between gap-4">

              <div className="flex items-start gap-3">

                <Building2 className="h-9 w-9 shrink-0 text-[#D4AF37]" />

                <div>
                  <h3 className="text-lg font-bold">
                    {company.commercial_name}
                  </h3>

                  <p className="text-sm text-muted-foreground">
                    {company.legal_name}
                  </p>

                  <p className="mt-1 text-xs text-muted-foreground">
                    {company.slug} · {company.country || 'Sin país'}
                  </p>

                  {company.email && (
                    <p className="mt-2 break-all text-sm">
                      {company.email}
                    </p>
                  )}
                </div>

              </div>

              <div className="text-right">

                <p className="text-sm font-semibold">
                  {company.company_type === 'principal'
                    ? 'Empresa principal'
                    : 'Socio empresarial'}
                </p>

                <p className={`mt-2 text-sm font-bold ${
                  company.status === 'active'
                    ? 'text-green-600'
                    : company.status === 'pending'
                      ? 'text-amber-600'
                      : 'text-red-600'
                }`}>
                  {company.status === 'active'
                    ? 'ACTIVO'
                    : company.status === 'pending'
                      ? 'PENDIENTE'
                      : 'SUSPENDIDO'}
                </p>
                <a
                  href={`/empresas/${company.id}`}
                  className="mt-4 inline-flex items-center justify-center rounded-lg bg-[#D4AF37] px-4 py-2.5 text-sm font-bold text-black hover:bg-[#E5C458]"
                >
                  Gestionar empresa
                </a>
              </div>

            </div>

          </article>
        ))}

      </section>

    </div>
  )
}
