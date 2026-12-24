import { test, expect } from '@playwright/test'

const option = (value, label) => ({ value, label })
const filters = {
  category: [option('filter', 'Для фильтра')],
  processing: [option('washed', 'Мытая')],
  acidity: [option(1, 'Низкая'), option(2, 'Средняя')],
  body: [],
  country: [],
  roast: [],
  feature: [],
  flavor_group: [],
  tab: [option('all', 'Все'), option('popular', 'Популярное')],
  grind: [option('beans', 'В зёрнах'), option('turka', 'Для турки')],
  warehouse: [option('moscow', 'Москва'), option('sochi', 'Сочи')],
}

function product(id, stock) {
  return {
    id,
    name: 'Кофе ' + id,
    category: 'filter',
    grinds: ['beans', 'turka'],
    processing: 'washed',
    cupping_label: '85+',
    cupping_score: 85,
    rating: 4,
    reviews_count: 7,
    acidity_score: 4,
    body_score: 5,
    description: 'Фрукты и карамель',
    image: '/api/img/coffee.png',
    variants: [100, 250].map((weight) => ({
      weight,
      stock: stock + 5,
      price: weight * 3,
      old_price: weight * 4,
      stock_by_warehouse: { moscow: stock, sochi: 5 },
    })),
  }
}

async function setup(page) {
  const state = { stock: 3, error: false, urls: [], issues: [], orders: [], failOrder: null }
  page.on('pageerror', (e) => state.issues.push(e.message))
  page.on('console', (m) => {
    if (['warning', 'error'].includes(m.type()) && !m.text().includes('Failed to load resource'))
      state.issues.push(m.text())
  })
  const onApi = (route) => {
    const url = new URL(route.request().url())
    const name = url.pathname.split('/').pop()
    if (name === 'coffee.png') return route.fulfill({ path: 'design/assets/bd50c27b96779e66.png' })
    if (name === 'filters') return route.fulfill({ json: { data: filters } })
    if (name !== 'products') return route.fulfill({ json: { data: product(Number(name), state.stock) } })
    state.urls.push(url.searchParams)
    if (state.error) return route.fulfill({ status: 503, json: { error: { message: 'Сбой' } } })
    const n = Number(url.searchParams.get('page'))
    const empty = url.searchParams.get('q') === 'пусто'
    return route.fulfill({
      json: {
        data: empty ? [] : [product(n, state.stock)],
        meta: { total: empty ? 0 : 2, page: n, pages: empty ? 0 : 2 },
      },
    })
  }
  await page.route('https://wl-it.ru/api/**', onApi)
  await page.route('http://localhost:3000/api/**', onApi)
  await page.route('http://localhost:3000/orders', (route) => {
    const request = route.request()
    state.orders.push({
      key: request.headers()['idempotency-key'],
      body: request.postDataJSON(),
    })
    if (state.failOrder === 'network') {
      state.failOrder = null
      return route.abort('failed')
    }
    if (state.failOrder === 409) {
      state.failOrder = null
      return route.fulfill({
        status: 409,
        json: { error: { message: 'Недостаточно товара на складе', code: 'INSUFFICIENT_STOCK' } },
      })
    }
    return route.fulfill({ status: 201, json: { id: '1', total: 1338 } })
  })
  return state
}

async function fillCheckout(page) {
  for (const [name, text] of Object.entries({
    firstName: 'Иван',
    lastName: 'Иванов',
    phone: '+79991234567',
    email: 'demo@example.org',
    city: 'Алматы',
    street: 'Тестовая',
    house: '1',
  })) {
    await page.locator('[name=' + name + ']').fill(text)
  }
}

