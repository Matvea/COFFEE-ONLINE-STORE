import { test } from 'node:test'
import assert from 'node:assert/strict'
import { available, chosen, key, put, restore } from '../src/store/cart.js'
import { totals } from '../src/utils/order.js'
import { validate } from '../src/utils/validation.js'

const product = {
  grinds: ['beans', 'turka'],
  variants: [
    {
      weight: 250,
      price: 900,
      old_price: 1000,
      discount_percent: 10,
      stock_by_warehouse: { moscow: 3, sochi: 10 },
    },
  ],
}
const line = {
  id: 1,
  weight: 250,
  grind: 'beans',
  warehouse: 'moscow',
  quantity: 2,
  selected: true,
  product,
}

test('Остаток общий для помолов, но отдельный для каждого склада', () => {
  const other = { ...line, grind: 'turka' }
  assert.equal(available(other, [line]), 1)
  assert.equal(available({ ...other, warehouse: 'sochi' }, [line]), 10)
  const { cart } = put([line], other)
  assert.deepEqual(
    cart.map((item) => item.quantity),
    [2, 1],
  )
  assert.deepEqual(put(cart, { ...line, quantity: 1 }, key(other)).cart, [{ ...line, quantity: 3 }])
})

test('При восстановлении проверяются количество и недоступные товары', () => {
  const { cart, notice } = restore(
    [
      { ...line, quantity: 5 },
      { ...line, id: 2 },
    ],
    new Map([[1, product]]),
  )
  assert.ok(notice)
  assert.equal(cart[0].quantity, 3)
  assert.equal(cart[1].quantity, 0)
  assert.equal(chosen(cart).length, 1)
})

test('Скидка за объём не вычитается второй раз, учитываются только выбранные товары', () => {
  const lines = chosen([line, { ...line, selected: false }])
  assert.deepEqual(totals(lines, false, undefined, 'TATTE10'), {
    goods: 2000,
    weekly: 0,
    promo: 180,
    subtotal: 1620,
    discount: 380,
    shipping: 200,
    total: 1820,
  })
  assert.equal(totals([], false).total, 0)
})

test('Доставка по числу отправок с учётом порога бесплатной доставки', () => {
  const other = { ...line, warehouse: 'sochi' }
  assert.equal(totals([line, other], true).shipping, 400)
  assert.equal(totals([line, other], false).shipping, 200)
  assert.equal(totals([{ ...other, quantity: 8 }], false).shipping, 0)
})

test('Форма требует семь полей, номер +7, почту и согласие', () => {
  const data = {
    firstName: 'Иван',
    lastName: 'Иванов',
    phone: '+7 (999) 123-45-67',
    email: 'a@example.org',
    city: 'Алматы',
    street: 'Ленинская',
    house: '1',
  }
  assert.equal(Object.keys(validate({}, true)).length, 7)
  assert.deepEqual(validate(data, true), {})
  assert.deepEqual(Object.keys(validate({ ...data, phone: '89991234567', email: 'a@' }, false)), [
    'phone',
    'email',
    'agreed',
  ])
})
