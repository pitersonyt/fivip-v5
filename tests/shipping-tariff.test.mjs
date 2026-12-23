import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8')
test('customer sees the tariff above pre-registration, with existing server rate and fallback', () => {
  const page = read('../app/cliente/encomiendas/page.tsx')
  assert.ok(page.indexOf('<ShippingTariff') < page.indexOf('<ShippingRequest'))
  assert.match(page, /fivip_customer_shipping_context/)
  assert.match(page, /<ShippingTariff context=\{!shipping.error/)
  const tariff = read('../components/cliente/shipping-tariff.tsx')
  assert.match(tariff, /context\?\.standard_pen/)
  assert.match(tariff, /context\?\.premium_pen/)
  assert.match(tariff, /Tasa por confirmar/)
  assert.match(tariff, /SHIPMENT_PRICE_USD_PER_KG - 1/)
})
test('tariff informs confirmed FOB minimum and separates advance quote from actual charges', () => {
  const tariff = read('../components/cliente/shipping-tariff.tsx')
  assert.match(tariff, /1% del valor FOB · mínimo US\$ 5 por paquete/)
  assert.match(tariff, /standard \/ SHIPMENT_PRICE_USD_PER_KG \* 5/)
  assert.match(tariff, /hasta 10 kg por ciclo mensual/)
  assert.match(tariff, /redondeado al kilo superior por paquete/)
  assert.match(tariff, /importe final en almacén antes de cobrar/)
  assert.match(tariff, /pre-registro es gratuito/)
})
