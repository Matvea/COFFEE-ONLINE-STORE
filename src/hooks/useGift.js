import { useEffect, useState } from 'react'
import { productById } from '../api/catalog'
import { giftIds } from '../config/shop'
import { available } from '../store/cart'
import { useShop } from './useShop'

export function useGift() {
  const { cart, gift, includeGift, dispatch } = useShop()
  const [items, setItems] = useState(null)
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    Promise.all(giftIds.map((id) => productById(id, controller.signal)))
      .then((data) => {
        if (!controller.signal.aborted) setItems(data.filter(Boolean))
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true)
      })
    return () => controller.abort()
  }, [retry])

  const choices = []
  for (const product of items ?? []) {
    const pack = product.variants.find((v) => v.weight === 250) ?? product.variants[0]
    const line = {
      id: product.id,
      product,
      weight: pack.weight,
      grind: product.grinds[0] ?? null,
      quantity: 1,
      selected: true,
    }
    const warehouse = Object.keys(pack.stock_by_warehouse).find(
      (warehouse) => available({ ...line, warehouse }, cart, true) > 0,
    )
    if (warehouse) choices.push({ ...line, warehouse })
  }
  const current = choices.find((item) => item.id === gift) ?? choices[0]
  const change = (checked, item = current) => dispatch({ type: 'gift', checked, id: item?.id })
  return {
    current,
    includeGift,
    change,
    loading: !items && !failed,
    failed,
    reload: () => {
      setFailed(false)
      setRetry(retry + 1)
    },
    replace:
      choices.length > 1
        ? () => change(true, choices[(choices.indexOf(current) + 1) % choices.length])
        : null,
  }
}
