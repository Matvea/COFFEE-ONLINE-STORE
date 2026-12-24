import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sql from 'mssql'

const dir = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(dir, '..')

function required(name) {
  const value = process.env[name]
  if (!value) throw new Error(`Не задана переменная окружения ${name}`)
  return value
}

function sqlString(value) {
  return value.replace(/'/g, "''")
}

const adminUser = process.env.MSSQL_ADMIN_USER || 'sa'
const adminPassword = process.env.MSSQL_ADMIN_PASSWORD || required('MSSQL_SA_PASSWORD')
const ownerPassword = required('TATTE_OWNER_PASSWORD')
const apiPassword = required('MSSQL_PASSWORD')
const server = process.env.MSSQL_SERVER || 'localhost'
const port = Number(process.env.MSSQL_PORT || 1433)
const database = process.env.MSSQL_DATABASE || 'tatte'
const baseOptions = {
  encrypt: process.env.MSSQL_ENCRYPT === 'true',
  trustServerCertificate: process.env.MSSQL_TRUST_SERVER_CERTIFICATE !== 'false',
}

const template = await fs.readFile(path.join(root, 'sql', 'init.sql'), 'utf8')
const script = template
  .replaceAll('__OWNER_PASSWORD__', sqlString(ownerPassword))
  .replaceAll('__API_PASSWORD__', sqlString(apiPassword))
const batches = script
  .split(/^[ \t]*GO[ \t]*\r?$/gim)
  .map((batch) => batch.trim())
  .filter(Boolean)

const useDatabaseIndex = batches.findIndex((batch) => /^USE\s+tatte\s*;?$/i.test(batch))
if (useDatabaseIndex < 0) throw new Error('В sql/init.sql не найден блок USE tatte')

async function runBatches(dbName, selected) {
  const pool = new sql.ConnectionPool({
    server,
    port,
    database: dbName,
    user: adminUser,
    password: adminPassword,
    options: baseOptions,
    pool: { max: 1, min: 1 },
    connectionTimeout: 10000,
    requestTimeout: 30000,
  })
  try {
    await pool.connect()
    for (const batch of selected) {
      await pool.request().batch(batch)
    }
  } finally {
    await pool.close()
  }
}

// Сначала создаём базу и входы в master, затем создаём объекты уже внутри tatte.
await runBatches('master', batches.slice(0, useDatabaseIndex))
await runBatches(database, batches.slice(useDatabaseIndex + 1))

console.log(`База ${database} готова: выполнено ${batches.length - 1} блоков SQL.`)
console.log('Созданы входы tatte_owner и tatte_api, схема shop и тестовый остаток 10/250/moscow = 3.')
