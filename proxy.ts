
import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function proxy(request: NextRequest) {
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
    destination.pathname = path
    destination.search = ''

    const redirectResponse = NextResponse.redirect(destination)

    response.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie)
    })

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

  const isClientRoute =
    pathname === '/cliente' ||
    pathname.startsWith('/cliente/')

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

  if (isLogin || pathname === '/') {
    return redirectTo(
      isAdmin ? '/dashboard' : '/cliente'
    )
  }

  if (!isAdmin && !isClientRoute) {
    return redirectTo('/cliente')
  }

  return response
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
}
