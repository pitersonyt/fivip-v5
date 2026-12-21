import RemittanceAnalytics from '@/components/remittance-analytics'
import {redirect} from 'next/navigation'
import {createClient} from '@/lib/supabase/server'
import NotificationBell from '@/components/notification-bell'
import {queueCount,OPEN_CUSTOMER_REQUESTS,PENDING_REMITTANCES,previousLimaDay} from '@/lib/remittance-queue'
import {BrandLogo} from '@/components/brand-logo'
import {ArrowLeftRight,History,Landmark,Wallet,Coins,Users,Receipt,TrendingUp,HandCoins,Contact,Inbox} from 'lucide-react'
const company='4b3e0add-49d9-4657-9952-2ba6c3ee3c7a'
export default async function Page({searchParams}:{searchParams:Promise<{desde?:string;hasta?:string}>}){
 const {desde,hasta}=await searchParams
 const db=await createClient();if(!db)throw Error('Servicio no disponible')
 const {data:{user}}=await db.auth.getUser();if(!user)redirect('/login')
 const {data,error}=await db.rpc('fivip_can_manage_company',{p_company_id:company})
 if(error||data!==true)redirect('/empresa')
 const admin=await db.rpc('fivip_is_super_admin')
 const legacy=!admin.error&&admin.data===true
 const yesterday=previousLimaDay(new Date())
 const [pending,remittances,receipts,closing]=await Promise.all([
 db.from('fivip_customer_remittance_requests').select('id',{count:'exact',head:true}).eq('company_id',company).in('status',[...OPEN_CUSTOMER_REQUESTS]),
 db.from('fivip_remittances').select('id',{count:'exact',head:true}).eq('company_id',company).in('status',[...PENDING_REMITTANCES]),
 db.from('fivip_agent_receipts').select('id',{count:'exact',head:true}).eq('company_id',company).eq('status','pending'),
 db.from('fivip_daily_cash_closings').select('id',{count:'exact',head:true}).eq('company_id',company).eq('close_day',yesterday)
 ])
 const work=[
 {name:'Solicitudes de clientes abiertas',count:queueCount(pending),href:'/empresa/remesas/solicitudes?estado=abiertas'},
 {name:'Remesas pendientes de pago o envío',count:queueCount(remittances),href:'/empresa/remesas/historial?estado=pending'},
 {name:'Recepciones de agentes pendientes',count:queueCount(receipts),href:'/empresa/billeteras?estado=pendientes'},
 {name:'Cierre de ayer pendiente de guardar',count:queueCount(closing)===null?null:queueCount(closing)===0?1:0,href:'/empresa/cierre-caja?fecha='+yesterday}
 ]
 const modules=[
 {name:'Solicitudes de clientes',description:queueCount(pending)===null?'Bandeja de remesas recibidas':queueCount(pending)+' solicitudes abiertas',href:'/empresa/remesas/solicitudes',icon:Inbox,legacy:false},
 {name:'Nueva remesa',description:'Cotizar y registrar envíos',href:'/empresa/remesas/nueva',icon:ArrowLeftRight,legacy:false},
 {name:'Historial de remesas',description:'Revisar, enviar y gestionar operaciones',href:'/empresa/remesas/historial',icon:History,legacy:false},
 {name:'Cuentas bancarias',description:'Cuentas, canales y referencias',href:'/bank-accounts',icon:Landmark,legacy:true},
 {name:'Liquidez bancaria',description:'Saldos por país y conciliación',href:'/empresa/liquidez',icon:Wallet,legacy:false},
 {name:'Cierre diario de caja',description:'Resumen e historial por moneda',href:'/empresa/cierre-caja',icon:History,legacy:false},
 {name:'Tasas de cambio',description:'Publicación y gestión de tasas',href:'/empresa/tasas/'+company,icon:Coins,legacy:false},
 {name:'Recepciones de agentes',description:'Zelle, euros y liquidaciones',href:'/empresa/billeteras',icon:Users,legacy:false},
 {name:'Comisiones de agentes',description:'Cierre quincenal automático en USDT',href:'/empresa/comisiones',icon:Coins,legacy:false},
 {name:'Panel de agentes',description:'Comisiones, saldos y actividad individual',href:'/empresa/agentes',icon:Contact,legacy:false},
 {name:'Deudas',description:'Préstamos, cobros, pagos e intereses',href:'/empresa/deudas',icon:HandCoins,legacy:false},
 {name:'Gastos',description:'Registro y anulación de gastos',href:'/empresa/gastos',icon:Receipt,legacy:false},
 {name:'Finanzas y rentabilidad',description:'Consolidado USDT y reportes',href:'/empresa/finanzas',icon:TrendingUp,legacy:false}
 ]
 return <main className="fivip-responsive min-h-dvh bg-[#101010] p-3 text-white sm:p-8"><div className="mx-auto max-w-6xl space-y-5">
 <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 sm:flex sm:flex-wrap sm:justify-between"><a href="/empresa" className="col-span-2 text-sm text-[#D4AF37] sm:col-span-1">← Panel empresarial</a><BrandLogo/><NotificationBell/></header>
 <section className="rounded-2xl border border-[#D4AF37]/40 bg-[#181818] p-5"><p className="text-sm font-semibold text-[#D4AF37]">FIVIP PRO · OPERACIONES</p><h1 className="mt-2 text-3xl font-bold">Remesas</h1><p className="mt-2 text-sm text-zinc-400">Gestiona operaciones, agentes, cuentas y finanzas desde un solo lugar.</p></section>
 <section className="rounded-2xl border border-zinc-800 bg-[#181818] p-4 sm:p-5"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold text-lg">Pendientes operativos</h2><a href="/empresa/remesas" className="text-sm text-[#D4AF37]">Actualizar</a></div><div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">{work.map(w=><a key={w.name} href={w.href} className="min-w-0 rounded-xl border border-zinc-700 bg-[#202020] p-3 hover:border-[#D4AF37]" aria-label={w.name+': '+(w.count??'No disponible')}><p className="text-xs text-zinc-300">{w.name}</p><p className={'mt-2 text-2xl font-bold tabular-nums '+(w.count===null?'text-zinc-400':w.count>0?'text-amber-300':'text-green-400')}>{w.count??'—'}</p><p className="mt-1 text-xs text-[#D4AF37]">Revisar →</p></a>)}</div><p className="mt-3 text-xs text-zinc-400">Conteos de toda la empresa; una solicitud puede estar vinculada a una remesa. No se suman entre sí.</p></section>
 <div className="fivip-module-grid grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4">{modules.map(m=>{const Icon=m.icon,enabled=!m.legacy||legacy;const body=<><Icon className="mx-auto mb-3 h-8 w-8 text-[#D4AF37]"/><p className="font-bold">{m.name}</p><p className="mt-2 text-xs text-zinc-400">{m.description}</p><p className={'mt-3 text-xs '+(m.legacy?'text-amber-400':'text-green-400')}>{m.legacy?(enabled?'Acceso anterior · migración pendiente':'Migración pendiente'):'Disponible'}</p></>;const cls='rounded-xl border border-zinc-700 bg-[#181818] p-3 text-center sm:p-4';return enabled?<a key={m.href} href={m.href} className={cls+' hover:border-[#D4AF37]/60'}>{body}</a>:<div key={m.href} className={cls}>{body}</div>})}</div>
 <RemittanceAnalytics desde={desde} hasta={hasta}/>
 <p className="text-xs text-zinc-500">Las pantallas anteriores conservan sus permisos originales mientras se verifica la migración empresarial. No se ha ampliado el acceso a datos de otras empresas.</p>
 </div></main>
}
