import { useEffect, useReducer, useRef } from 'react'
import { filters, productById } from '../api/catalog'
import { ShopContext } from '../hooks/useShop'
import { initialState, reducer } from './reducer'
import { saveStore } from './storage'

export default function ShopProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, null, initialState)
  const cartRef = useRef(state.cart)
  useEffect(() => {
    cartRef.current = state.cart
  }, [state.cart])
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    async function init() {
      try {
        const ids = [...new Set(cartRef.current.map((line) => line.id))]
        const [options, pairs] = await Promise.all([
          filters(signal),
          Promise.all(ids.map(async (id) => [id, await productById(id, signal)])),
        ])
        if (!signal.aborted) dispatch({ type: 'loaded', filters: options, products: new Map(pairs) })
      } catch {
        if (!signal.aborted) dispatch({ type: 'failed' })
      }
    }
    init()
    return () => controller.abort()
  }, [state.retry, state.refresh])
  const { ready, cart, favorites, compare, split, gift, includeGift } = state
  useEffect(() => {
    if (ready && !saveStore({ cart, favorites, compare, split, gift, includeGift })) {
      dispatch({ type: 'notice', text: 'Не удалось сохранить выбор в браузере.' })
    }
  }, [ready, cart, favorites, compare, split, gift, includeGift])
  return <ShopContext.Provider value={{ ...state, dispatch }}>{children}</ShopContext.Provider>
}
