import { useEffect, useRef, useState } from 'react'
import { products } from '../api/catalog'

export const groups = {
  acidity: 'Кислотность',
  body: 'Плотность',
  roast: 'Степень обжарки',
  flavor_group: 'Вкус',
  country: 'Страна произрастания',
  feature: 'Особенности кофе',
}

function pageNumber(value, fallback) {
  const n = Number(value)
  return Number.isSafeInteger(n) && n > 0 ? n : fallback
}

export function useCatalog(params) {
  const base = new URLSearchParams({ limit: '12' })
  for (const field of [...Object.keys(groups), 'tab', 'sort', 'q']) {
    if (params.get(field)) base.set(field, params.get(field))
  }
  const query = base.toString()
  const page = pageNumber(params.get('page'), 1)
  const from = Math.min(page, pageNumber(params.get('from'), page))
  const [attempt, retry] = useState(0)
  const request = [query, page, from, attempt].join('|')
  const [result, setResult] = useState({})
  const cache = useRef(new Map())

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    async function load() {
      try {
        const getPage = (n) => products(query + '&page=' + n, signal)
        const last = await getPage(page)
        if (signal.aborted) return
        const batch = new Map()
        // Восстанавливаем диапазон «Показать ещё» после перезагрузки ссылки.
        if (page <= last.meta.pages) {
          for (let n = from; n < page; n++) {
            const id = query + ':' + n
            const data = cache.current.get(id) ?? (await getPage(n)).data
            if (signal.aborted) return
            batch.set(id, data)
          }
        }
        batch.set(query + ':' + page, last.data)
        cache.current = batch
        setResult({ request, query, from, meta: last.meta, data: [...batch.values()].flat() })
      } catch {
        if (!signal.aborted) setResult({ request, error: true })
      }
    }
    load()
    return () => controller.abort()
  }, [query, page, from, request])

  const loading = request !== result.request
  const visible = !loading || (result.query === query && result.from === from && page > from)
  return { ...(visible ? result : {}), loading, page, from, reload: () => retry((value) => value + 1) }
}
