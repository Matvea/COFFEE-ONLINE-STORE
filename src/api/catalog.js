const base = (import.meta.env.VITE_API_URL || 'https://wl-it.ru/api').replace(/\/+$/, '')
async function get(path, signal) {
  const request = await fetch(base + path, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
  })
  const json = await request.json()
  if (!request.ok || json.data == null) {
    const error = new Error(json.error?.message || 'Нет данных от сервера')
    error.status = request.status
    throw error
  }
  return json
}

export const products = (params, signal) => get('/products?' + params, signal)
export const filters = async (signal) => (await get('/filters', signal)).data
export const photo = (product) => new URL(product.image, base).href

export async function productById(id, signal) {
  try {
    return (await get('/products/' + id, signal)).data
  } catch (error) {
    if (error.status === 404) return null
    throw error
  }
}
