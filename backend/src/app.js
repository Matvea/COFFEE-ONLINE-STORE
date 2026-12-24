import express from 'express'
import cors from 'cors'
import { buildInventoryMap, listProductsFrom, overlayStock } from './catalog.js'
import { createOrdersService } from './orders.js'

export function createApp({ config, pool, catalog }) {
  const app = express()
  app.disable('x-powered-by')

  const allowedOrigins = new Set(config.clientOrigins)
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.has(origin)) return callback(null, true)
        return callback(null, false)
      },
      methods: ['GET', 'POST', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Idempotency-Key'],
    }),
  )
  app.use(express.json({ limit: '64kb' }))

  const orders = createOrdersService({ pool, catalog })

  async function readInventoryRows() {
    const result = await pool
      .request()
      .query('SELECT product_id, weight, warehouse, stock FROM shop.inventory')
    return result.recordset ?? []
  }

  app.get('/health', (req, res) => res.json({ ok: true }))

  app.get('/api/filters', async (req, res, next) => {
    try {
      res.json({ data: await catalog.getFilters() })
    } catch (error) {
      next(error)
    }
  })

  app.get('/api/products', async (req, res, next) => {
    try {
      const params = new URL(req.originalUrl, 'http://localhost').searchParams
      const [rawProducts, rows] = await Promise.all([catalog.getProducts(), readInventoryRows()])
      const inventory = buildInventoryMap(rows)
      res.json(listProductsFrom(rawProducts, inventory, params))
    } catch (error) {
      next(error)
    }
  })

  app.get('/api/products/:id', async (req, res, next) => {
    try {
      const id = Number(req.params.id)
      if (!Number.isSafeInteger(id) || id <= 0 || !/^\d+$/.test(req.params.id)) {
        return res.status(404).json({ error: { message: 'Товар не найден.' } })
      }
      const raw = await catalog.getProduct(id, { fresh: false })
      if (!raw) return res.status(404).json({ error: { message: 'Товар не найден.' } })
      const inventory = buildInventoryMap(await readInventoryRows())
      res.json({ data: overlayStock(raw, inventory) })
    } catch (error) {
      next(error)
    }
  })

  app.get('/api/img/:name', async (req, res, next) => {
    try {
      const image = await catalog.getImage(req.params.name)
      if (!image) return res.status(404).end()
      res.set('Content-Type', image.contentType)
      res.set('Cache-Control', 'public, max-age=86400')
      res.send(image.body)
    } catch (error) {
      next(error)
    }
  })

  app.post('/orders', async (req, res, next) => {
    try {
      const result = await orders.createOrder(req.body, req.get('Idempotency-Key'))
      res.status(result.status).json(result.body)
    } catch (error) {
      next(error)
    }
  })

  app.use((req, res) => {
    res.status(404).json({ error: { message: 'Маршрут не найден' } })
  })

  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error)
    if (error?.type === 'entity.parse.failed') {
      return res.status(400).json({ error: { message: 'Некорректный JSON' } })
    }
    if (error?.type === 'entity.too.large') {
      return res.status(413).json({ error: { message: 'Слишком большой запрос' } })
    }
    const status = Number.isInteger(error?.status) ? error.status : 500
    if (status >= 500) {
      // Не записываем тела запросов и контакты покупателя.
      console.error(new Date().toISOString(), req.method, req.path, error?.name, error?.code ?? '')
    }
    const message =
      error?.expose && error?.message ? error.message : 'Внутренняя ошибка сервера'
    res.status(status).json({
      error: {
        message,
        ...(error?.code ? { code: error.code } : {}),
      },
    })
  })

  return app
}
