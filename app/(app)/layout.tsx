import { BottomNav } from '@/components/pwa-bottom-nav'
import NotificationBell from '@/components/notification-bell'

import { redirect } from 'next/navigation'
import { AppSidebar } from '@/components/layout/app-sidebar'
import { MobileNav } from '@/components/layout/mobile-nav'
import { UserMenu } from '@/components/layout/user-menu'
import { BrandLogo } from '@/components/brand-logo'
import { createClient } from '@/lib/supabase/server'

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createClient()

  if (!supabase) {
    throw new Error('Supabase V6 no configurado.')
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (!user || userError) {
    redirect('/login')
  }

  const { data: isAdmin, error: roleError } =
    await supabase.rpc('fivip_is_super_admin')

  if (roleError || typeof isAdmin !== 'boolean') {
    throw new Error('No se pudieron verificar los permisos.')
  }

  if (isAdmin !== true) {
    redirect('/cliente')
  }

  const email = user.email ?? null
  const principalAccess = await supabase.rpc('fivip_can_manage_company', { p_company_id: '4b3e0add-49d9-4657-9952-2ba6c3ee3c7a' })
  const showOperationalNav = !principalAccess.error && principalAccess.data === true

  return (
    <div className={"dark fivip-admin min-h-dvh bg-background text-foreground"+(showOperationalNav?" fivip-nav-shell":"")}>

      <AppSidebar email={email} />

      <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-sidebar-border bg-sidebar px-4 lg:hidden">
        <MobileNav footer={<UserMenu email={email} />} />
        <BrandLogo /><NotificationBell />
      </header>

      <div className="lg:pl-64">
        <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
      {showOperationalNav && <BottomNav role="empresa" /> }

    </div>
  )
}
