import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { isCustomer } from '@/lib/customer-access'

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname
  const publicRoutes = ['/login','/registro','/recuperar','/auth/confirm']
  if(path==='/fivip-customer-sw.js') return NextResponse.next()
  if (path !== '/' && path !== '/cliente' && path !== '/cliente/remesas' && path !== '/cliente/tasas' && path !== '/cliente/solicitudes' && !publicRoutes.includes(path)) {
    return new NextResponse('Página no disponible', {status:404,headers:{'Cache-Control':'no-store'}})
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return new NextResponse('FIVIP PRO: portal pendiente de configuración.', {status:503,headers:{'Cache-Control':'no-store'}})
  let response=NextResponse.next({request})
  const db=createServerClient(url,key,{cookies:{
    getAll:()=>request.cookies.getAll(),
    setAll(values){values.forEach(({name,value})=>request.cookies.set(name,value));response=NextResponse.next({request});values.forEach(({name,value,options})=>response.cookies.set(name,value,options))}
  }})
  const toLogin=()=>{const next=request.nextUrl.clone();next.pathname='/login';next.search='';const out=NextResponse.redirect(next);response.cookies.getAll().forEach(c=>out.cookies.set(c));out.headers.set('Cache-Control','private, no-store');return out}
  if (!publicRoutes.includes(path) && !(await isCustomer(db))) return toLogin()
  // Opening the login URL again must resume an existing verified customer session.
  // Never redirect POST requests: server actions need their original endpoint.
  if (path === '/login' && (request.method === 'GET' || request.method === 'HEAD')) {
    if (await isCustomer(db)) {
      const next = request.nextUrl.clone()
      next.pathname = '/cliente'
      next.search = ''
      const out = NextResponse.redirect(next)
      response.cookies.getAll().forEach(c => out.cookies.set(c))
      out.headers.set('Cache-Control','private, no-store')
      return out
    }
  } else if (publicRoutes.includes(path)) await db.auth.getUser()
  response.headers.set('Cache-Control','private, no-store')
  return response
}
export const config={matcher:['/((?!_next/static|_next/image|manifest\\.webmanifest|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)']}
