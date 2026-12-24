import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createApp } from '../src/app.js'

function fakePool(inventoryRows) {
  return {
    request() {
      const request = {
        input() {
          return request
        },
        async query(statement) {
          if (statement.includes('shop.inventory')) return { recordset: inventoryRows }
          return { recordset: [] }
        },
      }
      return request
    },
  }
}

const rawProduct = {
  id: 10,
  name: 'Индия Солнечная долина',
  grinds: ['beans'],
  image: '/api/img/coffee-10.png',
  images: ['/api/img/coffee-10.png'],
  warehouses: ['saint-petersburg', 'moscow', 'sochi'],
  variants: [
    {
      weight: 250,
      price: 1264,
      old_price: null,
      units: null,
      stock_by_warehouse: { 'saint-petersburg': 38, moscow: 40, sochi: 38 },
    },
  ],
}

const catalog = {
  async getProducts() {
    return [rawProduct]
  },
  async getFilters() {
    return { warehouse: [{ value: 'moscow', label: 'Москва' }] }
  },
  async getProduct(id) {
    return id === 10 ? rawProduct : null
  },
  async getImage(name) {
    return name === 'coffee-10.png'
      ? { contentType: 'image/png', body: Buffer.from([137, 80, 78, 71]) }
      : null
  },
}

async function withServer(run) {
  const app = createApp({
    config: { clientOrigins: ['http://localhost:5173'] },
    pool: fakePool([{ product_id: 10, weight: 250, warehouse: 'moscow', stock: 3 }]),
    catalog,
  })
  const server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance))
  })
  const base = `http://127.0.0.1:${server.address().port}`
  try {
    await run(base)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
}

test('Каталог отдаёт свои остатки, фильтрует до пагинации и проксирует фото', async () => {
  await withServer(async (base) => {
    const list = await fetch(`${base}/api/products?warehouse=moscow&limit=1&page=1`)
    assert.equal(list.status, 200)
    const listJson = await list.json()
    assert.equal(listJson.meta.total, 1)
    assert.equal(listJson.data[0].in_stock, true)
    assert.deepEqual(listJson.data[0].warehouses, ['moscow'])
    assert.equal(listJson.data[0].variants[0].stock, 3)
    assert.equal(listJson.data[0].variants[0].stock_by_warehouse.moscow, 3)
    assert.equal(listJson.data[0].variants[0].stock_by_warehouse.sochi, 0)

    const empty = await fetch(`${base}/api/products?warehouse=sochi`)
    const emptyJson = await empty.json()
    assert.equal(emptyJson.meta.total, 0)
    assert.deepEqual(emptyJson.data, [])

    const one = await fetch(`${base}/api/products/10`)
    assert.equal(one.status, 200)
    assert.equal((await one.json()).data.variants[0].stock, 3)
    const missing = await fetch(`${base}/api/products/999`)
    assert.equal(missing.status, 404)

    const filters = await fetch(`${base}/api/filters`)
    assert.deepEqual(await filters.json(), {
      data: { warehouse: [{ value: 'moscow', label: 'Москва' }] },
    })

    const image = await fetch(`${base}/api/img/coffee-10.png`)
    assert.equal(image.status, 200)
    assert.equal(image.headers.get('content-type'), 'image/png')
    assert.equal((await fetch(`${base}/api/img/other.png`)).status, 404)
  })
})

test('CORS разрешает только настроенный origin, ошибки заказов возвращают JSON', async () => {
  await withServer(async (base) => {
    const preflight = await fetch(`${base}/orders`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'http://localhost:5173',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'Content-Type, Idempotency-Key',
      },
    })
    assert.equal(preflight.headers.get('access-control-allow-origin'), 'http://localhost:5173')

    const denied = await fetch(`${base}/orders`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'http://evil.example',
        'Access-Control-Request-Method': 'POST',
      },
    })
    assert.equal(denied.headers.get('access-control-allow-origin'), null)

    const noKey = await fetch(`${base}/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    })
    assert.equal(noKey.status, 400)
    assert.equal((await noKey.json()).error.code, 'BAD_IDEMPOTENCY_KEY')

    const invalid = await fetch(`${base}/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': '00000000-0000-4000-8000-000000000000',
      },
      body: '{}',
    })
    assert.equal(invalid.status, 400)
    assert.equal((await invalid.json()).error.code, 'VALIDATION_ERROR')

    const brokenJson = await fetch(`${base}/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{',
    })
    assert.equal(brokenJson.status, 400)
    assert.equal((await brokenJson.json()).error.message, 'Некорректный JSON')
  })
})
