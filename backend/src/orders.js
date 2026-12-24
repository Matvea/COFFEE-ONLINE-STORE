import sql from 'mssql'
import { HttpError, ValidationError } from './errors.js'
import { calculateTotals, deliveryById } from './pricing.js'
import { dispatchDays, giftIds } from './shop.js'
import { parseOrderPayload } from './validation.js'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const INT_MAX = 2147483647

class InsufficientStockError extends Error {}

function price(value, label) {
  const number = Number(value)
  if (!Number.isSafeInteger(number) || number < 0 || number > INT_MAX) {
    throw new HttpError(502, `Некорректные данные каталога: ${label}`, 'CATALOG_INVALID')
  }
  return number
}

function checkGrind(product, grind, label) {
  const grinds = Array.isArray(product.grinds) ? product.grinds : []
  if (grinds.length === 0) {
    if (grind !== null) throw new ValidationError(`Для позиции «${label}» помол не выбирается`)
  } else if (!grinds.includes(grind)) {
    throw new ValidationError(`Недопустимый помол для позиции «${label}»`)
  }
}

function checkWarehouse(stockByWarehouse, warehouse, label) {
  if (
    !stockByWarehouse ||
    typeof stockByWarehouse !== 'object' ||
    !Object.hasOwn(stockByWarehouse, warehouse) ||
    !Object.hasOwn(dispatchDays, warehouse)
  ) {
    throw new ValidationError(`Склад недоступен для позиции «${label}»`)
  }
}

function getProductOrThrow(products, id, label) {
  const product = products.get(id)
  if (!product) throw new ValidationError(`Товар «${label}» не найден`)
  return product
}

// Сопоставляет заказ с доверенным каталогом и считает суммы по правилам магазина.
export function resolveOrder(order, products) {
  const lines = []
  const orderItems = []

  for (const item of order.items) {
    const product = getProductOrThrow(products, item.id, item.id)
    const variant = (product.variants ?? []).find((entry) => entry.weight === item.weight)
    if (!variant) throw new ValidationError('Выбранная упаковка недоступна')
    checkGrind(product, item.grind, product.name ?? product.id)
    checkWarehouse(variant.stock_by_warehouse, item.warehouse, product.name ?? product.id)

    const unitPrice = price(variant.price, 'цена')
    const listPrice = price(variant.old_price ?? variant.price, 'старая цена')
    if (listPrice < unitPrice) {
      throw new HttpError(502, 'Некорректные данные каталога: старая цена', 'CATALOG_INVALID')
    }
    const units = variant.units == null ? null : Number(variant.units)
    if (units !== null && (!Number.isInteger(units) || units <= 0)) {
      throw new HttpError(502, 'Некорректные данные каталога: количество в упаковке', 'CATALOG_INVALID')
    }
    if (typeof product.name !== 'string' || !product.name) {
      throw new HttpError(502, 'Некорректные данные каталога: название', 'CATALOG_INVALID')
    }

    lines.push({
      price: unitPrice,
      oldPrice: listPrice,
      quantity: item.quantity,
      warehouse: item.warehouse,
      isWeekly: !!product.is_weekly,
    })
    orderItems.push({
      productId: product.id,
      productName: product.name,
      weight: item.weight,
      units,
      warehouse: item.warehouse,
      grind: item.grind,
      quantity: item.quantity,
      unitPrice,
      listPrice,
      isGift: false,
    })
  }

  if (order.gift) {
    const gift = order.gift
    if (!giftIds.includes(gift.id)) throw new ValidationError('Этот товар нельзя выбрать подарком')
    const product = getProductOrThrow(products, gift.id, 'подарок')
    const variants = product.variants ?? []
    const pack = variants.find((variant) => variant.weight === 250) ?? variants[0]
    if (!pack) throw new ValidationError('Подарок недоступен')
    if (gift.weight !== pack.weight) throw new ValidationError('Недоступная упаковка подарка')
    checkGrind(product, gift.grind, 'подарок')
    checkWarehouse(pack.stock_by_warehouse, gift.warehouse, 'подарок')
    if (typeof product.name !== 'string' || !product.name) {
      throw new HttpError(502, 'Некорректные данные каталога: название', 'CATALOG_INVALID')
    }
    const units = pack.units == null ? null : Number(pack.units)
    if (units !== null && (!Number.isInteger(units) || units <= 0)) {
      throw new HttpError(502, 'Некорректные данные каталога: количество в упаковке', 'CATALOG_INVALID')
    }
    orderItems.push({
      productId: product.id,
      productName: product.name,
      weight: pack.weight,
      units,
      warehouse: gift.warehouse,
      grind: gift.grind,
      quantity: 1,
      unitPrice: 0,
      listPrice: 0,
      isGift: true,
    })
  }

  const delivery = deliveryById(order.delivery)
  if (!delivery) throw new ValidationError('Неизвестный способ доставки')
  const totals = calculateTotals(lines, order.split, delivery, order.promoCode)

  if (delivery.minimum != null && totals.subtotal < delivery.minimum) {
    throw new ValidationError('Условия выбранной доставки не выполнены')
  }
  for (const [key, value] of Object.entries({
    goods: totals.goods,
    discount: totals.discount,
    shipping: totals.shipping,
    total: totals.total,
  })) {
    if (!Number.isSafeInteger(value) || value < 0 || value > INT_MAX) {
      throw new ValidationError('Слишком большая сумма заказа')
    }
    if (key === 'discount' && value > totals.goods) {
      throw new ValidationError('Некорректная скидка заказа')
    }
  }

  const grouped = new Map()
  for (const item of orderItems) {
    const key = `${item.productId}:${item.weight}:${item.warehouse}`
    const current = grouped.get(key)
    if (current) current.quantity += item.quantity
    else
      grouped.set(key, {
        productId: item.productId,
        weight: item.weight,
        warehouse: item.warehouse,
        quantity: item.quantity,
      })
  }
  const groups = [...grouped.values()].sort(
    (a, b) =>
      a.productId - b.productId ||
      a.weight - b.weight ||
      a.warehouse.localeCompare(b.warehouse, 'en'),
  )
  for (const group of groups) {
    if (group.quantity > INT_MAX) throw new ValidationError('Слишком большое количество товара')
  }

  return { order, delivery, totals, orderItems, groups }
}

