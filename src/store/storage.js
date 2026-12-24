const storageKey = 'tatte:v1'
const validId = (id) => Number.isSafeInteger(id) && id > 0
const ids = (value) => (Array.isArray(value) ? [...new Set(value.filter(validId))] : [])
export function selection({ id, weight, grind, warehouse, quantity, selected }) {
  return { id, weight, grind, warehouse, quantity, selected }
}
function validLine(item) {
  return (
    item &&
    validId(item.id) &&
    validId(item.weight) &&
    Number.isSafeInteger(item.quantity) &&
    item.quantity >= 0 &&
    (item.grind === null || typeof item.grind === 'string') &&
    typeof item.warehouse === 'string' &&
    typeof item.selected === 'boolean'
  )
}
export function readStore() {
  let saved
  try {
    saved = JSON.parse(localStorage.getItem(storageKey))
  } catch {
    saved = null
  }
  return {
    cart: Array.isArray(saved?.cart) ? saved.cart.filter(validLine).map(selection) : [],
    favorites: ids(saved?.favorites),
    compare: ids(saved?.compare),
    split: saved?.split === true,
    gift: validId(saved?.gift) ? saved.gift : null,
    includeGift: saved?.includeGift !== false,
  }
}
export function saveStore({ cart, favorites, compare, split, gift, includeGift }) {
  try {
    localStorage.setItem(
      storageKey,
      JSON.stringify({ cart: cart.map(selection), favorites, compare, split, gift, includeGift }),
    )
    return true
  } catch {
    return false
  }
}
