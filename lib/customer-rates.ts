export type CustomerRate = {published_at:string;country_code:string;currency_code:string;payment_channel:string;plan_code:string;rate_ves:number|string}
const labels:Record<string,string>={
'PE:PEN:general':'🇵🇪 Perú · Soles (PEN)','CL:CLP:general':'🇨🇱 Chile · Pesos (CLP)','US:USD:general':'🇺🇸 Estados Unidos · USD','EU:EUR:general':'🇪🇺 Europa · Euros (EUR)','MX:MXN:general':'🇲🇽 México · Pesos (MXN)','CR:CRC:general':'🇨🇷 Costa Rica · Colones (CRC)','ZZ:USD:paypal':'PayPal · USD','EC:USD:general':'🇪🇨 Ecuador · USD','AR:ARS:general':'🇦🇷 Argentina · Pesos (ARS)','PA:USD:general':'🇵🇦 Panamá · USD','CO:COP:general':'🇨🇴 Colombia · Pesos (COP)','ZZ:USDT:general':'USDT'
}
export const rateKey=(r:CustomerRate)=>r.country_code+':'+r.currency_code+':'+r.payment_channel
export const rateLabel=(r:CustomerRate)=>labels[rateKey(r)]??(r.country_code+' · '+r.currency_code+' · '+r.payment_channel)
export function orderedRates(rates:CustomerRate[]){return [...rates].filter(r=>Number.isFinite(Number(r.rate_ves))&&Number(r.rate_ves)>0).sort((a,b)=>{const i=Object.keys(labels).indexOf(rateKey(a)),j=Object.keys(labels).indexOf(rateKey(b));return (i<0?999:i)-(j<0?999:j)})}
export const formatRate=(n:number)=>n.toLocaleString('es-PE',{maximumFractionDigits:8})