const INSERT_ORDER = `
INSERT INTO shop.orders
  (request_id, customer, address, comment, delivery, split, payment, promo_code,
   goods, discount, shipping, consent_at)
OUTPUT INSERTED.id, INSERTED.total
SELECT @requestId, @customer, @address, @comment, @delivery, @split, @payment, @promoCode,
       @goods, @discount, @shipping, SYSDATETIMEOFFSET()
WHERE NOT EXISTS (SELECT 1 FROM shop.orders WHERE request_id = @requestId)
`

const UPDATE_STOCK = `
UPDATE shop.inventory
SET stock = stock - @quantity
OUTPUT INSERTED.stock
WHERE product_id = @productId AND weight = @weight AND warehouse = @warehouse
  AND stock >= @quantity
`

const INSERT_ITEM = `
INSERT INTO shop.order_items
  (order_id, product_id, product_name, weight, units, warehouse, grind,
   quantity, unit_price, list_price, is_gift)
VALUES
  (@orderId, @productId, @productName, @weight, @units, @warehouse, @grind,
   @quantity, @unitPrice, @listPrice, @isGift)
`

function errorNumber(error) {
  return (
    error?.number ?? error?.originalError?.number ?? error?.originalError?.info?.number ?? null
  )
}

export function createOrdersService({ pool, catalog }) {
  async function findExisting(requestId) {
    const result = await pool
      .request()
      .input('requestId', sql.UniqueIdentifier, requestId)
      .query('SELECT id, total FROM shop.orders WHERE request_id = @requestId')
    const row = result.recordset?.[0]
    return row ? { id: String(row.id), total: Number(row.total) } : null
  }

  async function createOrder(body, rawRequestId) {
    const key = typeof rawRequestId === 'string' ? rawRequestId.trim() : ''
    if (!UUID_RE.test(key)) {
      throw new HttpError(400, 'Нужен корректный заголовок Idempotency-Key (UUID)', 'BAD_IDEMPOTENCY_KEY')
    }
    const requestId = key.toLowerCase()

    const existing = await findExisting(requestId)
    if (existing) return { status: 200, body: existing }

    const order = parseOrderPayload(body)
    const ids = [
      ...new Set([
        ...order.items.map((item) => item.id),
        ...(order.gift ? [order.gift.id] : []),
      ]),
    ]
    const pairs = await Promise.all(
      ids.map(async (id) => [id, await catalog.getProduct(id, { fresh: true })]),
    )
    const resolved = resolveOrder(order, new Map(pairs))

    const transaction = new sql.Transaction(pool)
    let finished = false

    try {
      await transaction.begin(sql.ISOLATION_LEVEL.READ_COMMITTED)

      const inserted = await new sql.Request(transaction)
        .input('requestId', sql.UniqueIdentifier, requestId)
        .input('customer', sql.NVarChar(sql.MAX), JSON.stringify(order.customer))
        .input('address', sql.NVarChar(sql.MAX), JSON.stringify(order.address))
        .input('comment', sql.NVarChar(sql.MAX), order.comment || null)
        .input('delivery', sql.NVarChar(50), order.delivery)
        .input('split', sql.Bit, order.split)
        .input('payment', sql.NVarChar(50), order.payment)
        .input('promoCode', sql.NVarChar(50), order.promoCode || null)
        .input('goods', sql.Int, resolved.totals.goods)
        .input('discount', sql.Int, resolved.totals.discount)
        .input('shipping', sql.Int, resolved.totals.shipping)
        .query(INSERT_ORDER)

      const created = inserted.recordset?.[0]
      if (!created) {
        finished = true
        try {
          await transaction.rollback()
        } catch {
          // транзакция уже завершена
        }
        const found = await findExisting(requestId)
        if (!found) throw new Error('Не удалось прочитать повторный заказ')
        return { status: 200, body: found }
      }

      for (const group of resolved.groups) {
        const updated = await new sql.Request(transaction)
          .input('quantity', sql.Int, group.quantity)
          .input('productId', sql.Int, group.productId)
          .input('weight', sql.Int, group.weight)
          .input('warehouse', sql.NVarChar(50), group.warehouse)
          .query(UPDATE_STOCK)
        if (!updated.recordset?.length) throw new InsufficientStockError()
      }

      for (const item of resolved.orderItems) {
        await new sql.Request(transaction)
          .input('orderId', sql.BigInt, String(created.id))
          .input('productId', sql.Int, item.productId)
          .input('productName', sql.NVarChar(300), item.productName)
          .input('weight', sql.Int, item.weight)
          .input('units', sql.Int, item.units)
          .input('warehouse', sql.NVarChar(50), item.warehouse)
          .input('grind', sql.NVarChar(50), item.grind)
          .input('quantity', sql.Int, item.quantity)
          .input('unitPrice', sql.Int, item.unitPrice)
          .input('listPrice', sql.Int, item.listPrice)
          .input('isGift', sql.Bit, item.isGift)
          .query(INSERT_ITEM)
      }

      await transaction.commit()
      finished = true
      return { status: 201, body: { id: String(created.id), total: Number(created.total) } }
    } catch (error) {
      if (!finished) {
        try {
          await transaction.rollback()
        } catch {
          // транзакция уже отменена сервером
        }
      }
      const number = errorNumber(error)
      if (number === 2627 || number === 2601) {
        const found = await findExisting(requestId)
        if (found) return { status: 200, body: found }
      }
      if (error instanceof InsufficientStockError) {
        throw new HttpError(409, 'Недостаточно товара на складе', 'INSUFFICIENT_STOCK')
      }
      throw error
    }
  }

  return { createOrder }
}
