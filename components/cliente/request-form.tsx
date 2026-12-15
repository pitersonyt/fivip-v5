'use client'
import { useRef,useState } from 'react'
import { createClient } from '@/lib/supabase/client'
const countries=[["PE","🇵🇪 Perú","+51"],["VE","🇻🇪 Venezuela","+58"],["CL","🇨🇱 Chile","+56"],["CO","🇨🇴 Colombia","+57"],["US","🇺🇸 Estados Unidos","+1"],["ES","🇪🇸 España","+34"],["AR","🇦🇷 Argentina","+54"],["MX","🇲🇽 México","+52"],["CR","🇨🇷 Costa Rica","+506"],["EC","🇪🇨 Ecuador","+593"],["PA","🇵🇦 Panamá","+507"],["BR","🇧🇷 Brasil","+55"],["BO","🇧🇴 Bolivia","+591"],["UY","🇺🇾 Uruguay","+598"],["PY","🇵🇾 Paraguay","+595"],["DO","🇩🇴 Rep. Dominicana","+1"],["CA","🇨🇦 Canadá","+1"],["PT","🇵🇹 Portugal","+351"],["IT","🇮🇹 Italia","+39"],["FR","🇫🇷 Francia","+33"],["DE","🇩🇪 Alemania","+49"],["GB","🇬🇧 Reino Unido","+44"],["NL","🇳🇱 Países Bajos","+31"],["BE","🇧🇪 Bélgica","+32"],["CH","🇨🇭 Suiza","+41"],["AU","🇦🇺 Australia","+61"]] as const
function contactNumber(prefix:string,number:string){return prefix+number.replace(/[^0-9]/g,'')}
type Quote={gross_amount:number;destination_amount:number;plan_code:string;published_at:string}
export default function CustomerRequestForm({origin,destination,amount,mode,quote}:{origin:string;destination:string;amount:string;mode:string;quote:Quote}){
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[done,setDone]=useState(''),[error,setError]=useState('')
 const [frozen,setFrozen]=useState(false)
 const [country,setCountry]=useState('PE'),[phone,setPhone]=useState('')
 const prefix=countries.find(c=>c[0]===country)?.[2]??'+51'
 const lock=useRef(false),id=useRef<string|null>(null)
 async function send(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();if(lock.current||done)return
  const contact=contactNumber(prefix,phone)
  if(!/^[+][1-9][0-9]{6,14}$/.test(contact)||!phone.trim()){setError('Selecciona el país e introduce un número de celular válido.');return}
  const data=new FormData(e.currentTarget);lock.current=true;setBusy(true);setError('')
  id.current??=crypto.randomUUID()
  try{
   const {data:result,error}=await createClient().rpc('fivip_submit_customer_remittance_request',{
    p_id:id.current,p_origin:origin,p_destination:destination,p_amount:amount,p_mode:mode,
    p_gross:quote.gross_amount,p_payout:quote.destination_amount,p_plan:quote.plan_code,p_published_at:quote.published_at,
    p_beneficiary_name:String(data.get('beneficiary')??''),p_method:String(data.get('method')??''),
    p_details:String(data.get('details')??''),p_contact:contact})
   if(error||!result){setError(error?.message?.includes('cotizacion cambio')?'La tasa cambió. Actualiza la página y vuelve a cotizar.':'No se pudo confirmar la solicitud. Revisa los datos y reintenta.');return}
   setDone(String(result))
  }catch{setError('No se pudo confirmar. Reintenta con los mismos datos para evitar duplicados.');setFrozen(true)}finally{lock.current=false;setBusy(false)}
 }
 const field='mt-2 w-full rounded-xl border border-zinc-700 bg-[#101010] p-3 text-white'
 if(done)return <div role="status" className="space-y-2 rounded-xl border border-green-600 p-4"><p className="font-bold text-green-300">Solicitud recibida por FIVIP</p><p className="text-xs break-all">Código: {done}</p><p className="text-sm">Pendiente de revisión. No realices ningún depósito hasta recibir instrucciones.</p><a href="/cliente/solicitudes" className="block font-bold text-[#D4AF37]">Ver mis solicitudes →</a></div>
 if(!open)return <button type="button" onClick={()=>setOpen(true)} className="w-full rounded-xl bg-[#D4AF37] p-3 font-bold text-black">Continuar envío</button>
 return <form onSubmit={send} className="space-y-3 rounded-xl border border-[#D4AF37]/40 p-4">
 <h3 className="font-bold text-[#D4AF37]">3. Datos del beneficiario</h3>
 <p className="text-xs text-zinc-300">Solicitud de envío, pendiente de revisión. No se ha recibido ningún pago.</p>
 <fieldset disabled={busy} className="space-y-3">
 <label className="block text-sm">Nombre completo<input name="beneficiary" className={field} minLength={3} maxLength={150} required readOnly={frozen}/></label>
 <label className="block text-sm">Método de entrega<input name="method" className={field} minLength={2} maxLength={100} placeholder="Transferencia bancaria, pago móvil, Zelle..." required readOnly={frozen}/></label>
 <label className="block text-sm">Datos para recibir<textarea name="details" className={field} minLength={5} maxLength={1500} rows={4} placeholder="Banco, número de cuenta, documento y teléfono, según corresponda." required readOnly={frozen}/></label>
 <div className="space-y-2">
 <p className="text-sm font-medium">Tu WhatsApp</p>
 <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2">
 <label className="min-w-0 text-xs text-zinc-400">País / prefijo<select aria-label="País y prefijo telefónico" className={field+' min-w-0 px-2 text-sm'} value={country} onChange={e=>setCountry(e.target.value)} disabled={frozen}>{countries.map(([iso,label,code])=><option key={iso} value={iso}>{label} {code}</option>)}</select></label>
 <label className="min-w-0 text-xs text-zinc-400">Número de celular<input name="phone" type="tel" inputMode="tel" autoComplete="tel-national" className={field+' min-w-0 px-2 text-sm'} value={phone} onChange={e=>setPhone(e.target.value.replace(/[^0-9]/g,'').slice(0,15-prefix.length+1))} placeholder={country==='PE'?'999 999 999':'Número local'} required readOnly={frozen}/></label>
 </div>
 <p className="text-xs text-zinc-400">Escribe tu número sin repetir el prefijo del país. {phone&&<span className="text-[#D4AF37]">WhatsApp: {contactNumber(prefix,phone)}</span>}</p>
 </div>
 <button type="submit" disabled={busy} className="w-full rounded-xl bg-[#D4AF37] p-3 font-bold text-black disabled:opacity-50">{busy?'Enviando…':'Enviar solicitud a FIVIP'}</button>
 </fieldset>{error&&<p role="alert" className="text-sm text-red-300">{error}</p>}</form>
}
