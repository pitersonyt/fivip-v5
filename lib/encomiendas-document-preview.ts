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
  const first:ManifestRow={...demoDoorDeclaration().shipment,guias:[]}
  const second:ManifestRow={...first,id:'ejemplo-agencia',codigo:'LAR-00002',codigo_env:'LAR-00002',destinatario_ciudad:'Barquisimeto',destinatario_estado:'Lara',agencia_zoom:'AGENCIA ZOOM DE EJEMPLO',delivery_mode:'AGENCY',delivery_address:null,valor_fob:100,peso_fisico_total:4.5,peso_volumetrico_total:4.6,peso_facturable_total:5,guias:[]}
  return {fecha_salida:'2026-12-19',fechas_disponibles:[],rows:[first,second],totales:{encomiendas:2,paquetes:2,peso_fisico:10.7,peso_volumetrico:11,peso_facturable:12,fob:230}}
}
