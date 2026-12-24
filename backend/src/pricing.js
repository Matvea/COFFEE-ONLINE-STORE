import { deliveries, dispatchDays, promoCodes } from './shop.js'

export function deliveryById(id) {
  return deliveries.find((delivery) => delivery.id === id) ?? null
}

// Повторяет src/utils/order.js: lines = [{ price, oldPrice, quantity, warehouse, isWeekly }].
export function calculateTotals(lines, split, delivery, code = '') {
  let goods = 0
  let discount = 0
  let weekly = 0
  for (const line of lines) {
    const full = line.oldPrice ?? line.price
    const saved = (full - line.price) * line.quantity
    goods += full * line.quantity
    discount += saved
    if (line.isWeekly) weekly += saved
  }
  const rate = Object.hasOwn(promoCodes, code) ? promoCodes[code] : 0
  const promo = Math.round(((goods - discount) * rate) / 100)
  const subtotal = goods - discount - promo
  const dates = new Set(lines.map((line) => dispatchDays[line.warehouse]))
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
