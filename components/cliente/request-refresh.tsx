'use client'
import {useEffect} from 'react'
import {useRouter} from 'next/navigation'
export default function CustomerRequestRefresh(){const router=useRouter();useEffect(()=>{const update=()=>{if(document.visibilityState==='visible')router.refresh()};const timer=setInterval(update,15000);window.addEventListener('focus',update);return()=>{clearInterval(timer);window.removeEventListener('focus',update)}},[router]);return null}
