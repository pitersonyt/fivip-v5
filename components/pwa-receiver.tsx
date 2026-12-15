'use client'
import {useEffect} from 'react'
import {FIVIP_WORKER_PATH} from '@/lib/pwa-config'
export function PwaReceiver(){
 useEffect(()=>{
  if(!('serviceWorker' in navigator)||!window.isSecureContext)return
  const register=()=>{void navigator.serviceWorker.register(FIVIP_WORKER_PATH,{scope:'/',updateViaCache:'none'}).catch(()=>{})}
  if(document.readyState==='complete')register()
  else window.addEventListener('load',register,{once:true})
  return()=>window.removeEventListener('load',register)
 },[])
 return null
}
