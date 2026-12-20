import test from 'node:test'
import assert from 'node:assert/strict'
import { getZoomTrackingConfig, parseZoomTrackingResponse, fetchZoomTracking } from '../lib/zoom/official-tracking.ts'
// Synthetic fixture following the public Postman contract. No real customer data.
const env={ZOOM_TRACKING_ENDPOINT:'https://api.zoom.red/baaszoom/public/canguroazul/getInfoTracking',ZOOM_CUSTOMER_CODE:'1234'}
const row={guia:123456,codigo_cliente:'1234',codigo_estatus:7,descripcion_estatus:'ENTREGADO AL CLIENTE',fecha:'2026-12-20',hora:'',receptor:'do not expose',referencia:'private'}
const payload={codrespuesta:'COD_000',entidadRespuesta:[row]}
test('configuration must be explicit, HTTPS, official domain, production',()=>{
  assert.ok(getZoomTrackingConfig(env));assert.equal(getZoomTrackingConfig({}),null)
  for(const endpoint of ['https://sandbox.zoom.red/getInfoTracking','http://zoom.red/getInfoTracking','https://zoom.red.example.org/getInfoTracking','https://api.zoom.red/getInfoTracking?codigo=1','https://evil.test/getInfoTracking']) assert.equal(getZoomTrackingConfig({...env,ZOOM_TRACKING_ENDPOINT:endpoint}),null)
})
test('documented response strips all identifying fields and does not invent hours',()=>{
  assert.deepEqual(parseZoomTrackingResponse(payload,'123456','1234'),[{code:7,status:'ENTREGADO AL CLIENTE',date:'2026-12-20',time:null}])
})
test('reject unmatched guide, account, errors, empty results and malformed dates',()=>{
  for(const p of [{...payload,codrespuesta:'CODE_001'},{...payload,entidadRespuesta:[]}, {...payload,entidadRespuesta:[{...row,guia:999}]},{...payload,entidadRespuesta:[{...row,codigo_cliente:'999'}]},{...payload,entidadRespuesta:[{...row,fecha:'2026-02-30'}]}]) assert.throws(()=>parseZoomTrackingResponse(p,'123456','1234'))
})
test('request follows documented parameters, never follows redirects, no cache',async()=>{
  const value=await fetchZoomTracking(getZoomTrackingConfig(env),'123456',async(url,options)=>{
    assert.equal(url.searchParams.get('tipo_busqueda'),'1');assert.equal(url.searchParams.get('codigo'),'123456');assert.equal(url.searchParams.get('codigo_cliente'),'1234');assert.equal(options.redirect,'error');assert.equal(options.cache,'no-store');return new Response(JSON.stringify(payload),{headers:{'content-type':'application/json'}})
  });assert.equal(value.events.length,1)
})
test('no requests to sandbox or invalid guide',async()=>{
  const never=()=>{throw new Error('unexpected network')};await assert.rejects(fetchZoomTracking({endpoint:'https://sandbox.zoom.red/getInfoTracking',customerCode:'1234'},'123456',never),/Configuración/);await assert.rejects(fetchZoomTracking(getZoomTrackingConfig(env),'bad',never),/Guía/)
})
