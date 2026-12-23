import { formatPen, SHIPMENT_PRICE_USD_PER_KG } from '@/lib/encomiendas'
import type { ShippingContext } from '@/components/cliente/shipping-request'

type TariffContext = Pick<ShippingContext, 'standard_pen' | 'premium_pen' | 'premium' | 'premium_kg'>

function pen(amount: number | null) {
  return typeof amount === 'number' && Number.isFinite(amount) && amount > 0
    ? formatPen(amount)
    : 'Tasa por confirmar'
}

export function ShippingTariff({ context }: { context: TariffContext | null }) {
  const standard = context?.standard_pen ?? null
  const premium = context?.premium_pen ?? null
  const minimumPen = typeof standard === 'number' && Number.isFinite(standard) && standard > 0
    ? standard / SHIPMENT_PRICE_USD_PER_KG * 5
    : null
  return (
    <section aria-labelledby="shipping-tariff-title" className="grid gap-4 rounded-2xl border border-[#D4AF37]/40 bg-[#191919] p-4">
      <div>
        <h2 id="shipping-tariff-title" className="text-lg font-bold text-[#D4AF37]">Tarifas de encomiendas</h2>
        <p className="mt-1 text-sm text-zinc-300">Perú → Venezuela · Flete por kilo facturable</p>
        <p className="mt-1 text-xs text-zinc-300">{typeof standard === 'number' && Number.isFinite(standard) && standard > 0 ? 'Tasa: S/ '+(standard / SHIPMENT_PRICE_USD_PER_KG).toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:8})+' por dólar · Sin recargo cambiario.' : 'Conversión a soles sin recargo cambiario. Tasa pendiente.'}</p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-zinc-700 bg-[#111] p-3">
          <h3 className="text-sm font-semibold">Standard</h3>
          <p className="mt-2 text-xl font-bold text-[#D4AF37]">US$ {SHIPMENT_PRICE_USD_PER_KG}<span className="text-xs font-normal text-zinc-300"> / kg</span></p>
          <p className="mt-1 text-sm font-semibold">{pen(standard)}{standard != null && standard > 0 ? ' / kg' : ''}</p>
        </div>
        <div className="rounded-xl border border-[#D4AF37]/40 bg-[#292318] p-3">
          <h3 className="text-sm font-semibold">Premium</h3>
          <p className="mt-2 text-xl font-bold text-[#D4AF37]">US$ {SHIPMENT_PRICE_USD_PER_KG - 1}<span className="text-xs font-normal text-zinc-300"> / kg</span></p>
          <p className="mt-1 text-sm font-semibold">{pen(premium)}{premium != null && premium > 0 ? ' / kg' : ''}</p>
        </div>
      </div>
      <p className="text-xs text-zinc-300">Premium: US$1 de descuento por kilo, hasta 10 kg por ciclo mensual; luego se aplica la tarifa Standard.{context?.premium ? ' Te quedan ' + context.premium_kg + ' kg con descuento.' : ''}</p>
      <div className="rounded-xl border border-zinc-700 p-3">
        <h3 className="font-semibold">Cargo por valor declarado (FOB)</h3>
        <p className="mt-1 font-bold text-[#D4AF37]">1% del valor FOB · mínimo US$ 5 por paquete</p>
        {minimumPen !== null && <p className="mt-1 text-sm text-zinc-300">Mínimo referencial en soles: {pen(minimumPen)}</p>}
        <p className="mt-2 text-xs text-zinc-300">Se cobra el mayor importe entre el 1% del valor de los artículos declarados y US$5. Ejemplo: FOB US$100 → US$5; FOB US$800 → US$8.</p>
      </div>
      <details className="rounded-xl border border-zinc-700 p-3 text-sm text-zinc-300">
        <summary className="cursor-pointer font-semibold text-white">Cómo se calcula el total y otros cargos</summary>
        <ul className="mt-3 grid gap-2 list-disc pl-4">
          <li>Se usa el mayor entre el peso físico y el volumétrico, redondeado al kilo superior por paquete.</li>
          <li>Flete más cargo FOB. La entrega a domicilio (Premium) y los electrónicos requieren confirmación previa de cobertura, admisión y condiciones. Los cargos adicionales, si corresponden, se informarán antes de contratar.</li>
          <li>Los importes en soles son referenciales y se actualizan con la tasa de FIVIP.</li>
        </ul>
      </details>
      <p className="text-sm text-zinc-300">No necesitas pesar ni medir el paquete para pre-registrarlo. Confirmaremos el importe final en almacén antes de cobrar. El pre-registro es gratuito.</p>
    </section>
  )
}
