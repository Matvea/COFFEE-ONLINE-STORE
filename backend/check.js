import sql from 'mssql'
import { loadConfig } from './src/config.js'

const config = loadConfig()
const pool = await new sql.ConnectionPool(config.db).connect()
try {
  const result = await pool.request().query('SELECT COUNT(*) AS count FROM shop.inventory')
  console.log(result.recordset[0])
} finally {
  await pool.close()
}
