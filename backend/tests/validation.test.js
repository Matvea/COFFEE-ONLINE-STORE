import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseOrderPayload, MAX_ITEMS } from '../src/validation.js'

export const validOrder = {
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
  promoCode: 'tatte10',
  split: false,
  delivery: 'center',
  payment: 'cash',
  consent: true,
}

function broken(patch) {
  return { ...structuredClone(validOrder), ...patch }
}

test('Корректный заказ нормализуется', () => {
  const order = parseOrderPayload(validOrder)
  assert.equal(order.promoCode, 'TATTE10')
  assert.equal(order.customer.phone, '+79990000000')
  assert.equal(order.items.length, 1)
  assert.equal(order.gift, null)
  assert.equal(order.consent, true)
})

test('Проверка согласия, полей, телефона, почты, доставки и оплаты', () => {
  assert.throws(() => parseOrderPayload(broken({ consent: false })), /согласие/i)
  assert.throws(() => parseOrderPayload(broken({ customer: { ...validOrder.customer, email: 'a@' } })), /почт/i)
  assert.throws(() => parseOrderPayload(broken({ customer: { ...validOrder.customer, phone: '89990000000' } })), /Телефон/i)
  assert.throws(() => parseOrderPayload(broken({ customer: { ...validOrder.customer, firstName: ' ' } })), /Имя/i)
  assert.throws(() => parseOrderPayload(broken({ address: { ...validOrder.address, house: '' } })), /Дом/i)
  assert.throws(() => parseOrderPayload(broken({ delivery: 'teleport' })), /доставки/i)
  assert.throws(() => parseOrderPayload(broken({ payment: 'bitcoin' })), /оплаты/i)
  assert.throws(() => parseOrderPayload(broken({ promoCode: 'BAD' })), /Промокод/i)
})

test('Проверка состава, количеств и лимита позиций', () => {
  assert.throws(() => parseOrderPayload(broken({ items: [] })), /хотя бы один/i)
  assert.throws(
    () => parseOrderPayload(broken({ items: [{ ...validOrder.items[0], quantity: 0 }] })),
    /положительным целым/i,
  )
  assert.throws(
    () => parseOrderPayload(broken({ items: [{ ...validOrder.items[0], quantity: 1.5 }] })),
    /положительным целым/i,
  )
  assert.throws(
    () => parseOrderPayload(broken({ items: [{ ...validOrder.items[0], selected: false }] })),
    /не выбрана/i,
  )
  const many = Array.from({ length: MAX_ITEMS + 1 }, () => ({ ...validOrder.items[0] }))
  assert.throws(() => parseOrderPayload(broken({ items: many })), /не больше/i)
  assert.throws(
    () =>
      parseOrderPayload(
        broken({
          gift: { ...validOrder.items[0], id: 70, quantity: 2 },
        }),
      ),
    /одном экземпляре/i,
  )
})
