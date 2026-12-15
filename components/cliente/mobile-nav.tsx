import {
  House,
  Wallet,
  LayoutGrid,
  UserCircle,
} from 'lucide-react'

const items = [
  { name: 'Inicio', href: '#inicio', icon: House },
  { name: 'Puntos', href: '#puntos', icon: Wallet },
  { name: 'Servicios', href: '#servicios', icon: LayoutGrid },
  { name: 'Mi cuenta', href: '#cuenta', icon: UserCircle },
]

export function MobileNav() {
  return (
    <nav
      aria-label="Navegacion del cliente"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-[#D4AF37]/30 bg-[#101010] pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <div className="mx-auto grid max-w-lg grid-cols-4 px-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
        {items.map(({ name, href, icon: Icon }) => (
          <a
            key={name}
            href={href}
            className="flex min-h-16 flex-col items-center justify-center gap-1 px-1 py-2 text-center text-[#D4AF37] active:bg-[#292216]"
          >
            <Icon className="h-6 w-6" />
            <span className="text-[11px] font-medium">
              {name}
            </span>
          </a>
        ))}
      </div>
    </nav>
  )
}
