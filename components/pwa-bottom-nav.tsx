'use client'
import { House, LayoutGrid, Wallet, Headset, UserCircle } from 'lucide-react'
const items=[{label:'Inicio',href:'#inicio',icon:House},{label:'Servicios',href:'#servicios',icon:LayoutGrid},{label:'Puntos',href:'#puntos',icon:Wallet},{label:'Ayuda',href:'#soporte',icon:Headset},{label:'Cuenta',href:'#cuenta',icon:UserCircle}]
export function BottomNav({role}:{role:'cliente'}){return <nav aria-label="Menú de cliente" className="fivip-bottom-nav print:hidden"><div className="fivip-bottom-nav-items" style={{gridTemplateColumns:'repeat(5,minmax(0,1fr))'}}>{items.map(({label,href,icon:Icon})=><a key={href} href={href} className="fivip-bottom-nav-link"><Icon size={22} aria-hidden="true"/><span>{label}</span></a>)}</div></nav>}
