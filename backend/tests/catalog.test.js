import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildInventoryMap,
  filterProducts,
  overlayStock,
  paginateProducts,
  sortProducts,
} from '../src/catalog.js'

function product(id, overrides = {}) {
  return {
    id,
    name: 'Кофе ' + id,
    description: 'Учебный сорт кофе',
    slug: 'coffee-' + id,
    country: 'india',
    category: 'filter',
    roast: 'medium',
    processing: 'washed',
    features: ['single-origin'],
    flavors: ['fruits'],
    flavor_groups: ['fruits-berries'],
    grinds: ['beans', 'turka'],
    brew_methods: ['v60'],
    tabs: ['all'],
    price: 500 + id,
    popularity: id,
    rating: 4.5,
    created_at: '2026-01-10',
    image: '/api/img/coffee.png',
    images: ['/api/img/coffee.png'],
    warehouses: ['saint-petersburg', 'moscow', 'sochi'],
    variants: [
      {
        weight: 250,
        price: 900,
        old_price: null,
        units: null,
        stock: 10,
        stock_by_warehouse: { 'saint-petersburg': 2, moscow: 5, sochi: 3 },
      },
    ],
    ...overrides,
  }
}

const inventory = buildInventoryMap([
  { product_id: 1, weight: 250, warehouse: 'moscow', stock: 3 },
  { product_id: 2, weight: 55, warehouse: 'sochi', stock: 4 },
])

const raw = [
  product(1, { popularity: 10, price: 300 }),
  product(2, {
    popularity: 20,
    price: 200,
    grinds: [],
    variants: [
      {
        weight: 55,
        price: 470,
        old_price: null,
        units: 10,
        stock: 99,
        stock_by_warehouse: { 'saint-petersburg': 1, moscow: 1, sochi: 2 },
      },
    ],
  }),
]

test('Остатки заменяются данными inventory, пересчитываются stock, warehouses, in_stock', () => {
  const first = overlayStock(raw[0], inventory)
  assert.equal(first.in_stock, true)
  assert.deepEqual(first.warehouses, ['moscow'])
  assert.equal(first.variants[0].stock, 3)
  assert.deepEqual(first.variants[0].stock_by_warehouse, {
    'saint-petersburg': 0,
    moscow: 3,
    sochi: 0,
  })
  const second = overlayStock(raw[1], inventory)
  assert.equal(second.in_stock, true)
  assert.deepEqual(second.warehouses, ['sochi'])
  assert.equal(second.variants[0].stock, 4)
  const absent = overlayStock(raw[0], new Map())
  assert.equal(absent.in_stock, false)
  assert.deepEqual(absent.warehouses, [])
  assert.equal(absent.variants[0].stock, 0)
})

test('Фильтры по складу и наличию работают до пагинации', () => {
  const overlaid = raw.map((item) => overlayStock(item, inventory))
  assert.deepEqual(
    filterProducts(overlaid, new URLSearchParams('warehouse=moscow')).map((item) => item.id),
    [1],
  )
  assert.deepEqual(
    filterProducts(overlaid, new URLSearchParams('in_stock=true')).map((item) => item.id),
    [1, 2],
  )
  const filtered = filterProducts(overlaid, new URLSearchParams('warehouse=sochi'))
  const page = paginateProducts(filtered, new URLSearchParams('limit=1&page=1'))
  assert.equal(page.meta.total, 1)
  assert.equal(page.meta.pages, 1)
  assert.deepEqual(
    page.data.map((item) => item.id),
    [2],
  )
  const other = filterProducts(overlaid, new URLSearchParams('warehouse=saint-petersburg'))
  assert.deepEqual(other, [])
  const all = paginateProducts(overlaid, new URLSearchParams('limit=1&page=2'))
  assert.equal(all.meta.total, 2)
  assert.equal(all.meta.pages, 2)
  assert.deepEqual(
    all.data.map((item) => item.id),
    [2],
  )
})

test('Фильтры по характеристикам, вкладке, поиску и сортировки', () => {
  const overlaid = raw.map((item) => overlayStock(item, inventory))
  assert.equal(filterProducts(overlaid, new URLSearchParams('category=capsules')).length, 0)
  assert.equal(filterProducts(overlaid, new URLSearchParams('grind=beans')).length, 1)
  assert.equal(filterProducts(overlaid, new URLSearchParams('weight=55')).length, 1)
  assert.equal(filterProducts(overlaid, new URLSearchParams('feature=single-origin')).length, 2)
  assert.equal(filterProducts(overlaid, new URLSearchParams('q=учебный')).length, 2)
  assert.equal(filterProducts(overlaid, new URLSearchParams('q=нет')).length, 0)
  assert.deepEqual(
    sortProducts(overlaid, 'price_asc').map((item) => item.id),
    [2, 1],
  )
  assert.deepEqual(
    sortProducts(overlaid, 'price_desc').map((item) => item.id),
    [1, 2],
  )
  assert.deepEqual(
    sortProducts(overlaid, 'popular').map((item) => item.id),
    [2, 1],
  )
})

test('Пагинация возвращает meta как учебный API', () => {
  const empty = paginateProducts([], new URLSearchParams('limit=12&page=1'))
  assert.deepEqual(empty, { data: [], meta: { total: 0, page: 1, limit: 12, pages: 0 } })
  const clamped = paginateProducts(raw, new URLSearchParams('limit=9999&page=0'))
  assert.equal(clamped.meta.limit, 100)
  assert.equal(clamped.meta.page, 1)
})
