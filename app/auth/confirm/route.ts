import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl

  const tokenHash = searchParams.get('token_hash')
  const type = searchParams.get('type')

  const supabase = await createClient()

  if (supabase && tokenHash && type === 'email') {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: 'email',
    })

    if (!error) {
      return NextResponse.redirect(
        new URL('/', request.url)
      )
    }
  }

  return NextResponse.redirect(
    new URL('/login?error=confirmacion', request.url)
  )
}
