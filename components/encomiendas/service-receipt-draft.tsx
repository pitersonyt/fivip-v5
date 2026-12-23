import Image from 'next/image'
import { formatBillableKg, formatDate, formatPen, formatUsd } from '@/lib/encomiendas'
import type { ShipmentDocument } from '@/lib/encomiendas-data'

export type ReceiptCurrency = 'PEN' | 'USD'

const terms: Array<{title: string; body: string}> = [
  { title: 'Servicio y aceptación', body: 'El remitente declara que está autorizado para enviar la mercancía y que ha facilitado datos correctos sobre sí mismo, el destinatario y el contenido. Las condiciones y el importe deben comunicarse antes de contratar; las modificaciones posteriores no alteran retroactivamente lo acordado.' },
  { title: 'Tarifa y plazos', body: 'El flete se determina por el mayor peso, físico o volumétrico, redondeado al entero superior de cada paquete. Las fechas de salida y llegada son estimadas. FIVIP informará de incidencias y cambios relevantes; los controles de seguridad, aduana y transporte pueden modificar los plazos.' },
  { title: 'Declaración, inspección y embalaje', body: 'Todo artículo debe estar descrito y valorado correctamente. El envío puede ser sometido a inspección de seguridad conforme a las normas aplicables. El remitente debe utilizar un embalaje adecuado; FIVIP podrá rechazar los paquetes no aptos para su transporte.' },
  { title: 'Mercancías no admitidas', body: 'No se aceptan armas, explosivos, municiones, drogas ilícitas, sustancias corrosivas o tóxicas, combustibles, aerosoles y gases comprimidos, baterías de litio sueltas, vapeadores, efectivo, joyas, material ilegal, animales, restos biológicos ni mercancía perecedera. ZOOM aplica restricciones adicionales a líquidos, frágiles, artículos de higiene, ciertos textiles y otros productos. Se verificará la aceptación del transportista antes del despacho.' },
  { title: 'Productos con revisión previa', body: 'Equipos electrónicos, medicamentos, alimentos no perecederos, cosméticos y otros bienes sujetos a restricciones requieren revisión de seguridad, permisos aplicables y aceptación del transportista. No se admite el envío si no cumple estos requisitos.' },
  { title: 'Entrega y retiro', body: 'El destinatario deberá acreditar su identidad y seguir las instrucciones de la agencia asignada. Se recomienda revisar el paquete al recibirlo y documentar cualquier incidencia. La falta de revisión inmediata no elimina los derechos legales del consumidor. Los paquetes pendientes de retiro se gestionarán previo aviso conforme a la normativa aplicable.' },
  { title: 'Incidencias, responsabilidad y reclamos', body: 'Reporta daños, pérdidas o retrasos con el código de envío, evidencias y documentos que permitan acreditar el valor. FIVIP evaluará cada caso conforme a su responsabilidad legal y la normativa aplicable, sin excluir indebidamente la responsabilidad del proveedor o de sus dependientes. Los reclamos podrán presentarse por los canales oficiales y el Libro de Reclamaciones.' },
  { title: 'Cancelaciones y datos personales', body: 'Las cancelaciones, cambios y reembolsos se evaluarán según la etapa del envío, los gastos efectivamente incurridos y los derechos del consumidor. Los datos personales se utilizan para gestionar la entrega, el seguimiento y las obligaciones legales; el marketing requiere autorización.' },
]

export function demoReceipt(): ShipmentDocument {
  return {
    shipment: {
      id: 'ejemplo', codigo: 'SUC-00001', codigo_env: 'SUC-00001', preregistro_id: null,
      remitente_nombre: 'Remitente de ejemplo', remitente_documento: null, remitente_telefono: null,
      remitente_direccion: null, remitente_ciudad: 'Lima', remitente_pais: 'Perú', remitente_email: null,
      destinatario_nombre: 'Destinatario de ejemplo', destinatario_documento: null, destinatario_telefono: null,
      destinatario_estado: 'Sucre', destinatario_ciudad: 'Cumaná', agencia_zoom: 'Agencia ZOOM (ejemplo)',
      destinatario_observaciones: null, valor_fob: null, estado: 'Ejemplo', fecha_recepcion: null,
      fecha_salida: null, fecha_llegada_estimada: null, observaciones: null, cantidad_paquetes: 2,
      peso_fisico_total: 4.9, peso_volumetrico_total: 4.9, peso_facturable_total: 7,
      importe_cobro_usd: 77, importe_cobro_pen: 274.89, revisado: false, created_at: '2026-12-19T00:00:00-05:00'
    },
    paquetes: [], contenido: [], guias: [],
  }
}

function Logo() {
  return <Image src="/fivip-logo.webp" alt="Logo original FIVIP PRO" width={90} height={90} className="receipt-logo" unoptimized priority />
}

