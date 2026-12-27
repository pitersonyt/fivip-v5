
import {safeFazzilLink} from '@/lib/fazzil-links'
import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === '/' && request.nextUrl.hostname === 'fivip-pro-gestion.vercel.app') {
    const destination = request.nextUrl.clone()
    destination.pathname = '/portal'
    return NextResponse.redirect(destination)
  }
  // Public catalog only; management paths remain inside the authenticated role routes.
  if (request.nextUrl.pathname === '/tienda' || /^\/tienda\/[a-z0-9][a-z0-9-]{2,39}$/.test(request.nextUrl.pathname)) return NextResponse.next()
  if (request.nextUrl.pathname === '/portal') return NextResponse.next()
  // Exact public installation page; no access to private routes is granted.
  if (request.nextUrl.pathname === '/instalar') {
    const response = NextResponse.next()
    response.headers.set('Cache-Control', 'private, no-store')
    return response
  }
  // Exact public guest form route only; all internal/admin routes stay protected.
  if (request.nextUrl.pathname === '/pre-registro') {
    const response = NextResponse.next()
    response.headers.set('Cache-Control', 'private, no-store')
    return response
  }
  // The push webhook authenticates independently using a server-only secret.
  if (request.nextUrl.pathname === '/api/fivip-push') return NextResponse.next()

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!url || !anonKey) {
    return new NextResponse(
      'FIVIP V6: servicio no configurado.',
      { status: 503 }
    )
  }

  let response = NextResponse.next({ request })

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        )

        response = NextResponse.next({ request })

        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        )
      },
    },
  })

  function redirectTo(path: string) {
    const destination = request.nextUrl.clone()
    const exact=safeFazzilLink(path)
    destination.pathname = exact?exact.split('?')[0]:path
    destination.search = exact?'?'+exact.split('?')[1]:''
    if(path==='/login'){
      const next=safeFazzilLink(request.nextUrl.pathname+request.nextUrl.search)
      if(next)destination.searchParams.set('next',next)
    }

    const redirectResponse = NextResponse.redirect(destination)

    response.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie)
    })

    redirectResponse.headers.set('Cache-Control','private, no-store')
    return redirectResponse
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  const pathname = request.nextUrl.pathname
  const isLogin = pathname === '/login'
    const isAuthConfirm = pathname === '/auth/confirm'
const isRegister = pathname === '/registro'
const isRecovery = pathname === '/recuperar'

if (isAuthConfirm || isRegister || isRecovery) {
  return response
}

  // Customer screens are explicitly allowlisted; permissions are also checked on each page.
  const isClientRoute = ['/cliente','/cliente/remesas','/cliente/encomiendas','/cliente/solicitudes','/cliente/tasas','/cliente/cuenta','/cliente/membresia','/cliente/fazzil','/cliente/fazzil/acceso','/cliente/historial','/cliente/referidos','/cliente/tienda'].includes(pathname)

  if (!user || userError) {
    if (isLogin) return response
    return redirectTo('/login')
  }

  const { data: isAdmin, error: roleError } =
    await supabase.rpc('fivip_is_super_admin')

  if (roleError || typeof isAdmin !== 'boolean') {
    return new NextResponse(
      'No se pudieron verificar los permisos.',
      { status: 503 }
    )
  }

  // Acceso del SUPER ADMIN GENERAL

  if (isAdmin === true) {
    if (isLogin || pathname === '/') {
      return redirectTo(isLogin?safeFazzilLink(request.nextUrl.searchParams.get('next'),'manager')??'/dashboard':'/dashboard')
    }

    return response
  }

  // Verificar acceso privado de agentes

  const { data: agents, error: agentError } =
    await supabase.rpc('fivip_my_agent_access')

  if (agentError || !Array.isArray(agents)) {
    return new NextResponse(
      'No se pudieron verificar los permisos de agente.',
      { status: 503 }
    )
  }

  const agent = agents[0]

  if (agent) {

    if (pathname === '/agente') {
      return response
    }

    if (
      agent.agent_status === 'active' &&
      (pathname.startsWith('/agente/') || /^\/encomiendas\/documentos\/[0-9a-f-]{36}\/(declaracion|etiqueta|comprobante|guias)$/i.test(pathname))
    ) {
      return response
    }

    return redirectTo('/agente')
  }


  // Verificar acceso empresarial

  const { data: companies, error: companyError } =
    await supabase.rpc('fivip_my_company_access')

  if (companyError || !Array.isArray(companies)) {
    return new NextResponse(
      'No se pudieron verificar los permisos empresariales.',
      { status: 503 }
    )
  }

  const isCompanyUser = companies.length > 0

  // Acceso de socios empresariales

  if (isCompanyUser) {
  const isOwnRatesRoute = companies.some(
    (company) =>
      pathname === `/empresa/tasas/${company.company_id}`
  )

  // Only existing principal-company screens with their own server-side checks.
  const principalManager = companies.some(c => c.company_id === '4b3e0add-49d9-4657-9952-2ba6c3ee3c7a' && c.can_operate === true && ['owner', 'admin'].includes(c.company_role))
  const operationalRoutes = ['/empresa/comisiones','/empresa/billeteras','/empresa/deudas','/empresa/gastos','/empresa/finanzas','/empresa/remesas','/empresa/remesas/nueva','/empresa/remesas/historial','/empresa/remesas/solicitudes','/empresa/control','/empresa/control/operaciones']
  const isRemittanceDetail = /^\/empresa\/remesas\/historial\/(gestion|comprobante)\/[0-9a-f-]{36}$/i.test(pathname)
  const isOperationalRoute = principalManager && (operationalRoutes.includes(pathname) || isRemittanceDetail)
  if (pathname === '/empresa' || isOwnRatesRoute || isOperationalRoute) {
    return response
  }

  return redirectTo('/empresa')
}

  // Acceso de clientes particulares: cuenta confirmada y perfil propio.
  const { data: profile, error: profileError } = await supabase.from('customer_profiles').select('id').eq('id',user.id).maybeSingle()
  if (!user.email_confirmed_at || profileError || profile?.id!==user.id) {
    if (isLogin) return response
    return redirectTo('/login')
  }

  if ((isLogin && ['GET','HEAD'].includes(request.method)) || pathname === '/') {
    return redirectTo(isLogin?safeFazzilLink(request.nextUrl.searchParams.get('next'),'customer')??'/cliente':'/cliente')
  }

  if (isLogin) return response

  if (!isClientRoute) {
    return redirectTo('/cliente')
  }

  response.headers.set('Cache-Control','private, no-store')
  return response
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|fivip-sw\\.js|manifest\\.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
}
