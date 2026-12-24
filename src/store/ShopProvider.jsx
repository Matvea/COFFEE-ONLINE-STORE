import { useEffect, useReducer, useState } from 'react'
import { filters, productById } from '../api/catalog'
import { ShopContext } from '../hooks/useShop'
import { initialState, reducer } from './reducer'
import { saveStore } from './storage'

export default function ShopProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, null, initialState)
  const [ids] = useState(() => [...new Set(state.cart.map((line) => line.id))])
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    async function init() {
      try {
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
  }, [ids, state.retry])
  const { ready, cart, favorites, compare, split, gift, includeGift } = state
  useEffect(() => {
    if (ready && !saveStore({ cart, favorites, compare, split, gift, includeGift })) {
      dispatch({ type: 'notice', text: 'Не удалось сохранить выбор в браузере.' })
    }
  }, [ready, cart, favorites, compare, split, gift, includeGift])
  return <ShopContext.Provider value={{ ...state, dispatch }}>{children}</ShopContext.Provider>
}
