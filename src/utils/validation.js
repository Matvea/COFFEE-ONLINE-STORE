export function validate(data, agreed) {
  const errors = {}
  for (const name of ['firstName', 'lastName', 'phone', 'email', 'city', 'street', 'house']) {
    if (!data[name]?.trim()) errors[name] = 'Заполните поле'
  }
  if (!errors.phone && !/^\+7\d{10}$/.test(data.phone.replace(/[()\s-]/g, ''))) {
    errors.phone = 'Введите +7 и 10 цифр'
  }
  if (!errors.email && !/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(data.email.trim())) {
    errors.email = 'Проверьте адрес электронной почты'
  }
  if (!agreed) errors.agreed = 'Подтвердите согласие с условиями'
  return errors
}
