'use client'
import {useEffect,useState} from 'react'
import {usePathname} from 'next/navigation'
import Link from 'next/link'
import {House,Wallet,LayoutGrid,UserCircle,ArrowLeftRight,History,ChartNoAxesCombined,Coins,Headset,Send} from 'lucide-react'
type Role='cliente'|'agente'|'empresa'
const menus={
 cliente:[{label:'Inicio',href:'#inicio',icon:House},{label:'Servicios',href:'#servicios',icon:LayoutGrid},{label:'Puntos',href:'#puntos',icon:Wallet},{label:'Ayuda',href:'#soporte',icon:Headset},{label:'Cuenta',href:'/cliente/cuenta',icon:UserCircle}],
 agente:[{label:'Inicio',href:'/agente',icon:House},{label:'Remesas',href:'/agente/remesas',icon:Send},{label:'Tasas',href:'/agente/tasas',icon:Coins},{label:'Billetera',href:'/agente/billetera',icon:Wallet}],
 empresa:[{label:'Inicio',href:'/empresa',icon:House},{label:'Remesas',href:'/empresa/remesas',icon:ArrowLeftRight},{label:'Historial',href:'/empresa/remesas/historial',icon:History},{label:'Agentes',href:'/empresa/billeteras',icon:Wallet},{label:'Finanzas',href:'/empresa/finanzas',icon:ChartNoAxesCombined}]
}
export function BottomNav({role}:{role:Role}){
 const pathname=usePathname()
 const [hash,setHash]=useState('')
 useEffect(()=>{const read=()=>setHash(window.location.hash);read();window.addEventListener('hashchange',read);return()=>window.removeEventListener('hashchange',read)},[])
 const items=menus[role]
 const current=role==='empresa'&&pathname.startsWith('/remittances')?pathname.startsWith('/remittances/historial')?'/empresa/remesas/historial':'/empresa/remesas':pathname
 const active=role==='cliente'?(pathname==='/cliente/cuenta'?'/cliente/cuenta':(hash||'#inicio')):items.map(i=>i.href).filter(h=>current===h||current.startsWith(h+'/')).sort((a,b)=>b.length-a.length)[0]
 return <nav aria-label={'Menú de '+role} className="fivip-bottom-nav print:hidden"><div className="fivip-bottom-nav-items" style={{gridTemplateColumns:'repeat('+items.length+',minmax(0,1fr))'}}>{items.map(({label,href,icon:Icon})=>{
 const selected=active===href,cls='fivip-bottom-nav-link'+(selected?' is-active':'')
 const content=<><Icon size={22} aria-hidden="true"/><span>{label}</span></>
 return href.startsWith('#')?<a key={href} href={href} aria-current={selected?'location':undefined} className={cls} onClick={()=>setHash(href)}>{content}</a>:<Link key={href} href={href} prefetch={false} aria-current={selected?'page':undefined} className={cls}>{content}</Link>
 })}</div></nav>
}
