import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolveOrder } from '../src/orders.js'
import { parseOrderPayload } from '../src/validation.js'

function product(id, overrides = {}) {
  return {
    id,
    name: 'Кофе ' + id,
    grinds: ['beans', 'turka'],
    is_weekly: false,
    variants: [
      {
        weight: 100,
        price: 500,
        old_price: null,
        units: null,
        stock_by_warehouse: { 'saint-petersburg': 10, moscow: 10, sochi: 10 },
      },
      {
        weight: 250,
        price: 1264,
        old_price: null,
        units: null,
        stock_by_warehouse: { 'saint-petersburg': 10, moscow: 10, sochi: 10 },
      },
    ],
    ...overrides,
  }
}

function sampleOrder(patch = {}) {
  return parseOrderPayload({
    customer: {
      firstName: 'Иван',
      lastName: 'Иванов',
      phone: '+79990000000',
      email: 'demo@example.org',
    },
    address: {
      city: 'Алматы',
      street: 'Тестовая',
      house: '1',
      flat: '',
      intercom: '',
      entrance: '',
      floor: '',
      courier: '',
    },
    comment: '',
    items: [
      { id: 10, weight: 250, warehouse: 'moscow', grind: 'beans', quantity: 1, selected: true },
    ],
    gift: null,
    promoCode: 'TATTE10',
    split: false,
    delivery: 'center',
    payment: 'cash',
    consent: true,
    ...patch,
  })
}

const products = new Map([
  [10, product(10)],
  [
    70,
    product(70, {
      name: 'Индия Медовый склон',
      variants: [
        {
          weight: 250,
          price: 587,
          old_price: null,
          units: null,
          stock_by_warehouse: { moscow: 10 },
        },
      ],
    }),
  ],
  [
    74,
    product(74, {
      name: 'Кения Тропический дождь',
      grinds: [],
      variants: [
        {
          weight: 100,
          price: 430,
          old_price: null,
          units: 10,
          stock_by_warehouse: { moscow: 10 },
        },
      ],
    }),
  ],
])

test('Пример из инструкции: TATTE10, доставка center, итог 1338', () => {
  const resolved = resolveOrder(sampleOrder(), products)
  assert.equal(resolved.totals.goods, 1264)
  assert.equal(resolved.totals.promo, 126)
  assert.equal(resolved.totals.shipping, 200)
  assert.equal(resolved.totals.total, 1338)
  assert.equal(resolved.orderItems.length, 1)
  assert.deepEqual(resolved.orderItems[0], {
    productId: 10,
    productName: 'Кофе 10',
    weight: 250,
    units: null,
    warehouse: 'moscow',
    grind: 'beans',
    quantity: 1,
    unitPrice: 1264,
    listPrice: 1264,
    isGift: false,
  })
  assert.deepEqual(resolved.groups, [
    { productId: 10, weight: 250, warehouse: 'moscow', quantity: 1 },
  ])
})

test('Подарок обнуляет цены, но попадает в списание остатков', () => {
  const order = sampleOrder({
    gift: { id: 70, weight: 250, warehouse: 'moscow', grind: 'beans', quantity: 1, selected: true },
  })
  const resolved = resolveOrder(order, products)
  assert.equal(resolved.totals.total, 1338)
  const gift = resolved.orderItems.find((item) => item.isGift)
  assert.deepEqual(gift, {
    productId: 70,
    productName: 'Индия Медовый склон',
    weight: 250,
    units: null,
    warehouse: 'moscow',
    grind: 'beans',
    quantity: 1,
    unitPrice: 0,
    listPrice: 0,
    isGift: true,
  })
  assert.deepEqual(resolved.groups, [
    { productId: 10, weight: 250, warehouse: 'moscow', quantity: 1 },
    { productId: 70, weight: 250, warehouse: 'moscow', quantity: 1 },
  ])
})

test('Группы объединяют разные помолы одной упаковки и сортируются по ключу', () => {
  const order = sampleOrder({
    items: [
      { id: 10, weight: 250, warehouse: 'sochi', grind: 'turka', quantity: 2, selected: true },
      { id: 10, weight: 250, warehouse: 'moscow', grind: 'beans', quantity: 1, selected: true },
      { id: 10, weight: 250, warehouse: 'moscow', grind: 'turka', quantity: 1, selected: true },
    ],
  })
  const resolved = resolveOrder(order, products)
  assert.equal(resolved.orderItems.length, 3)
  assert.deepEqual(resolved.groups, [
    { productId: 10, weight: 250, warehouse: 'moscow', quantity: 2 },
    { productId: 10, weight: 250, warehouse: 'sochi', quantity: 2 },
  ])
})

test('Дрипы и капсулы принимают grind = null', () => {
  const order = sampleOrder({
    items: [{ id: 74, weight: 100, warehouse: 'moscow', grind: null, quantity: 2, selected: true }],
  })
  const resolved = resolveOrder(order, products)
  assert.equal(resolved.orderItems[0].grind, null)
  assert.equal(resolved.orderItems[0].units, 10)
  assert.equal(resolved.totals.goods, 860)
  assert.throws(
    () =>
      resolveOrder(
        sampleOrder({
          items: [
            { id: 74, weight: 100, warehouse: 'moscow', grind: 'beans', quantity: 1, selected: true },
          ],
        }),
        products,
      ),
    /помол/i,
  )
})

test('Проверка упаковки, склада, подарка и порога доставки', () => {
  assert.throws(
    () =>
      resolveOrder(
        sampleOrder({
          items: [
            { id: 10, weight: 999, warehouse: 'moscow', grind: 'beans', quantity: 1, selected: true },
          ],
        }),
        products,
      ),
    /упаковка/i,
  )
  assert.throws(
    () =>
      resolveOrder(
        sampleOrder({
          items: [
            { id: 10, weight: 250, warehouse: 'almaty', grind: 'beans', quantity: 1, selected: true },
          ],
        }),
        products,
      ),
    /Склад/i,
  )
  assert.throws(
    () =>
      resolveOrder(
        sampleOrder({
          gift: { id: 74, weight: 100, warehouse: 'moscow', grind: null, quantity: 1, selected: true },
        }),
        products,
      ),
    /подарком/i,
  )
  assert.throws(
    () =>
      resolveOrder(
        sampleOrder({
          gift: { id: 70, weight: 100, warehouse: 'moscow', grind: 'beans', quantity: 1, selected: true },
        }),
        products,
      ),
    /упаковка подарка/i,
  )
  assert.throws(
    () =>
      resolveOrder(
        sampleOrder({ delivery: 'outer', promoCode: 'TATTE10' }),
        products,
      ),
    /доставки/i,
  )
})
