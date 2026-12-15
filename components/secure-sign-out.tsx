'use client'
import { useState, type ReactNode } from 'react'
import { signOut } from '@/app/actions/auth'
import { createClient } from '@/lib/supabase/client'

export function SecureSignOut({ children }: { children: ReactNode }) {
  const [busy, setBusy] = useState(false)
  const [warning, setWarning] = useState(false)

  async function disconnectDevice() {
    if (!('serviceWorker' in navigator)) return
    const reg = await navigator.serviceWorker.getRegistration('/')
    if (!reg) return
    const notifications = await reg.getNotifications().catch(() => [])
    notifications.forEach(n => n.close())
    if (!('PushManager' in window)) return
    const sub = await reg.pushManager.getSubscription()
    if (!sub) return
    const db = createClient()
    const { data: { user } } = await db.auth.getUser()
    // Remove the current account's server registration and the local endpoint.
    // Both operations are attempted independently.
    const [removed, unsubscribed] = await Promise.allSettled([
      user ? db.from('fivip_push_devices').delete().eq('user_id', user.id).eq('endpoint', sub.endpoint).then(r => { if (r.error) throw r.error }) : Promise.reject(Error('No session')),
      sub.unsubscribe(),
    ])
    if (removed.status === 'rejected' && (unsubscribed.status === 'rejected' || !unsubscribed.value)) throw Error('Push cleanup failed')
  }

  async function close() {
    if (busy) return
    setBusy(true)
    setWarning(false)
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      await Promise.race([
        disconnectDevice(),
        new Promise<never>((_, reject) => { timer = setTimeout(() => reject(Error('Timeout')), 7000) }),
      ])
    } catch {
      setWarning(true)
      setBusy(false)
      return
    } finally {
      if (timer) clearTimeout(timer)
    }
    await signOut()
  }

  return <form action={close}>
    <fieldset disabled={busy} className="contents">{children}</fieldset>
    {busy && <span role="status" className="sr-only">Cerrando sesión</span>}
    {warning && <div role="alert" className="mt-2 max-w-xs text-xs text-amber-300">
      No se pudo confirmar la desconexión de avisos. Reintenta o desactiva las notificaciones de FIVIP en el navegador antes de compartir el dispositivo.
      <button type="button" className="mt-2 block underline" onClick={() => { void signOut() }}>Cerrar sesión de todos modos</button>
    </div>}
  </form>
}
