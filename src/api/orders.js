// Демо. Содержимое формы не отправляется и не сохраняется.
export async function submitOrder(order) {
  if (!order.items.length || !order.consent) throw new Error('Проверьте состав заказа и согласие')
  return { success: true }
}
