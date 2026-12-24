import sql from 'mssql'
import { createCatalogService } from './src/catalog.js'
import { createApp } from './src/app.js'
import { loadConfig } from './src/config.js'

const config = loadConfig()
const pool = new sql.ConnectionPool(config.db)

try {
  await pool.connect()
  console.log(`SQL Server подключён: ${config.db.server}:${config.db.port}/${config.db.database}`)
} catch (error) {
  console.error('Не удалось подключиться к SQL Server:', error.message)
  process.exit(1)
}

const catalog = createCatalogService({ baseUrl: config.catalogUrl })
const app = createApp({ config, pool, catalog })
const server = app.listen(config.port, () => {
  console.log(`Tatte API: http://localhost:${config.port}`)
  console.log(`Разрешённые origin: ${config.clientOrigins.join(', ')}`)
})

let closing = false
function shutdown() {
  if (closing) return
  closing = true
  server.close(async () => {
    try {
      await pool.close()
    } finally {
      process.exit(0)
    }
  })
  setTimeout(() => process.exit(1), 5000).unref()
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
