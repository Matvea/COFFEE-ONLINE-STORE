import { deliveries, dispatchDays, promoCodes } from '../config/shop.js'
import { variant } from '../store/cart.js'

export function totals(lines, split, delivery = deliveries[0], code = '') {
  let goods = 0
  let discount = 0
  let weekly = 0
  for (const line of lines) {
    const { old_price, price } = variant(line)
    const full = old_price ?? price
    const saved = (full - price) * line.quantity
    goods += full * line.quantity
    discount += saved
    if (line.product.is_weekly) weekly += saved
  }
  const rate = Object.hasOwn(promoCodes, code) ? promoCodes[code] : 0
  const promo = Math.round(((goods - discount) * rate) / 100)
  const subtotal = goods - discount - promo
  const dates = new Set(lines.map((item) => dispatchDays[item.warehouse]))
  const shipments = split ? dates.size : Math.min(1, lines.length)
  const shipping =
    delivery.freeFrom != null && subtotal >= delivery.freeFrom ? 0 : delivery.price * shipments
  return {
    goods,
    subtotal,
    weekly,
    discount: discount + promo,
    promo,
    shipping,
    total: subtotal + shipping,
  }
}

export function dispatchDate(item, lines, split) {
  const offset =
    split || !item.selected
      ? dispatchDays[item.warehouse]
      : Math.max(...lines.map((line) => dispatchDays[line.warehouse]))
  const date = new Date()
  date.setDate(date.getDate() + offset)
  return date.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit' })
}