export function ServiceReceiptDraft({ doc: { shipment: s }, currency = 'PEN' }: { doc: ShipmentDocument; currency?: ReceiptCurrency }) {
  const amount = currency === 'PEN' ? s.importe_cobro_pen : s.importe_cobro_usd
  const money = currency === 'PEN' ? formatPen : formatUsd
  const freight = currency === 'PEN' ? s.flete_pen ?? s.importe_cobro_pen : s.flete_usd ?? s.importe_cobro_usd
  const fobCharge = currency === 'PEN' ? s.cargo_fob_pen : s.cargo_fob_usd
  const code = s.codigo_env ?? s.codigo
  const isDemo = s.id === 'ejemplo'
  const demoFob = [300, 800]
  const demoFees = demoFob.map(value => Math.max(5, value * 0.01))
  const demoMoney = (usd: number) => money(currency === 'PEN' ? Math.round(usd * 357) / 100 : usd)
  const demoFee = demoFees.reduce((sum, fee) => sum + fee, 0)
  return <>
    <article className="official service-receipt">
      <header className="receipt-header">
        <Logo />
        <div><h1>COMPROBANTE DE SERVICIO</h1><p>Corporativo Fivip SAC · Perú → Venezuela</p><p>Atención: +51 903 471 428</p></div>
      </header>
      <p className="receipt-draft">{s.id==='ejemplo-puerta'?'MUESTRA · NO VÁLIDA PARA ENTREGA':'BORRADOR PRIVADO · NO VÁLIDO PARA ENTREGA'}</p>
      <section className="receipt-code"><div><p>Código de envío</p><strong>{code}</strong></div><div><p>Recepción</p><strong>{formatDate(s.fecha_recepcion)}</strong></div></section>
      <div className="receipt-parties">
        <section><h2>Remitente</h2><p><strong>{s.remitente_nombre}</strong></p><p>{[s.remitente_documento, s.remitente_telefono].filter(Boolean).join(' · ') || '—'}</p><p>{[s.remitente_ciudad, s.remitente_pais].filter(Boolean).join(', ')}</p></section>
        <section><h2>Destinatario</h2><p><strong>{s.destinatario_nombre}</strong></p><p>{[s.destinatario_documento, s.destinatario_telefono].filter(Boolean).join(' · ') || '—'}</p><p>{[s.destinatario_ciudad, s.destinatario_estado, 'Venezuela'].filter(Boolean).join(', ')}</p></section>
      </div>
      <section className="receipt-agency"><h2>{s.delivery_mode==='DOOR'?'Entrega puerta a puerta':'Entrega en agencia'}</h2>{s.delivery_mode==='DOOR'?<p><strong>DIRECCIÓN EXACTA:</strong> {s.delivery_address||'PENDIENTE DE CONFIRMAR'}</p>:<><p><strong>{s.agencia_zoom || 'Por asignar'}</strong></p>{s.agencia_zoom_direccion && <p>{s.agencia_zoom_direccion}</p>}</>}<p>Salida: {formatDate(s.fecha_salida)} · Llegada estimada: {formatDate(s.fecha_llegada_estimada)}</p></section>
      <table className="receipt-items"><thead><tr><th>Descripción del servicio</th><th>Paquetes</th><th>Peso facturable</th><th>Importe</th></tr></thead><tbody><tr><td>Encomienda internacional</td><td>{s.cantidad_paquetes}</td><td>{formatBillableKg(s.peso_facturable_total)} kg</td><td>{freight == null ? 'Sin cotización' : money(freight)}</td></tr>{s.cargo_fob_usd != null && <tr><td>Cargo FOB · 1% (mínimo US$5 por paquete)</td><td>{s.cantidad_paquetes}</td><td>—</td><td>{fobCharge == null ? 'Sin cotización' : money(fobCharge)}</td></tr>}</tbody></table>
      {!!s.premium_kg && <p className="receipt-note">Descuento Premium incluido · {s.premium_kg} kg × US$1 = US$ {s.premium_kg}.00 de ahorro</p>}
      <section className="receipt-total"><div><p>Total cotizado</p><span>{currency === 'PEN' ? 'Soles (PEN)' : 'Dólares (USD)'}</span></div><strong>{amount == null ? 'Por confirmar' : money(amount)}</strong></section>
      {isDemo && <section className="receipt-simulation">
        <strong>Ejemplo de cálculo · Cargo FOB por paquete</strong>
        {demoFob.map((value, i) => <p key={i}>Paquete {i+1} · FOB {formatUsd(value)} · Cargo FOB {demoMoney(demoFees[i])}</p>)}
        <p>Cargo FOB total {demoMoney(demoFee)} · <strong>Total simulado con flete {demoMoney(Number(s.importe_cobro_usd) + demoFee)}</strong></p>
        <p>Ejemplo sin cobro real ni garantía de cobertura.</p>
      </section>}
      <p className="receipt-note">El importe es una cotización; este documento no acredita el pago. Consulta los términos de servicio en la página siguiente.</p>
      <div className="receipt-sign"><section><p>Firma del remitente</p><p>________________________</p></section><section><p>Responsable FIVIP</p><p>________________________</p></section></div>
      <footer>Documento comercial no tributario · No sustituye una factura o boleta electrónica de SUNAT.</footer>
    </article>
    <article className="official service-receipt receipt-terms">
      <header className="receipt-header"><Logo/><div><h1>TÉRMINOS Y CONDICIONES</h1><p>Propuesta para revisión · {code}</p></div></header>
      <p className="receipt-draft">BORRADOR PRIVADO · CONDICIONES NO APROBADAS</p>
      {terms.map((t,i)=><section className="receipt-term" key={t.title}><h2>{i+1}. {t.title}</h2><p>{t.body}</p></section>)}
      <section className="receipt-term"><h2>9. Cargo por valor declarado (FOB)</h2><p>El cargo por paquete es el mayor importe entre el 1 % de su valor FOB y US$5. La cotización no acredita pago. Las condiciones de protección o cobertura se deben confirmar por separado; este documento no otorga cobertura.</p></section>
      <footer>Propuesta interna. La emisión definitiva requerirá aprobar los términos y registrar la aceptación del remitente.</footer>
    </article>
  </>
}
