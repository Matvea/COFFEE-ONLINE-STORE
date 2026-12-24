function required(env, name) {
  const value = env[name]
  if (!value) throw new Error(`Не задана переменная окружения ${name}`)
  return value
}

function positiveInteger(value, fallback, name) {
  if (value == null || value === '') return fallback
  const number = Number(value)
  if (!Number.isSafeInteger(number) || number <= 0) {
    throw new Error(`Переменная ${name} должна быть положительным целым числом`)
  }
  return number
}

export function loadConfig(env = process.env) {
  const origins = (env.CLIENT_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean)

  return {
    port: positiveInteger(env.PORT, 3000, 'PORT'),
    clientOrigins: origins,
    catalogUrl: (env.CATALOG_URL || 'https://wl-it.ru/api').replace(/\/+$/, ''),
    db: {
      server: env.MSSQL_SERVER || 'localhost',
      port: positiveInteger(env.MSSQL_PORT, 1433, 'MSSQL_PORT'),
      database: env.MSSQL_DATABASE || 'tatte',
      user: env.MSSQL_USER || 'tatte_api',
      password: required(env, 'MSSQL_PASSWORD'),
      options: {
        encrypt: env.MSSQL_ENCRYPT === 'true',
        trustServerCertificate: env.MSSQL_TRUST_SERVER_CERTIFICATE !== 'false',
      },
      pool: {
        max: positiveInteger(env.MSSQL_POOL_MAX, 10, 'MSSQL_POOL_MAX'),
        min: 0,
        idleTimeoutMillis: 30000,
      },
      requestTimeout: 15000,
      connectionTimeout: 10000,
    },
  }
}
