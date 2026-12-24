import sql from 'mssql'

const server = process.env.MSSQL_SERVER || 'localhost'
const port = Number(process.env.MSSQL_PORT || 1433)
const baseUrl = (process.env.CATALOG_URL || 'https://wl-it.ru/api').replace(/\/+$/, '')
const ownerUser = process.env.MSSQL_OWNER_USER || 'tatte_owner'
const ownerPassword = process.env.MSSQL_OWNER_PASSWORD || process.env.TATTE_OWNER_PASSWORD
if (!ownerPassword) throw new Error('Не задан TATTE_OWNER_PASSWORD в .env')

async function getJson(url) {
  const response = await fetch(url, {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(20000),
  })
  if (!response.ok) throw new Error(`Каталог ответил ${response.status}: ${url}`)
  return response.json()
}

const first = await getJson(`${baseUrl}/products?limit=100&page=1`)
const products = [...(first.data ?? [])]
const pages = Math.min(Math.max(1, Number(first.meta?.pages) || 1), 100)
for (let page = 2; page <= pages; page++) {
  const next = await getJson(`${baseUrl}/products?limit=100&page=${page}`)
  products.push(...(next.data ?? []))
}

const pool = await new sql.ConnectionPool({
  server,
  port,
  database: process.env.MSSQL_DATABASE || 'tatte',
  user: ownerUser,
  password: ownerPassword,
  options: {
    encrypt: process.env.MSSQL_ENCRYPT === 'true',
    trustServerCertificate: process.env.MSSQL_TRUST_SERVER_CERTIFICATE !== 'false',
  },
  pool: { max: 1, min: 1 },
  connectionTimeout: 10000,
  requestTimeout: 15000,
}).connect()

let inserted = 0
let skipped = 0
let processed = 0

try {
  for (const product of products) {
    for (const variant of product.variants ?? []) {
      for (const [warehouse, stock] of Object.entries(variant.stock_by_warehouse ?? {})) {
        processed++
        const result = await pool
          .request()
          .input('productId', sql.Int, product.id)
          .input('weight', sql.Int, variant.weight)
          .input('warehouse', sql.NVarChar(50), warehouse)
          .input('stock', sql.Int, Math.max(0, Number(stock) || 0))
          .query(`
            INSERT INTO shop.inventory (product_id, weight, warehouse, stock)
            SELECT @productId, @weight, @warehouse, @stock
            WHERE NOT EXISTS (
              SELECT 1 FROM shop.inventory
              WHERE product_id = @productId AND weight = @weight AND warehouse = @warehouse
            )
          `)
        if (result.rowsAffected?.[0]) inserted++
        else skipped++
      }
    }
  }
  console.log(
    `Каталог: товаров ${products.length}, складских позиций ${processed}. Добавлено ${inserted}, уже было ${skipped}.`,
  )
} finally {
  await pool.close()
}
