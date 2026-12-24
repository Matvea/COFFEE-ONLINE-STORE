import { test } from 'node:test'
import assert from 'node:assert/strict'
import { calculateTotals } from '../src/pricing.js'
import { deliveries } from '../src/shop.js'

const center = deliveries.find((delivery) => delivery.id === 'center')
const line = {
  price: 900,
  oldPrice: 1000,
  quantity: 2,
  warehouse: 'moscow',
  isWeekly: false,
}

test('Скидка за объём и промокод считаются как на фронтенде', () => {
  assert.deepEqual(calculateTotals([line], false, center, 'TATTE10'), {
    goods: 2000,
    weekly: 0,
    promo: 180,
    subtotal: 1620,
    discount: 380,
    shipping: 200,
    total: 1820,
  })
  assert.equal(calculateTotals([], false, center).total, 0)
})

test('Доставка по числу отправок и бесплатный порог', () => {
  const other = { ...line, warehouse: 'sochi' }
  assert.equal(calculateTotals([line, other], true, center).shipping, 400)
  assert.equal(calculateTotals([line, other], false, center).shipping, 200)
  assert.equal(calculateTotals([{ ...other, quantity: 8 }], false, center).shipping, 0)
})

test('Скидка сорта недели входит в общий расчёт', () => {
  const result = calculateTotals(
    [{ price: 900, oldPrice: 1000, quantity: 2, warehouse: 'moscow', isWeekly: true }],
    false,
    center,
  )
  assert.equal(result.weekly, 200)
  assert.equal(result.discount, 200)
})
