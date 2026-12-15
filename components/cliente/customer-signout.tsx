'use client'
import {useState} from 'react'
import {createClient} from '@/lib/supabase/client'
import {signOut} from '@/app/actions/auth'
export default function CustomerSignOut(){const [busy,setBusy]=useState(false);async function leave(){if(busy)return;setBusy(true);try{if('serviceWorker' in navigator){const sub=await (await navigator.serviceWorker.getRegistration('/'))?.pushManager.getSubscription();if(sub){const db=createClient();const {data:{user}}=await db.auth.getUser();if(user)await db.from('fivip_push_devices').delete().eq('user_id',user.id).eq('endpoint',sub.endpoint);await sub.unsubscribe()}}}catch{}await signOut()}return <button type="button" disabled={busy} onClick={()=>void leave()} className="mx-auto flex min-h-11 items-center gap-2 rounded-xl border border-zinc-700 px-5 py-3 text-sm text-zinc-300">{busy?'Cerrando…':'Cerrar sesión'}</button>}
