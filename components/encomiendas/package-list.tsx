'use client'

import { useId, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ComputedField, TextField } from '@/components/forms/form-fields'
import { MAX_PACKAGES, VOLUMETRIC_DIVISOR, SHIPMENT_PRICE_USD_PER_KG, SHIPMENT_PEN_MARGIN, adjustedShipmentPenRate, billableWeight, formatKg, formatBillableKg, formatUsd, formatPen, volumetricWeight } from '@/lib/encomiendas'
import type { ShipmentQuoteRate } from '@/lib/encomiendas-data'

type PackageRow = { key: number; ancho: string; largo: string; alto: string; peso: string }
type Dimension = Exclude<keyof PackageRow, 'key'>

const emptyRow = (key: number): PackageRow => ({ key, ancho: '', largo: '', alto: '', peso: '' })

function measures(row: PackageRow) {
  const fisico = row.peso === '' ? null : Number(row.peso) || 0
  const volumetrico = volumetricWeight(Number(row.ancho), Number(row.largo), Number(row.alto))
  return { fisico, volumetrico, facturable: billableWeight(fisico, volumetrico) }
}

export function PackageList({
  initialCount = 1,
  requireMeasures = false,
  initialCustomer,
  onCountChange,
  quoteRate = null,
  members,
}: {
  members: {cliente:string; nombre:string; disponibles:number}[] | null
  initialCount?: number
  requireMeasures?: boolean
  initialCustomer?: string
  onCountChange?: (count: number) => void
  quoteRate?: ShipmentQuoteRate | null
}) {
  const baseId = useId()
  const start = Math.min(Math.max(initialCount, 1), MAX_PACKAGES)
  const [nextKey, setNextKey] = useState(start)
  const [rows, setRows] = useState<PackageRow[]>(() => Array.from({ length: start }, (_, i) => emptyRow(i)))

  const update = (key: number, field: Dimension) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setRows((list) => list.map((row) => (row.key === key ? { ...row, [field]: e.target.value } : row)))

  const addRow = () => {
    setRows((list) => [...list, emptyRow(nextKey)])
    setNextKey((k) => k + 1)
    onCountChange?.(rows.length + 1)
  }

  const removeRow = (key: number) => {
    setRows((list) => list.filter((r) => r.key !== key))
    onCountChange?.(rows.length - 1)
  }

  const computed = rows.map(measures)
  const total = (key: 'fisico' | 'volumetrico' | 'facturable') =>
    computed.some((m) => m[key] !== null) ? computed.reduce((acc, m) => acc + (m[key] ?? 0), 0) : null

  const allMeasured=rows.every(r=>Number(r.peso)>0&&Number(r.ancho)>0&&Number(r.largo)>0&&Number(r.alto)>0)
  const billedTotal = requireMeasures&&!allMeasured?null:total('facturable')
  const [customer, setCustomer] = useState(initialCustomer && members?.some(m=>m.cliente===initialCustomer) ? initialCustomer : '')
  const member = members?.find(m => m.cliente === customer)
  const discount = Math.min(billedTotal ?? 0, member?.disponibles ?? 0)
  const usd = billedTotal === null ? null : billedTotal * SHIPMENT_PRICE_USD_PER_KG - discount
  const rate = quoteRate ? adjustedShipmentPenRate(quoteRate.reference) : null
  const pen = usd === null || rate === null ? null : usd * rate
  const rateText = (n: number) => n.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 8 })

  const serialized = JSON.stringify(rows.map(({ ancho, largo, alto, peso }) => ({ ancho, largo, alto, peso })))

  return (
    <div className="flex flex-col gap-4 sm:col-span-2 lg:col-span-3">
      <input type="hidden" name="paquetes" value={serialized} />

      <label className="flex min-w-0 flex-col gap-2 text-sm">Cuenta del remitente
        <select name="premium_cliente" value={customer} onChange={e=>setCustomer(e.target.value)} className="w-full min-w-0 rounded-lg border border-border bg-background px-3 py-3">
          <option value="">Estándar · Sin descuento</option>
          {members?.map(m=><option value={m.cliente} key={m.cliente}>{m.nombre} · Premium · {m.disponibles} kg disponibles</option>)}
        </select>
        <span className="text-xs text-muted-foreground">{members === null ? 'No se pudo cargar Premium. Actualiza la página antes de registrar un envío Premium.' : 'Verifica la identidad del remitente antes de elegir su cuenta Premium.'}</span>
      </label>
      <input type="hidden" name="kg_previstos" value={discount} />
      <ol className="flex flex-col gap-3">
        {rows.map((row, index) => {
          const id = (field: string) => `${baseId}-${row.key}-${field}`
          const m = computed[index]
          return (
            <li key={row.key} className="rounded-md border border-border bg-background/60 p-3">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="text-sm font-medium text-foreground">Paquete {index + 1}</h3>
                {rows.length > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => removeRow(row.key)}
                    aria-label={`Quitar paquete ${index + 1}`}
                  >
                    <Trash2 aria-hidden="true" />
                    Quitar
                  </Button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
                {(['ancho', 'largo', 'alto'] as const).map((field) => (
                  <TextField
                    key={field}
                    id={id(field)}
                    name={`${field}_${row.key}`}
                    label={`${field[0].toUpperCase()}${field.slice(1)} cm`}
                    type="number"
                    min={requireMeasures?0.1:0}
                    required={requireMeasures}
                    step="0.1"
                    inputMode="decimal"
                    value={row[field]}
                    onChange={update(row.key, field)}
                  />
                ))}
                <TextField
                  id={id('peso')}
                  name={`peso_${row.key}`}
                  label="Peso físico kg"
                  type="number"
                  min={requireMeasures?0.01:0}
                  step="0.01"
                  inputMode="decimal"
                  required
                  value={row.peso}
                  onChange={update(row.key, 'peso')}
                />
                <ComputedField id={id('vol')} label="Peso volumétrico" value={formatKg(m.volumetrico)} />
                <ComputedField id={id('fact')} label="Peso facturable (kg)" value={formatBillableKg(m.facturable)} />
              </div>
            </li>
          )
        })}
      </ol>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <Button type="button" variant="outline" onClick={addRow} disabled={rows.length >= MAX_PACKAGES}>
          <Plus aria-hidden="true" />
          Agregar paquete
        </Button>
        <p className="text-xs text-muted-foreground">
          {`Volumétrico = ancho × largo × alto / ${VOLUMETRIC_DIVISOR} · Facturable = el mayor peso de cada paquete, redondeado hacia arriba`}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 border-t border-border pt-4 lg:grid-cols-4">
        <ComputedField id={`${baseId}-cantidad`} label="Cantidad de paquetes" value={String(rows.length)} />
        <ComputedField id={`${baseId}-fisico`} label="Peso físico total (kg)" value={formatKg(total('fisico'))} />
        <ComputedField
          id={`${baseId}-volumetrico`}
          label="Peso volumétrico total (kg)"
          value={formatKg(total('volumetrico'))}
        />
        <ComputedField
          id={`${baseId}-facturable`}
          label="Peso facturable total (kg)"
          value={formatBillableKg(billedTotal)}
        />
      </div>
      <section className="rounded-lg border border-border bg-muted/30 p-4" aria-label="Flete sin cargo FOB">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold text-foreground">Flete sin cargo FOB</h3>
          <span className="text-sm text-muted-foreground">{formatUsd(SHIPMENT_PRICE_USD_PER_KG)} / kg</span>
        </div>
        {member && <div aria-live="polite" className="mt-3 rounded-lg border border-amber-700/50 p-3 text-sm">
          <p className="font-semibold">Premium · {member.disponibles} de 10 kg disponibles este ciclo</p>
          <p>Descuento de {formatUsd(discount)} por {discount} kg · Quedan {member.disponibles-discount} kg al guardar</p>
          <p className="text-xs text-muted-foreground">{discount} kg a US$10 y {(billedTotal ?? 0)-discount} kg a US$11</p>
        </div>}
        <div className="mt-3 grid grid-cols-2 gap-3">
          <div className="min-w-0 rounded-md border border-border bg-background p-3">
            <p className="text-xs text-muted-foreground">En dólares</p>
            <p className="mt-1 break-words text-xl font-semibold tabular-nums text-foreground">{formatUsd(usd)}</p>
          </div>
          <div className="min-w-0 rounded-md border border-border bg-background p-3">
            <p className="text-xs text-muted-foreground">En soles</p>
            <p className="mt-1 break-words text-xl font-semibold tabular-nums text-foreground">{formatPen(pen)}</p>
          </div>
        </div>
        {quoteRate && rate !== null ? (
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            {quoteRate.source === 'binance_p2p' ? 'Binance P2P' : 'Referencia configurada'}: S/ {rateText(quoteRate.reference)} + {SHIPMENT_PEN_MARGIN * 100}% = S/ {rateText(rate)} por USD.
            {' '}Referencia del {new Date(quoteRate.referenceAt).toLocaleString('es-PE', { timeZone: 'America/Lima', dateStyle: 'short', timeStyle: 'short' })}. Se confirma al guardar.
          </p>
        ) : (
          <p className="mt-3 text-xs text-muted-foreground">Sin referencia PEN configurada. Puedes cotizar en USD.</p>
        )}
      </section>
    </div>
  )
}
