const currency = new Intl.NumberFormat('ru-RU', { useGrouping: 'always' })
export const rub = (amount) => currency.format(amount) + ' ₽'
const plural = new Intl.PluralRules('ru')
const forms = { one: 'товар', few: 'товара', many: 'товаров' }
export const countText = (n) => n + ' ' + forms[plural.select(n)]
export const label = (options, value) => options.find((option) => option.value === value)?.label ?? value
