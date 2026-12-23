export type ShippingCharge = {
  shipment_id:string
  flete_usd:number|null
  flete_pen:number|null
  cargo_fob_usd:number|null
  cargo_fob_pen:number|null
  total_usd:number|null
  total_pen:number|null
  paid_usd:number
  balance_usd:number|null
}
const money=(n:number|null,c='US$')=>n===null||!Number.isFinite(Number(n))?'Por confirmar':c+' '+Number(n).toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:2})

export function ShippingChargeSummary({charge,returned=false}:{charge?:ShippingCharge;returned?:boolean}){
 if(!charge)return <p className="text-xs text-zinc-400">Importe y pagos no disponibles por ahora.</p>
 const complete=charge.total_usd!==null&&charge.total_usd>0&&charge.balance_usd!==null&&charge.balance_usd<=0
 const known=charge.balance_usd!==null&&charge.total_usd!==null
 const status=returned?'Encomienda devuelta':!known?'Saldo por confirmar':complete?'Pago completo':charge.paid_usd>0?'Pago parcial':'Pendiente de pago'
 return <section aria-label="Importe y pagos de la encomienda" className="grid gap-3 rounded-xl border border-[#D4AF37]/35 bg-[#151515] p-3">
  <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Importe y pagos</h3><span className={'rounded-lg px-2 py-1 text-xs font-semibold '+(complete&&!returned?'bg-green-950 text-green-300':'bg-[#292318] text-amber-300')}>{status}</span></div>
  {charge.cargo_fob_usd!==null&&<dl className="grid gap-2 text-sm text-zinc-300">
   <div className="flex justify-between gap-2"><dt>Flete</dt><dd className="text-right">{money(charge.flete_usd)}{charge.flete_pen!==null&&<span className="block text-xs">{money(charge.flete_pen,'S/')}</span>}</dd></div>
   <div className="flex justify-between gap-2"><dt>Cargo FOB</dt><dd className="text-right">{money(charge.cargo_fob_usd)}{charge.cargo_fob_pen!==null&&<span className="block text-xs">{money(charge.cargo_fob_pen,'S/')}</span>}</dd></div>
  </dl>}
  <div className="flex items-center justify-between gap-3 border-t border-zinc-700 pt-3"><span className="text-sm text-zinc-300">Total registrado</span><div className="text-right"><p className="text-xl font-bold text-[#D4AF37]">{money(charge.total_usd)}</p>{charge.total_pen!==null&&<p className="text-sm">{money(charge.total_pen,'S/')}</p>}</div></div>
  <div className="grid grid-cols-2 gap-2 text-sm">
   <div className="rounded-lg border border-zinc-700 p-2"><p className="text-xs text-zinc-400">Pagos registrados</p><p className="mt-1 font-semibold text-green-300">{money(charge.paid_usd)}</p></div>
   <div className="rounded-lg border border-zinc-700 p-2"><p className="text-xs text-zinc-400">Saldo pendiente</p><p className="mt-1 font-semibold text-amber-300">{returned?'Consultar con FIVIP':money(charge.balance_usd)}</p></div>
  </div>
  <p className="text-xs text-zinc-400">Se muestran los pagos registrados por FIVIP y su saldo equivalente en dólares. Si ya pagaste y todavía no figura, contacta con soporte.</p>
 </section>
}
