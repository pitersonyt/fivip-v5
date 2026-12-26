'use client'
import {useEffect,useState} from 'react'
import {Download,Smartphone,Monitor,Share,CheckCircle2,ExternalLink,MoreVertical} from 'lucide-react'
import {installPlatform,installState,subscribeInstall,requestInstall,type InstallPlatform} from '@/lib/pwa-install'

export default function PwaInstallGuide(){
 const [platform,setPlatform]=useState<InstallPlatform>('desktop')
 const [standalone,setStandalone]=useState(false)
 const [ready,setReady]=useState(false)
 const [promptAvailable,setPromptAvailable]=useState(false)
 const [busy,setBusy]=useState(false)
 const [message,setMessage]=useState('')
 useEffect(()=>{
  const media=window.matchMedia('(display-mode: standalone)')
  const update=()=>{
   setPlatform(installPlatform(navigator.userAgent,navigator.maxTouchPoints))
   const state=installState()
   setStandalone(media.matches||Boolean((navigator as Navigator & {standalone?:boolean}).standalone)||state.installed)
   setPromptAvailable(Boolean(state.pending))
   setReady(true)
  }
  const unsubscribe=subscribeInstall(update)
  update()
  media.addEventListener?.('change',update)
  window.addEventListener('focus',update)
  return ()=>{unsubscribe();media.removeEventListener?.('change',update);window.removeEventListener('focus',update)}
 },[])
 async function install(){
  if(busy)return
  if(!installState().pending){document.getElementById('pasos-instalar')?.scrollIntoView({behavior:'smooth',block:'center'});return}
  setBusy(true);setMessage('')
  try{
   const result=await requestInstall()
   if(result==='accepted')setMessage('Solicitud de instalación aceptada. Busca el icono FIVIP PRO en tu dispositivo y ábrelo.')
   else if(result==='dismissed')setMessage('Puedes instalarla cuando quieras siguiendo los pasos de abajo.')
   else setMessage('Usa los pasos de instalación de tu navegador.')
  }catch{setMessage('El navegador no pudo mostrar la instalación. Sigue los pasos de abajo.')}
  finally{setBusy(false)}
 }
 return <section className="space-y-4">
  <div className="rounded-2xl border border-[#D4AF37]/40 bg-gradient-to-br from-[#302718] to-[#181818] p-5 sm:p-7">
   {standalone?<><p className="flex items-center gap-2 text-lg font-bold text-green-300"><CheckCircle2 size={23}/> FIVIP PRO está instalada</p><p className="mt-2 text-sm text-zinc-300">Continúa con la activación de notificaciones.</p></>:<>
    <button disabled={!ready||busy} onClick={()=>void install()} className="flex min-h-14 w-full items-center justify-center gap-3 rounded-xl bg-[#D4AF37] p-4 text-base font-bold text-black disabled:opacity-50"><Download size={22}/>{busy?'Abriendo instalación…':promptAvailable?'Instalar FIVIP PRO':'Cómo instalar FIVIP PRO'}</button>
    <p className="mt-3 text-center text-xs text-zinc-300">Gratis · Desde tu navegador · Sin descargar archivos externos</p>
   </>}
   {message&&<p className="mt-3 text-sm text-[#D4AF37]" role="status">{message}</p>}
  </div>
  {!standalone&&<section id="pasos-instalar" className="scroll-mt-4 rounded-2xl border border-zinc-800 bg-[#181818] p-5">
   <div className="flex items-center gap-2"><h2 className="text-lg font-bold">Instalación según tu dispositivo</h2></div>
   <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label="Seleccionar dispositivo">
    {([{key:'android',name:'Android',icon:Smartphone},{key:'ios',name:'iPhone',icon:Smartphone},{key:'desktop',name:'Computadora',icon:Monitor}] as const).map(item=><button key={item.key} aria-pressed={platform===item.key} onClick={()=>setPlatform(item.key)} className={'min-h-12 rounded-xl border px-1 py-2 text-xs font-semibold '+(platform===item.key?'border-[#D4AF37] bg-[#292216] text-[#D4AF37]':'border-zinc-700 text-zinc-300')}><item.icon className="mx-auto mb-1" size={18}/>{item.name}</button>)}
   </div>
   <ol className="mt-4 space-y-3 text-sm text-zinc-200">
    {platform==='android'?<><li>1. Abre este enlace en <strong>Google Chrome</strong>.</li><li>2. Pulsa el menú <MoreVertical size={16} className="inline text-[#D4AF37]"/> y selecciona <strong>Instalar aplicación</strong> o <strong>Añadir a pantalla de inicio</strong>.</li><li>3. Confirma y abre FIVIP PRO desde el icono nuevo.</li></>:platform==='ios'?<><li>1. Abre este enlace en <strong>Safari</strong>.</li><li>2. Pulsa <Share size={17} className="inline text-[#D4AF37]"/> Compartir y elige <strong>Añadir a pantalla de inicio</strong>.</li><li>3. Pulsa Añadir y abre FIVIP PRO desde el icono nuevo.</li><li className="text-xs text-zinc-400">Para recibir notificaciones web en iPhone o iPad, necesitas iOS/iPadOS 16.4 o posterior y abrir la app instalada.</li></>:<><li>1. Abre el enlace con <strong>Chrome o Microsoft Edge</strong>.</li><li>2. Pulsa el icono de instalación de la barra de direcciones o busca la opción de instalar la app en el menú del navegador.</li><li>3. Confirma y usa el icono de FIVIP PRO en tu equipo.</li></>}
   </ol>
   <p className="mt-4 flex items-start gap-2 rounded-xl bg-[#242424] p-3 text-xs text-zinc-300"><ExternalLink size={15} className="mt-0.5 shrink-0 text-[#D4AF37]"/>Si llegaste desde WhatsApp y no aparece la opción de instalar, abre este enlace en Chrome o Safari.</p>
  </section>}
 </section>
}
