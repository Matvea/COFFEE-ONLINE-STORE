import { key, put, restore } from './cart.js'
import { readStore } from './storage.js'

const emptyOrder = {
  agreed: false,
  split: false,
  includeGift: true,
  gift: null,
  orderGift: null,
  notice: '',
}

export function initialState() {
  return { ...emptyOrder, ...readStore(), ready: false, error: false, retry: 0, refresh: 0 }
}

export function reducer(state, action) {
  const { cart } = state
  switch (action.type) {
    case 'loaded': {
      const restored = restore(cart, action.products)
      const notice = [...new Set([state.notice, restored.notice].filter(Boolean))].join(' ')
      return {
        ...state,
        ...restored,
        notice,
        filters: action.filters,
        ready: true,
      }
    }
    case 'failed':
      return { ...state, error: true }
    case 'retry':
      return { ...state, error: false, retry: state.retry + 1 }
    case 'refresh':
      return { ...state, error: false, refresh: state.refresh + 1, notice: action.notice ?? state.notice }
    case 'notice':
      return { ...state, notice: action.text }
    case 'toggle': {
      const list = state[action.list]
      const updated = list.includes(action.id)
        ? list.filter((id) => id !== action.id)
        : [...list, action.id]
      return { ...state, [action.list]: updated }
    }
    case 'put':
      return { ...state, ...put(cart, action.line, action.previous), agreed: false }
    case 'remove': {
      const remaining = cart.filter((line) => key(line) !== action.key)
      return { ...state, ...(remaining.length ? {} : emptyOrder), cart: remaining, agreed: false }
    }
    case 'select':
      return {
        ...state,
        agreed: false,
        cart: cart.map((line) =>
          (!action.key || key(line) === action.key) && line.quantity
            ? { ...line, selected: action.checked }
            : line,
        ),
      }
    case 'agree':
      return { ...state, agreed: action.checked }
    case 'split':
      return { ...state, split: action.value, agreed: false }
    case 'gift':
      return { ...state, gift: action.id, includeGift: action.checked, agreed: false }
    case 'checkout':
      return { ...state, orderGift: action.gift }
    case 'clear':
      return { ...state, ...emptyOrder, cart: [] }
    case 'ordered':
      return { ...state, ...emptyOrder, cart: cart.filter((item) => !action.keys.includes(key(item))) }
    default:
      throw new Error('Неизвестное действие корзины')
  }
}
