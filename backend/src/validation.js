import { ValidationError } from './errors.js'
import { deliveries, payments, promoCodes } from './shop.js'

export const MAX_ITEMS = 50
export const MAX_QUANTITY = 10000
const MAX_TEXT = 150
const MAX_LONG_TEXT = 1000

export function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function text(value, name, { required = false, max = MAX_TEXT } = {}) {
  if (value === undefined || value === null) {
    if (required) throw new ValidationError(`Заполните поле «${name}»`)
    return ''
  }
  if (typeof value !== 'string') throw new ValidationError(`Поле «${name}» должно быть строкой`)
  const trimmed = value.trim()
  if (required && !trimmed) throw new ValidationError(`Заполните поле «${name}»`)
  if (trimmed.length > max) throw new ValidationError(`Поле «${name}» длиннее ${max} символов`)
  return trimmed
}

function positiveInteger(value, name, max = MAX_QUANTITY) {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new ValidationError(`Поле «${name}» должно быть положительным целым числом`)
  }
  if (value > max) throw new ValidationError(`Поле «${name}» слишком большое`)
  return value
}

function parseSelection(raw, title) {
  if (!isPlainObject(raw)) throw new ValidationError(`Некорректная позиция: ${title}`)
  const id = positiveInteger(raw.id, `${title}: id товара`, 2147483647)
  const weight = positiveInteger(raw.weight, `${title}: вес`, 2147483647)
  const warehouse = text(raw.warehouse, `${title}: склад`, { required: true, max: 50 })
  let grind
  if (raw.grind === null) {
    grind = null
  } else if (typeof raw.grind === 'string') {
    grind = raw.grind.trim()
    if (!grind) throw new ValidationError(`Некорректный помол: ${title}`)
    if (grind.length > 50) throw new ValidationError(`Поле «помол» длиннее 50 символов`)
  } else {
    throw new ValidationError(`Поле «помол» должно быть строкой или null: ${title}`)
  }
  const quantity = positiveInteger(raw.quantity, `${title}: количество`)
  if (raw.selected !== true) throw new ValidationError(`Позиция не выбрана: ${title}`)
  return { id, weight, warehouse, grind, quantity, selected: true }
}

export function parseOrderPayload(body) {
  if (!isPlainObject(body)) throw new ValidationError('Ожидается JSON-объект заказа')

  if (body.consent !== true) throw new ValidationError('Подтвердите согласие с условиями')

  if (!isPlainObject(body.customer)) throw new ValidationError('Заполните данные получателя')
  const c = body.customer
  const firstName = text(c.firstName, 'Имя', { required: true })
  const lastName = text(c.lastName, 'Фамилия', { required: true })
  const rawPhone = text(c.phone, 'Телефон', { required: true, max: 30 })
  const phone = rawPhone.replace(/[()\s-]/g, '')
  if (!/^\+7\d{10}$/.test(phone)) {
    throw new ValidationError('Телефон должен быть в формате +7 и 10 цифр')
  }
  const email = text(c.email, 'Электронная почта', { required: true })
  if (!/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(email)) {
    throw new ValidationError('Проверьте адрес электронной почты')
  }

  if (!isPlainObject(body.address)) throw new ValidationError('Заполните адрес доставки')
  const a = body.address
  const address = {
    city: text(a.city, 'Город', { required: true }),
    street: text(a.street, 'Улица', { required: true }),
    house: text(a.house, 'Дом', { required: true }),
    flat: text(a.flat, 'Кв/офис'),
    intercom: text(a.intercom, 'Домофон'),
    entrance: text(a.entrance, 'Подъезд'),
    floor: text(a.floor, 'Этаж'),
    courier: text(a.courier, 'Комментарий курьеру', { max: MAX_LONG_TEXT }),
  }

  const comment = text(body.comment, 'Комментарий к заказу', { max: MAX_LONG_TEXT })

  if (typeof body.split !== 'boolean') throw new ValidationError('Поле «split» должно быть логическим')
  if (typeof body.delivery !== 'string' || !deliveries.some((d) => d.id === body.delivery)) {
    throw new ValidationError('Неизвестный способ доставки')
  }
  if (typeof body.payment !== 'string' || !payments.some((p) => p.id === body.payment)) {
    throw new ValidationError('Неизвестный способ оплаты')
  }

  let promoCode = ''
  if (body.promoCode !== undefined && body.promoCode !== null) {
    if (typeof body.promoCode !== 'string') {
      throw new ValidationError('Промокод должен быть строкой')
    }
    promoCode = body.promoCode.trim().toUpperCase()
    if (promoCode.length > 50) throw new ValidationError('Промокод слишком длинный')
    if (promoCode && !Object.hasOwn(promoCodes, promoCode)) {
      throw new ValidationError('Промокод не найден')
    }
  }

  if (!Array.isArray(body.items) || body.items.length === 0) {
    throw new ValidationError('Добавьте хотя бы один товар')
  }
  if (body.items.length > MAX_ITEMS) {
    throw new ValidationError(`В заказе может быть не больше ${MAX_ITEMS} позиций`)
  }
  const items = body.items.map((item, index) => parseSelection(item, `товар ${index + 1}`))

  let gift = null
  if (body.gift !== undefined && body.gift !== null) {
    gift = parseSelection(body.gift, 'подарок')
    if (gift.quantity !== 1) throw new ValidationError('Подарок можно выбрать только в одном экземпляре')
  }

  return {
    customer: { firstName, lastName, phone, email },
    address,
    comment,
    items,
    gift,
    promoCode,
    split: body.split,
    delivery: body.delivery,
    payment: body.payment,
    consent: true,
  }
}
