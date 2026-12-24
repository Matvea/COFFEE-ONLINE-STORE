import { HttpError } from './errors.js'

export class CatalogUnavailableError extends HttpError {
  constructor() {
    super(503, 'Каталог временно недоступен', 'CATALOG_UNAVAILABLE')
    this.name = 'CatalogUnavailableError'
    this.expose = true
  }
}

export function buildInventoryMap(rows) {
  const map = new Map()
  for (const row of rows) {
    const key = `${row.product_id}:${row.weight}`
    let warehouses = map.get(key)
    if (!warehouses) {
      warehouses = new Map()
      map.set(key, warehouses)
    }
    warehouses.set(row.warehouse, Math.max(0, Number(row.stock) || 0))
  }
  return map
}

function normalizeImage(value) {
  if (typeof value !== 'string' || !value) return value
  if (/^https?:\/\//i.test(value) || value.startsWith('/')) return value
  return '/api/img/' + value.replace(/^\/+/, '')
}

export function overlayStock(product, inventory) {
  const copy = structuredClone(product)
  const originalOrder = Array.isArray(copy.warehouses) ? copy.warehouses : []
  const present = new Set()

  for (const variant of copy.variants ?? []) {
    const inv = inventory.get(`${copy.id}:${variant.weight}`) ?? new Map()
    const base =
      variant.stock_by_warehouse && typeof variant.stock_by_warehouse === 'object'
        ? variant.stock_by_warehouse
        : {}
    const keys = new Set([...Object.keys(base), ...inv.keys()])
    const stockByWarehouse = {}
    let stock = 0
    for (const warehouse of keys) {
      const quantity = Math.max(0, Number(inv.get(warehouse) ?? 0))
      stockByWarehouse[warehouse] = quantity
      stock += quantity
      if (quantity > 0) present.add(warehouse)
    }
    variant.stock_by_warehouse = stockByWarehouse
    variant.stock = stock
  }

  const warehouses = []
  for (const warehouse of originalOrder) {
    if (present.has(warehouse)) {
      warehouses.push(warehouse)
      present.delete(warehouse)
    }
  }
  for (const warehouse of present) warehouses.push(warehouse)

  copy.warehouses = warehouses
  copy.in_stock = (copy.variants ?? []).some((variant) => variant.stock > 0)
  if (typeof copy.image === 'string') copy.image = normalizeImage(copy.image)
  if (Array.isArray(copy.images)) copy.images = copy.images.map(normalizeImage)
  return copy
}

const SCALAR_FIELDS = {
  category: 'category',
  country: 'country',
  roast: 'roast',
  processing: 'processing',
  acidity: 'acidity',
  body: 'body',
}
const ARRAY_FIELDS = {
  feature: 'features',
  flavor: 'flavors',
  flavor_group: 'flavor_groups',
  grind: 'grinds',
  brew_method: 'brew_methods',
}

function splitParam(value) {
  return (value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}

export function filterProducts(products, params) {
  const scalarFilters = {}
  const arrayFilters = {}
  for (const [param, field] of Object.entries(SCALAR_FIELDS)) {
    const values = splitParam(params.get(param))
    if (values.length) scalarFilters[field] = values
  }
  for (const [param, field] of Object.entries(ARRAY_FIELDS)) {
    const values = splitParam(params.get(param))
    if (values.length) arrayFilters[field] = values
  }
  const weights = splitParam(params.get('weight'))
    .map(Number)
    .filter((value) => Number.isFinite(value))
  const warehouses = splitParam(params.get('warehouse'))
  const tab = params.get('tab')
  const inStock = params.get('in_stock')
  const query = (params.get('q') ?? '').trim().toLowerCase()
  const words = query ? query.split(/\s+/).filter(Boolean) : []

  return products.filter((product) => {
    for (const [field, values] of Object.entries(scalarFilters)) {
      if (!values.some((value) => String(product[field]) === value)) return false
    }
    for (const [field, values] of Object.entries(arrayFilters)) {
      const items = Array.isArray(product[field]) ? product[field] : []
      if (!values.some((value) => items.includes(value))) return false
    }
    if (weights.length) {
      const variants = product.variants ?? []
      if (!variants.some((variant) => weights.includes(Number(variant.weight)))) return false
    }
    if (tab && tab !== 'all') {
      const tabs = Array.isArray(product.tabs) ? product.tabs : []
      if (!tabs.includes(tab)) return false
    }
    if (words.length) {
      const haystack = [product.name, product.description, product.slug, product.country]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      if (!words.every((word) => haystack.includes(word))) return false
    }
    if (warehouses.length) {
      const hasStock = (product.variants ?? []).some((variant) =>
        warehouses.some((warehouse) => (variant.stock_by_warehouse?.[warehouse] ?? 0) > 0),
      )
      if (!hasStock) return false
    }
    if (inStock === 'true' || inStock === '1') {
      if (!product.in_stock) return false
    }
    if (inStock === 'false' || inStock === '0') {
      if (product.in_stock) return false
    }
    return true
  })
}

const SORTS = {
  popular: (a, b) => (b.popularity ?? 0) - (a.popularity ?? 0),
  price_asc: (a, b) => (a.price ?? 0) - (b.price ?? 0),
  price_desc: (a, b) => (b.price ?? 0) - (a.price ?? 0),
  rating: (a, b) => (b.rating ?? 0) - (a.rating ?? 0),
  newest: (a, b) => String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')),
  name: (a, b) => String(a.name ?? '').localeCompare(String(b.name ?? ''), 'ru'),
}

export function sortProducts(products, sort) {
  const comparator = SORTS[sort]
  if (!comparator) return [...products]
  return [...products].sort(comparator)
}

export function paginateProducts(products, params) {
  let limit = Number.parseInt(params.get('limit') ?? '', 10)
  if (!Number.isFinite(limit) || limit <= 0) limit = 12
  limit = Math.min(limit, 100)
  let page = Number.parseInt(params.get('page') ?? '', 10)
  if (!Number.isFinite(page) || page <= 0) page = 1
  const total = products.length
  const pages = Math.ceil(total / limit)
  const start = (page - 1) * limit
  return {
    data: products.slice(start, start + limit),
    meta: { total, page, limit, pages },
  }
}

export function listProductsFrom(rawProducts, inventory, params) {
  const overlaid = rawProducts.map((product) => overlayStock(product, inventory))
  const filtered = filterProducts(overlaid, params)
  const sorted = sortProducts(filtered, params.get('sort') ?? '')
  return paginateProducts(sorted, params)
}

export function createCatalogService({
  baseUrl,
  fetchImpl = fetch,
  cacheTtlMs = 30000,
  filtersTtlMs = 300000,
  timeoutMs = 20000,
}) {
  let productsCache = null
  let filtersCache = null

  async function requestJson(path, { allow404 = false } = {}) {
    let response
    try {
      response = await fetchImpl(baseUrl + path, {
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(timeoutMs),
      })
    } catch {
      throw new CatalogUnavailableError()
    }
    if (allow404 && response.status === 404) return null
    let json
    try {
      json = await response.json()
    } catch {
      throw new CatalogUnavailableError()
    }
    if (!response.ok) throw new CatalogUnavailableError()
    return json
  }

  async function loadAllProducts() {
    const first = await requestJson('/products?limit=100&page=1')
    if (!first || !Array.isArray(first.data)) throw new CatalogUnavailableError()
    const items = [...first.data]
    const pages = Math.min(Math.max(1, Number(first.meta?.pages) || 1), 100)
    for (let page = 2; page <= pages; page++) {
      const next = await requestJson(`/products?limit=100&page=${page}`)
      if (!next || !Array.isArray(next.data)) throw new CatalogUnavailableError()
      items.push(...next.data)
    }
    return items
  }

  async function getProducts() {
    if (productsCache && Date.now() - productsCache.at < cacheTtlMs) return productsCache.items
    try {
      const items = await loadAllProducts()
      productsCache = { at: Date.now(), items }
      return items
    } catch (error) {
      if (productsCache) return productsCache.items
      throw error
    }
  }

  async function getFilters() {
    if (filtersCache && Date.now() - filtersCache.at < filtersTtlMs) return filtersCache.data
    try {
      const json = await requestJson('/filters')
      if (!json || !json.data) throw new CatalogUnavailableError()
      filtersCache = { at: Date.now(), data: json.data }
      return json.data
    } catch (error) {
      if (filtersCache) return filtersCache.data
      throw error
    }
  }

  async function getProduct(id, { fresh = false } = {}) {
    if (!fresh) {
      const items = await getProducts()
      return items.find((product) => product.id === id) ?? null
    }
    const json = await requestJson(`/products/${encodeURIComponent(id)}`, { allow404: true })
    return json?.data ?? null
  }

  async function getImage(name) {
    if (!/^[a-z0-9][a-z0-9._-]*$/i.test(name)) return null
    let response
    try {
      response = await fetchImpl(`${baseUrl}/img/${encodeURIComponent(name)}`, {
        signal: AbortSignal.timeout(timeoutMs),
      })
    } catch {
      throw new CatalogUnavailableError()
    }
    if (response.status === 404) return null
    if (!response.ok) throw new CatalogUnavailableError()
    const contentType = response.headers?.get?.('content-type') || 'application/octet-stream'
    const body = Buffer.from(await response.arrayBuffer())
    return { contentType, body }
  }

  return { getProducts, getFilters, getProduct, getImage }
}
