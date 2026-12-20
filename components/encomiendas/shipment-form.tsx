'use client'

import { useActionState, useState } from 'react'
import { FormSection } from '@/components/forms/form-fields'
import { FormActions } from '@/components/forms/form-actions'
import { PackageList } from '@/components/encomiendas/package-list'
import { ContentLines } from '@/components/encomiendas/content-lines'
import { GuideList } from '@/components/encomiendas/guide-list'
import { LogisticsFields } from '@/components/encomiendas/logistics-fields'
import {
  EnvCodeField,
  RecipientFields,
  SenderFields,
  type ZoomAgencyOption,
} from '@/components/encomiendas/party-fields'
import { createShipment } from '@/app/(app)/encomiendas/actions'
import { declarationDefaults, declarationMeta } from '@/lib/preregistro-declaration'
import type { Preregistro, ShipmentQuoteRate } from '@/lib/encomiendas-data'
import { initialFormState } from '@/lib/form-utils'

export function ShipmentForm({
  disabled,
  preregistro,
  agencies,
  members,
  quoteRate,
  receptionDate,
}: {
  disabled: boolean
  preregistro?: Preregistro | null
  agencies: ZoomAgencyOption[]
  members: {cliente:string; nombre:string; disponibles:number}[] | null
  quoteRate?: ShipmentQuoteRate | null
  receptionDate?: string
}) {
  const [state, formAction, pending] = useActionState(createShipment, initialFormState)
  const initialPackages = preregistro?.cantidad_paquetes ?? 1
  const [packageCount, setPackageCount] = useState(initialPackages)
  const declaration = declarationDefaults(preregistro?.contenido_declarado)

  const metadata=declarationMeta(preregistro?.contenido_declarado)
  return (
    <form action={formAction} className="flex flex-col gap-6 [&_input:not([type=email])]:uppercase [&_textarea]:uppercase [&_select]:uppercase" aria-label="Nueva encomienda">
      {preregistro && <input type="hidden" name="preregistro_id" value={preregistro.id} />}
      {receptionDate&&<input type="hidden" name="reception_qr" value="1"/>}
      <fieldset disabled={disabled || pending} className="flex flex-col gap-6">
        {metadata&&<div className="grid gap-2 rounded-xl border border-amber-500/50 p-4 text-sm"><p className="font-semibold text-amber-500">{metadata.kind==='electronic'?'Electrónico · Pendiente de aprobación':metadata.review==='normal'?'Declaración inteligente': 'FOB · Revisión requerida'}</p>{metadata.reasons.map(r=><p key={r}>{r}</p>)}{metadata.electronic&&Object.entries(metadata.electronic).map(([k,v])=><p key={k}>{k.toUpperCase()}: {v}</p>)}<details><summary>Detalle original del cliente</summary>{metadata.detail.map((r,i)=><p key={i}>{r.cantidad} × {r.descripcion} — USD {r.valor}</p>)}</details>{metadata.kind==='general'&&metadata.review==='review'&&<label className="flex gap-2"><input type="checkbox" name="fob_reviewed" required/> Confirmé con el cliente el contenido, la admisión y el valor FOB.</label>}</div>}
        <SenderFields defaults={preregistro ?? undefined} />
        {preregistro?.delivery_mode==='DOOR' && <section className="grid gap-3 rounded-xl border border-amber-500/50 bg-amber-500/10 p-4">
          <h2 className="font-bold text-amber-500">Entrega puerta a puerta · Premium</h2>
          <p className="text-sm">{preregistro.destinatario_ciudad?.toLocaleUpperCase('es')}, {preregistro.destinatario_estado?.toLocaleUpperCase('es')}</p>
          <p className="text-sm font-semibold break-words">{preregistro.delivery_address}</p>
          <p className="text-xs text-muted-foreground">Selecciona la agencia ZOOM que gestionará la entrega en la ciudad solicitada. Confirma cobertura, dirección y precio con el cliente antes de convertir.</p>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="door_confirmed" required className="mt-1 accent-amber-500"/> He confirmado la cobertura, dirección y condiciones de entrega a domicilio.</label>
        </section>}
        <RecipientFields
          agencies={agencies}
          defaults={preregistro ?? undefined}
          envCodeField={<EnvCodeField defaultValue={preregistro?.codigo_env} />}
        />

        <FormSection title="Paquetes" description="Medidas en centímetros y pesos en kilogramos.">
          {preregistro?.customer_packages && <p className="text-sm text-amber-500 sm:col-span-2 lg:col-span-3">{preregistro.registered_agent_id?'Solicitud de agente.':'Solicitud del cliente.'} Comprueba cada peso, medida y valor declarado antes de confirmar.</p>}
          <PackageList initialMeasures={preregistro?.customer_packages} initialCustomer={preregistro?.customer_packages ? (preregistro.registered_agent_id ? preregistro.agent_client_id??undefined : preregistro.user_id) : undefined} members={members} initialCount={initialPackages} onCountChange={setPackageCount} quoteRate={quoteRate} />
        </FormSection>

        <FormSection title="Contenido" description="Líneas de mercadería para la declaración jurada.">
          <ContentLines initialRows={declaration} initialFob={preregistro?.valor_fob} />
        </FormSection>

        <FormSection title="Guías ZOOM" description="Una o varias guías asignadas por ZOOM.">
          <GuideList packageCount={packageCount} />
        </FormSection>

        <FormSection title="Logística">
          <LogisticsFields receptionDate={receptionDate} />
        </FormSection>
      </fieldset>

      <FormActions
        cancelHref={preregistro ? '/encomiendas/pre-registros' : '/encomiendas/listado'}
        disabled={disabled || metadata?.kind==='electronic'}
        pending={pending}
        error={state.error}
        submitLabel={preregistro ? 'Convertir en encomienda' : 'Guardar encomienda'}
      />
    </form>
  )
}
