'use client'
import {useRef,useState,useEffect} from 'react'
import {createClient} from '@/lib/supabase/client'
type Quote={gross_amount:number;destination_amount:number;plan_code:string;published_at:string}
type Beneficiary={id:string;alias:string|null;full_name:string;method:string;bank_name:string|null;bank_code:string|null;document_type:string|null;document_number:string|null;phone:string|null;email:string|null;account_type:string|null;account_number:string|null;network:string|null}
const banks=[["0102","Banco de Venezuela"],["0104","Venezolano de Crédito"],["0105","Mercantil"],["0108","Provincial"],["0114","Bancaribe"],["0115","Exterior"],["0128","Banco Caroní"],["0134","Banesco"],["0137","Sofitasa"],["0138","Banco Plaza"],["0146","Bangente"],["0151","BFC - Banco Fondo Común"],["0156","100% Banco"],["0157","DelSur"],["0163","Banco del Tesoro"],["0166","Banco Agrícola de Venezuela"],["0168","Bancrecer"],["0169","R4 (Mi Banco)"],["0171","Banco Activo"],["0172","Bancamiga"],["0173","Banco Internacional de Desarrollo"],["0174","Banplus"],["0175","Banco Digital de los Trabajadores (Bicentenario)"],["0177","BANFANB"],["0178","N58"],["0191","BNC"]]
const empty={full_name:'',bank_name:'',bank_code:'',document_type:'',document_number:'',phone:'',email:'',account_type:'',account_number:'',network:'',alias:''}
const options=(country:string,channel:string,currency:string)=>channel==='zelle'?['Zelle']:channel==='paypal'?['PayPal']:currency==='USDT'?['USDT']:country==='VE'?['Pago Móvil','Transferencia bancaria']:country==='CO'?['Llave Bre-B']:country==='PE'?['Yape','Transferencia bancaria']:country==='CR'?['SINPE','Transferencia bancaria']:country==='EU'?['SEPA']:['Transferencia bancaria']
export default function CustomerRequestForm({origin,destination,destinationCountry,destinationChannel,destinationCurrency,amount,mode,quote}:{origin:string;destination:string;destinationCountry:string;destinationChannel:string;destinationCurrency:string;amount:string;mode:string;quote:Quote}){
 const methods=options(destinationCountry,destinationChannel,destinationCurrency)
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[ready,setReady]=useState(false)
 const [saved,setSaved]=useState<Beneficiary[]>([]),[selected,setSelected]=useState(''),[method,setMethod]=useState(methods[0]),[fields,setFields]=useState(empty),[save,setSave]=useState(false),[contact,setContact]=useState(''),[frozen,setFrozen]=useState(false),[identifier,setIdentifier]=useState('email')
 const lock=useRef(false),id=useRef<string|null>(null)
 useEffect(()=>{if(!open)return;let live=true;async function load(){try{const db=createClient();const {data:{user}}=await db.auth.getUser();if(!user)return;const [p,b]=await Promise.all([db.from('customer_profiles').select('whatsapp,full_name,country,document_country,document_type,document_number').eq('id',user.id).maybeSingle(),db.from('fivip_customer_beneficiaries').select('*').eq('destination_id',destination).order('created_at',{ascending:false})]);if(!live)return;if(p.error||!p.data?.document_number||!p.data?.document_country||!p.data?.document_type||!p.data?.country||!p.data?.full_name||!/^\+[1-9][0-9]{6,14}$/.test(p.data?.whatsapp??'')){setError('Completa tu perfil antes de enviar.');return}setContact(p.data.whatsapp);setSaved((b.data??[]) as Beneficiary[]);setSelected((b.data??[]).some((x:Beneficiary)=>methods.includes(x.method))?'':'new');setReady(true);if(b.error)setError('No se pudieron cargar tus beneficiarios.')}catch{if(live)setError('No se pudo cargar tu perfil.')}}load();return()=>{live=false}},[open,destination])
 function put(key:keyof typeof empty,value:string){setFields(f=>({...f,[key]:value}))}
 function choose(value:string){setSelected(value);setSave(false);setError('');const b=saved.find(x=>x.id===value);if(!b){setFields(empty);setMethod(methods[0]);setIdentifier('email');return}setMethod(b.method);setIdentifier(b.email?'email':'phone');setFields({...empty,...Object.fromEntries(Object.keys(empty).map(k=>[k,String(b[k as keyof Beneficiary]??'')]))})}
 const field='mt-1 w-full min-w-0 rounded-xl border border-zinc-700 bg-[#101010] p-3 text-white'
 const input=(key:keyof typeof empty,label:string,pattern?:string,type='text')=><label className="block text-sm">{label}<input className={field} required type={type} pattern={pattern} maxLength={key==='full_name'?150:160} value={fields[key]} onChange={e=>put(key,e.target.value)}/></label>
 const bank=method==='Transferencia bancaria'||method==='Pago Móvil'
 const mobile=method==='Pago Móvil'
 const wallet=['Nequi','Daviplata','Yape','Plin','SINPE'].includes(method)
 async function send(e:React.FormEvent<HTMLFormElement>){
 e.preventDefault();if(lock.current||!ready||!selected||!methods.includes(method))return
 const name=fields.full_name.trim();if(name.length<3){setError('Ingresa el nombre completo del titular.');return}
 const details:Record<string,string>={}
 if(bank){details.bank_name=fields.bank_name.trim();if(destinationCountry==='VE'){details.bank_code=fields.bank_code;details.document_type=fields.document_type}details.document_number=fields.document_number.trim();if(mobile)details.phone=fields.phone;else{details.account_number=fields.account_number.trim();if(destinationCountry!=='VE')details.account_type=fields.account_type}}
 else if(wallet)details.phone=fields.phone
 else if(method==='Zelle'){details[identifier]=fields[identifier]}
 else if(method==='PayPal')details.email=fields.email
 else if(method==='USDT'){details.network=fields.network;details.account_number=fields.account_number}
 else {details.account_number=fields.account_number; if(method==='Llave Bre-B')details.account_type=fields.account_type}
 if(Object.values(details).some(v=>!v.trim())){setError('Completa todos los datos de recepción.');return}
 const labels:Record<string,string>={bank_name:'Banco',bank_code:'Código bancario',document_type:'Tipo de documento',document_number:'Documento',phone:'Celular',email:'Correo',account_number:'Cuenta / identificador',account_type:'Tipo de cuenta / llave',network:'Red'}
 const snapshot=Object.entries(details).map(([k,v])=>labels[k]+': '+v).join('\n')
 lock.current=true;setBusy(true);setError('');id.current??=crypto.randomUUID()
 try{const db=createClient();const {data:result,error:rpcError}=await db.rpc('fivip_prepare_customer_payment',{p_id:id.current,p_origin:origin,p_destination:destination,p_amount:amount,p_mode:mode,p_gross:quote.gross_amount,p_payout:quote.destination_amount,p_plan:quote.plan_code,p_published_at:quote.published_at,p_beneficiary_name:name,p_method:method,p_details:snapshot,p_contact:contact})
 if(rpcError||!result){setError('No se pudo preparar la remesa. Revisa los datos y la tasa vigente.');return}
 if(save&&selected==='new'){const {error:saveError}=await db.from('fivip_customer_beneficiaries').insert({destination_id:destination,country_code:destinationCountry,method,full_name:name,alias:fields.alias.trim()||null,...details});if(saveError){setError('Remesa preparada, pero no se pudo guardar el beneficiario. Consulta Mis solicitudes.');setFrozen(true);return}}
 window.location.assign('/cliente/solicitudes#'+String(result))
 }catch{setError('No se pudo confirmar. Revisa Mis solicitudes antes de reintentar.');setFrozen(true)}finally{lock.current=false;setBusy(false)}
 }
 if(!open)return <button type="button" onClick={()=>setOpen(true)} className="w-full rounded-xl bg-[#D4AF37] p-3 font-bold text-black">Continuar envío →</button>
 return <form onSubmit={send} className="space-y-3 rounded-xl border border-[#D4AF37]/40 p-4"><h3 className="font-bold text-[#D4AF37]">Datos del beneficiario</h3>
 <p className="text-xs text-zinc-400">Destino: {destinationCountry} · {destinationCurrency}</p>
 {!ready&&<a href="/cliente#cuenta" className="text-sm text-[#D4AF37]">Consultar mi perfil →</a>}
 <fieldset disabled={busy||frozen||!ready} className="space-y-3">
 {saved.some(b=>methods.includes(b.method))&&<div className="space-y-2"><p className="text-sm font-semibold">¿A quién le envías?</p>{saved.filter(b=>methods.includes(b.method)).map(b=><button type="button" key={b.id} aria-pressed={selected===b.id} onClick={()=>choose(b.id)} className={'w-full rounded-xl border p-3 text-left '+(selected===b.id?'border-[#D4AF37] bg-[#292216]':'border-zinc-700 bg-[#101010]')}><span className="block font-semibold">{b.alias||b.full_name}</span>{b.alias&&<span className="block text-sm">{b.full_name}</span>}<span className="block text-xs text-zinc-400">{b.method}{b.bank_name?' · '+b.bank_name:''}{b.phone?' · •••'+b.phone.slice(-4):b.account_number?' · •••'+b.account_number.slice(-4):''}</span></button>)}<button type="button" aria-pressed={selected==='new'} onClick={()=>choose('new')} className={'w-full rounded-xl border p-3 text-sm font-bold text-[#D4AF37] '+(selected==='new'?'border-[#D4AF37] bg-[#292216]':'border-zinc-700')}>+ Otra cuenta / Nuevo beneficiario</button></div>}
 {selected&&<>
 <label className="block text-sm">Método de recepción<select className={field} value={method} onChange={e=>{setMethod(e.target.value);setSelected('new');setFields(f=>({...empty,full_name:f.full_name}))}}>{methods.map(m=><option key={m}>{m}</option>)}</select></label>
 {input('full_name','Nombre completo del titular *')}
 {bank&&<>{destinationCountry==='VE'?<label className="block text-sm">Banco *<select required className={field} value={fields.bank_code} onChange={e=>{const b=banks.find(x=>x[0]===e.target.value);setFields(f=>({...f,bank_code:b?.[0]??'',bank_name:b?.[1]??''}))}}><option value="">Seleccionar banco</option>{banks.map(b=><option key={b[0]} value={b[0]}>{b.join(' - ')}</option>)}</select></label>:input('bank_name','Banco *')}
 {destinationCountry==='VE'&&<label className="block text-sm">Tipo de documento<select required className={field} value={fields.document_type} onChange={e=>put('document_type',e.target.value)}><option value="">Seleccionar</option>{['V','E','J','P','G'].map(x=><option key={x}>{x}</option>)}</select></label>}
 {input('document_number','Documento del titular *')}
 {mobile?input('phone','Celular afiliado (0412XXXXXXX) *','04[0-9]{9}','tel'):<>{destinationCountry!=='VE'&&<label className="block text-sm">Tipo de cuenta<select required className={field} value={fields.account_type} onChange={e=>put('account_type',e.target.value)}><option value="">Seleccionar</option>{['Ahorros','Corriente','Vista','Otra'].map(x=><option key={x}>{x}</option>)}</select></label>}{input('account_number','Número de cuenta *',destinationCountry==='VE'?'[0-9]{20}':undefined)}</>}</>}
 {wallet&&input('phone','Celular asociado *','[+]?[0-9]{7,15}','tel')}
 {method==='Zelle'&&<><label className="block text-sm">Identificación<select className={field} value={identifier} onChange={e=>setIdentifier(e.target.value)}><option value="email">Correo</option><option value="phone">Celular</option></select></label>{identifier==='email'?input('email','Correo Zelle *',undefined,'email'):input('phone','Celular Zelle (+1) *','[+]1[0-9]{10}','tel')}</>}
 {method==='PayPal'&&input('email','Correo PayPal *',undefined,'email')}
 {method==='USDT'&&<>{input('network','Red de recepción *')}{input('account_number','Dirección de billetera *')}</>}
 {method==='Llave Bre-B'&&<>{input('account_type','Tipo de llave *')}{input('account_number','Llave Bre-B *')}</>}
 {method==='SEPA'&&input('account_number','IBAN *')}
 {selected==='new'&&<><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={save} onChange={e=>setSave(e.target.checked)}/>Guardar beneficiario para próximos envíos</label>{save&&<label className="block text-sm">Alias opcional<input className={field} maxLength={80} value={fields.alias} onChange={e=>put('alias',e.target.value)}/></label>}</>}
 <p className="text-xs text-zinc-400">Contacto del remitente: {contact}</p>
 <button type="submit" className="w-full rounded-xl bg-[#D4AF37] p-3 font-bold text-black">{busy?'Preparando…':'Continuar al pago →'}</button></>}</fieldset>{error&&<p role="alert" className="text-sm text-red-300">{error}</p>}<a href="/cliente/solicitudes" className="text-xs text-zinc-400">Mis solicitudes</a></form>
}
