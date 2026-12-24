// Копия правил фронтенда (src/config/shop.js). Держите значения синхронизированными.
export const promoCodes = { TATTE10: 10 }
export const giftIds = [70, 10, 52]
export const dispatchDays = { 'saint-petersburg': 1, moscow: 2, sochi: 3 }
export const deliveries = [
  {
    id: 'center',
    price: 200,
    freeFrom: 6000,
    label:
      'Бесплатная доставка при заказе от 6000 ₽ осуществляется в квадрате: Аль-Фараби – Достык – Райымбека – Саина.',
  },
  {
    id: 'outer',
    price: 500,
    minimum: 6000,
    label:
      'Доставка за квадратом осуществляется до: Мамыр – Кажимукана – Барибаева – Рыскулова – Яссауи при заказе от 6000 ₽. Стоимость 500 ₽',
  },
  {
    id: 'other',
    price: 700,
    label: 'Доставка в другой район Алматы. Стоимость рассчитывается индивидуально',
  },
  { id: 'express', price: 900, label: 'Срочная доставка за 2 часа' },
]
export const payments = [
  { id: 'card', label: 'Безналичный расчет - оплата на карту VISA (для физ. лиц)' },
  { id: 'cash', label: 'Оплата наличными в пункте выдачи или курьеру, г. Алматы' },
  { id: 'cod', label: 'Оплата наложенным платежом' },
  { id: 'invoice', label: 'Оплата по счету для юр. лиц' },
]
