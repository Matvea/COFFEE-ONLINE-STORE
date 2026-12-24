// Запрос к локальному API заказов. Значение по умолчанию помогает при запуске без .env.local.
export async function submitOrder(order, requestId) {
  const url = import.meta.env.VITE_ORDERS_URL || 'http://localhost:3000/orders'
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': requestId },
    body: JSON.stringify(order),
  })
  let result = {}
  try {
    result = await response.json()
  } catch {
    // Ответ без JSON обработаем как ошибку ниже.
  }
  if (!response.ok || !result.id) {
    const error = new Error(result.error?.message || 'Не удалось создать заказ')
    error.status = response.status
    error.code = result.error?.code
    throw error
  }
  return result
}
