export const key = (item) => [item.id, item.weight, item.warehouse, item.grind].join(':')
export const variant = (item) => item.product?.variants.find((v) => v.weight === item.weight)
export const chosen = (cart) => cart.filter((item) => item.selected && item.quantity > 0)
export const count = (cart) => cart.reduce((total, item) => total + item.quantity, 0)

// Все помолы делят запас одной упаковки на одном складе.
export function available(item, cart, includeSameGrind = false) {
  const stock = variant(item)?.stock_by_warehouse[item.warehouse] ?? 0
  const reserved = cart.filter(
    (other) =>
      other.id === item.id &&
      other.weight === item.weight &&
      other.warehouse === item.warehouse &&
      (includeSameGrind || other.grind !== item.grind),
  )
  return Math.max(0, stock - count(reserved))
}

export function put(cart, next, previous = key(next)) {
  const rest = cart.filter((line) => key(line) !== previous)
  const match = rest.find((line) => key(line) === key(next))
  const requested = next.quantity + (match?.quantity ?? 0)
  const quantity = Math.min(requested, available(next, rest))
  const item = { ...next, quantity, selected: quantity > 0 && (next.selected || !!match?.selected) }
  const index = cart.findIndex((line) => key(line) === previous || key(line) === key(next))
  const result = rest.filter((line) => line !== match)
  result.splice(index < 0 ? result.length : index, 0, item)
  return {
    cart: result,
    notice: quantity < requested ? 'Количество в корзине уменьшено до доступного остатка.' : '',
  }
}

export function restore(lines, products) {
  let cart = []
  let notice = ''
  for (const saved of lines) {
    const product = products.get(saved.id)
    const grind = product?.grinds.includes(saved.grind) ? saved.grind : (product?.grinds[0] ?? null)
    const result = put(cart, { ...saved, product, grind, quantity: saved.quantity || 1 }, null)
    cart = result.cart
    notice ||= result.notice
  }
  return { cart, notice }
}
