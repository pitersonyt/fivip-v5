import type { ShipmentDocument, Manifest, ManifestRow } from '@/lib/encomiendas-data'

export function demoDoorDeclaration(): ShipmentDocument {
  return {
    shipment: {
      id:'ejemplo-puerta',codigo:'SUC-00001',codigo_env:'SUC-00001',preregistro_id:null,
      remitente_nombre:'REMITENTE DE EJEMPLO',remitente_documento:'XXXXXXXX',remitente_telefono:'+51 9XX XXX XXX',
      remitente_direccion:'DIRECCIÓN DE EJEMPLO, LIMA',remitente_ciudad:'Lima',remitente_pais:'PERÚ',remitente_email:null,
      destinatario_nombre:'DESTINATARIO DE EJEMPLO',destinatario_documento:'V-XXXXXXXX',destinatario_telefono:'+58 412 XXX XXXX',
      destinatario_estado:'Sucre',destinatario_ciudad:'Cumaná',agencia_zoom:'AGENCIA LOGÍSTICA DE EJEMPLO',
      destinatario_observaciones:null,valor_fob:130,estado:'Ejemplo',fecha_recepcion:null,fecha_salida:'2026-12-19',fecha_llegada_estimada:null,
      observaciones:null,cantidad_paquetes:1,peso_fisico_total:6.2,peso_volumetrico_total:6.4,peso_facturable_total:7,
      delivery_mode:'DOOR',delivery_address:'SECTOR CENTRO, CALLE DE EJEMPLO, CASA N.º 23, REFERENCIA: PARQUE CENTRAL.',
      revisado:false,created_at:'2026-12-19T00:00:00-05:00',
    },
    paquetes:[{numero:1,peso_fisico:6.2,peso_volumetrico:6.4,peso_facturable:7,largo:40,ancho:40,alto:20}],guias:[],
    contenido:[
      {linea:1,descripcion:'CAMISAS',cantidad:5,valor_usd:50},
      {linea:2,descripcion:'PANTALONES',cantidad:3,valor_usd:45},
      {linea:3,descripcion:'ZAPATOS',cantidad:1,valor_usd:35},
    ],
  }
}

export function demoDoorManifest(): Manifest {
  // Sample derived from the first two rows of MAN-000007; personal identifiers are masked.
  const base={...demoDoorDeclaration().shipment,remitente_nombre:'REMITENTE (K. M.)',remitente_documento:'CE-XXXXXXXXX',destinatario_nombre:'DESTINATARIO (B. M.)',destinatario_documento:'V-XXXXXXXX',destinatario_telefono:'58 0422 XXX XXXX',fecha_salida:'2026-10-28',created_at:'2026-10-28T15:57:00-05:00',agencia_zoom:'ZOOM COSTO SUPERMERCADO',agencia_zoom_direccion:'AV. ARISTIDES ROJAS CON CALLE BERMÚDEZ, CC PERMAGAS, NIVEL PLANTA BAJA, LOCAL I',guias:[]}
  const first:ManifestRow={...base,id:'ejemplo-puerta',codigo:'ENV-000062',codigo_env:'ENV-000062',delivery_mode:'DOOR',delivery_address:'DIRECCIÓN DE EJEMPLO: SECTOR CENTRO, CALLE DE EJEMPLO, CASA N.º 23',valor_fob:115,peso_fisico_total:4.25,peso_volumetrico_total:6.27,peso_facturable_total:7,
    paquetes:[{numero:1,largo:40,ancho:28,alto:28,peso_fisico:4.25,peso_volumetrico:6.27,peso_facturable:7}],
    contenido:[{linea:1,descripcion:'UTENCILIOS',cantidad:7,valor_usd:25},{linea:2,descripcion:'ROPA VARIADA',cantidad:17,valor_usd:40},{linea:3,descripcion:'PIMENTERO',cantidad:1,valor_usd:8},{linea:4,descripcion:'ARTÍCULOS VARIOS',cantidad:18,valor_usd:42}]}
  const second:ManifestRow={...base,id:'ejemplo-oficina',codigo:'ENV-000063',codigo_env:'ENV-000063',delivery_mode:'AGENCY',delivery_address:null,valor_fob:125,peso_fisico_total:4.4,peso_volumetrico_total:8.32,peso_facturable_total:9,
    paquetes:[{numero:1,largo:65,ancho:32,alto:20,peso_fisico:4.4,peso_volumetrico:8.32,peso_facturable:9}],
    contenido:[{linea:1,descripcion:'TRAJES DE BAÑO',cantidad:9,valor_usd:26},{linea:2,descripcion:'BOLSO/CARTERA',cantidad:6,valor_usd:18},{linea:3,descripcion:'ARTÍCULOS VARIOS',cantidad:10,valor_usd:12},{linea:4,descripcion:'SANDALIAS',cantidad:2,valor_usd:20},{linea:5,descripcion:'MANTA',cantidad:1,valor_usd:8},{linea:6,descripcion:'CALITAS',cantidad:6,valor_usd:6},{linea:7,descripcion:'ROPA',cantidad:4,valor_usd:15},{linea:8,descripcion:'FAJA',cantidad:1,valor_usd:12},{linea:9,descripcion:'RALLADOR',cantidad:1,valor_usd:8}]}
  return {fecha_salida:'2026-10-28',fechas_disponibles:[],rows:[first,second],totales:{encomiendas:2,paquetes:2,peso_fisico:8.65,peso_volumetrico:14.59,peso_facturable:16,fob:240}}
}