async function goToCheckout(page) {
  await page.goto('/')
  await page.getByLabel(/В корзину/).first().click()
  await page.getByRole('link', { name: /Корзина/ }).click()
  await page.getByLabel('Согласен с условиями').check()
  await page.getByRole('button', { name: 'Оформить заказ' }).click()
  await expect(page).toHaveURL(/#\/checkout/)
}

test('Параметры запроса, подгрузка, ошибка API, пустой поиск из корзины', async ({ page }) => {
  const state = await setup(page)
  state.error = true
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText('Не удалось')
  state.error = false
  await page.getByText('Повторить').click()
  await page.getByText('Показать ещё').click()
  await expect(page.locator('article')).toHaveCount(2)
  await page.reload()
  await expect(page.locator('article')).toHaveCount(2)
  await page.getByLabel('Низкая').check()
  await page.getByLabel('Средняя').check()
  await page.getByLabel('Сортировка').selectOption('price_desc')
  await page.getByText('Популярное', { exact: true }).click()
  await expect(page.locator('article')).toHaveCount(1)
  expect(Object.fromEntries(state.urls.at(-1))).toMatchObject({
    acidity: '1,2',
    tab: 'popular',
    page: '1',
    sort: 'price_desc',
  })
  await page.getByText('Сбросить фильтры').click()
  await expect(page).not.toHaveURL(/acidity/)
  await page.getByRole('link', { name: /Корзина/ }).click()
  await page.getByLabel('Поиск').fill('пусто')
  await expect(page.getByText('Товары не найдены.', { exact: false })).toBeVisible()
  expect(state.issues).toEqual([])
})

test('Восстановление выбора, общий запас, объединение строк и нулевой остаток', async ({ page }) => {
  const state = await setup(page)
  await page.goto('/')
  await page.getByLabel('Избранное').click()
  await page.getByLabel('Сравнение').click()
  await page.getByLabel(/В корзину/).click()
  await page.getByLabel('Увеличить количество').click()
  await page.getByLabel('Помол').selectOption('turka')
  await page.getByLabel(/В корзину/).click()
  await expect(page.getByLabel('Увеличить количество')).toBeDisabled()
  await page.reload()
  await expect(page.getByLabel('Избранное')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByLabel('Сравнение')).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('link', { name: 'Корзина, 3 товара' }).click()
  await page.getByLabel('Помол').nth(1).selectOption('beans')
  await expect(page.getByLabel('Выбрать Кофе 1', { exact: true })).toHaveCount(1)
  state.stock = 1
  await page.reload()
  await expect(page.getByText(/Количество в корзине уменьшено/)).toBeVisible()
  await expect(page.getByRole('link', { name: 'Корзина, 1 товар' })).toBeVisible()
  state.stock = 0
  await page.reload()
  await expect(page.getByText('Нет в наличии')).toBeVisible()
  await expect(page.getByText('Оформить заказ')).toBeDisabled()
  await page.getByLabel('Склад').first().selectOption('sochi')
  await expect(page.getByRole('link', { name: 'Корзина, 1 товар' })).toBeVisible()
  await page.getByText('Очистить корзину').click()
  await page.getByText('Перейти в каталог').click()
  await expect(page.locator('article')).toBeVisible()
  expect(state.issues).toEqual([])
})

test('Заказ на 320 px оставляет невыбранное и отправляется с Idempotency-Key', async ({ page }) => {
  const state = await setup(page)
  await page.setViewportSize({ width: 320, height: 750 })
  await page.goto('/#/checkout')
  await expect(page).toHaveURL(/#\/cart/)
  await page.getByText('Перейти в каталог').click()
  await page.getByText('Показать ещё').click()
  await expect(page.locator('article')).toHaveCount(2)
  await page
    .getByLabel(/В корзину/)
    .first()
    .click()
  await page.getByLabel(/В корзину/).click()
  await page.getByRole('link', { name: /Корзина/ }).click()
  await page.getByText('Заменить').click()
  await expect(page.getByRole('heading', { name: 'Кофе 10', exact: true })).toBeVisible()
  await page.getByLabel('Выбрать все').uncheck()
  await page.getByLabel('Выбрать Кофе 1', { exact: true }).check()
  const submit = page.getByRole('button', { name: 'Оформить заказ' })
  await expect(submit).toBeDisabled()
  await page.getByLabel('Согласен с условиями').check()
  await submit.click()
  await expect(page).toHaveURL(/#\/checkout/)
  const requests = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (
      request.method() === 'GET' &&
      url.origin === 'http://127.0.0.1:5182' &&
      /^\/assets\/bd50c27b96779e66-[\w-]+\.png$/.test(url.pathname) &&
      !url.search
    )
      return
    if (
      request.method() === 'POST' &&
      (url.pathname.endsWith('/orders') || url.href === 'http://localhost:3000/orders')
    )
      return
    requests.push(request.url())
  })
  await page.getByLabel('Согласен с условиями').uncheck()
  await submit.click()
  await expect(page.locator('[aria-invalid=true]')).toHaveCount(7)
  await expect(page.getByText('Подтвердите согласие с условиями')).toBeVisible()
  await fillCheckout(page)
  await page.getByLabel('Согласен с условиями').check()
  await page.getByLabel('Введите промокод').fill('BAD')
  await page.getByText('Применить').click()
  await expect(page.getByText('Промокод не найден')).toBeVisible()
  await page.getByLabel('Введите промокод').fill('TATTE10')
  await page.getByText('Применить').click()
  await expect(page.locator('aside h2')).toContainText('875')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  await submit.click()
  await expect(page.getByText('Спасибо за заказ!')).toBeVisible()
  expect(requests).toEqual([])
  expect(state.orders).toHaveLength(1)
  expect(state.orders[0].key).toMatch(/^[0-9a-f-]{36}$/)
  expect(state.orders[0].body).toMatchObject({
    delivery: 'center',
    payment: 'card',
    promoCode: 'TATTE10',
    consent: true,
    gift: { id: 10, weight: 250, warehouse: 'moscow', quantity: 1 },
  })
  expect(state.orders[0].body.customer).toMatchObject({ phone: '+79991234567', email: 'demo@example.org' })
  expect(state.orders[0].body.items).toMatchObject([
    { id: 1, weight: 250, warehouse: 'moscow', quantity: 1, selected: true },
  ])
  const saved = await page.evaluate(() => localStorage.getItem('tatte:v1'))
  expect(saved).not.toMatch(/Иван|example|7999|Тестовая|price|stock/)
  expect(JSON.parse(saved).cart).toMatchObject([{ id: 2, selected: false }])
  expect(state.issues).toEqual([])
})

test('При сетевой ошибке ключ идемпотентности сохраняется до успеха', async ({ page }) => {
  const state = await setup(page)
  await goToCheckout(page)
  await fillCheckout(page)
  const submitOrder = page.getByRole('button', { name: 'Оформить заказ' })

  state.failOrder = 'network'
  await submitOrder.click()
  await expect(page.getByRole('alert')).toContainText('Не удалось оформить заказ')
  await expect(page).toHaveURL(/#\/checkout/)
  expect(state.orders).toHaveLength(1)
  await submitOrder.click()
  await expect(page.getByText('Спасибо за заказ!')).toBeVisible()
  expect(state.orders).toHaveLength(2)
  expect(state.orders[1].key).toBe(state.orders[0].key)
  expect(state.issues).toEqual([])
})

test('При 409 обновляет остатки, показывает уведомление и возвращает в корзину', async ({ page }) => {
  const state = await setup(page)
  await goToCheckout(page)
  await fillCheckout(page)
  state.stock = 0
  state.failOrder = 409
  await page.getByRole('button', { name: 'Оформить заказ' }).click()
  await expect(page).toHaveURL(/#\/cart/)
  await expect(page.getByText(/Часть товаров уже закончилась/)).toBeVisible()
  await expect(page.getByText('Нет в наличии')).toBeVisible()
  expect(state.orders).toHaveLength(1)
  expect(state.orders[0].key).toMatch(/^[0-9a-f-]{36}$/)
  expect(state.issues).toEqual([])
})

test('Телефон автоматически форматируется, ограничивает длину и допускает правки', async ({ page }) => {
  await setup(page)
  await page.goto('/')
  await page.getByLabel(/В корзину/).click()
  await page.getByRole('link', { name: /Корзина/ }).click()
  await page.getByLabel('Согласен с условиями').check()
  await page.getByText('Оформить заказ').click()
  const phone = page.getByLabel('Телефон')
  await phone.pressSequentially('9')
  await expect(phone).toHaveValue('+7 (9')
  await phone.pressSequentially('99abc1234567890')
  await expect(phone).toHaveValue('+7 (999) 123-45-67')
  await phone.press('Backspace')
  await phone.press('Backspace')
  await expect(phone).toHaveValue('+7 (999) 123-45')
  await phone.pressSequentially('89')
  await expect(phone).toHaveValue('+7 (999) 123-45-89')
  await phone.fill('8 (912) 345-67-89')
  await expect(phone).toHaveValue('+7 (912) 345-67-89')
  await phone.fill('+79123456789')
  await expect(phone).toHaveValue('+7 (912) 345-67-89')
  await phone.press('Home')
  for (let i = 0; i < 9; i++) await phone.press('ArrowRight')
  await phone.press('Backspace')
  await expect(phone).toHaveValue('+7 (913) 456-78-9')
  await phone.press('2')
  await expect(phone).toHaveValue('+7 (912) 345-67-89')
  await phone.press('Control+a')
  await phone.press('Backspace')
  await expect(phone).toHaveValue('')
})
