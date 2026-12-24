# Как подключить базу заказов Tatte coffee

Это инструкция для следующего этапа. Сейчас магазин работает с [учебным каталогом](https://wl-it.ru/api/), а [submitOrder](../src/api/orders.js) подтверждает покупку в памяти. Код ниже в проекте не выполняется.

Для примера выбраны Node.js, Express и PostgreSQL. Схема работы после подключения будет такой.

1. Браузер загружает каталог и передаёт выбранные позиции вашему API.
2. Ваш API проверяет данные и сам рассчитывает сумму.
3. PostgreSQL хранит остатки, заказы и позиции. Только сервер подключается к PostgreSQL.

Учебный API даёт читать товары, но не позволяет списывать их. Для тренировки можно сначала сохранять заявки со статусом `new`, без обещания наличия. Для полноценной продажи нужно вести собственные остатки. Ниже описан второй вариант.

## 1. Создать локальную базу

Установите [PostgreSQL для Windows](https://www.postgresql.org/download/windows/), сохраните пароль администратора и откройте SQL Shell (psql). Подключитесь к базе `postgres` под пользователем `postgres`. Выполните один раз, по команде за раз.

```sql
CREATE ROLE tatte_owner LOGIN;
\password tatte_owner
CREATE ROLE tatte_api LOGIN;
\password tatte_api
CREATE DATABASE tatte OWNER tatte_owner;
\connect tatte tatte_owner
```

Команды, начинающиеся с обратной косой черты, выполняет psql. Он запросит отдельные пароли для обеих ролей. В pgAdmin можно вместо этого создать роли в Login/Group Roles, создать базу с владельцем `tatte_owner` и открыть её Query Tool от имени владельца. Справка PostgreSQL по [ролям](https://www.postgresql.org/docs/current/sql-createrole.html) и [созданию базы](https://www.postgresql.org/docs/current/sql-createdatabase.html).

## 2. Создать таблицы

Выполните SQL в базе `tatte` от имени `tatte_owner`. Все суммы храним в целых рублях, как в текущем API. Одна строка inventory соответствует товару, весу и складу. Разные помолы расходуют этот общий запас.

```sql
BEGIN;
CREATE SCHEMA shop;

CREATE TABLE shop.inventory (
  product_id integer NOT NULL,
  weight integer NOT NULL CHECK (weight > 0),
  warehouse text NOT NULL,
  stock integer NOT NULL CHECK (stock >= 0),
  PRIMARY KEY (product_id, weight, warehouse)
);

CREATE TABLE shop.orders (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  request_id uuid NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'new',
  customer jsonb NOT NULL,
  address jsonb NOT NULL,
  comment text,
  delivery text NOT NULL,
  split boolean NOT NULL,
  payment text NOT NULL,
  promo_code text,
  goods integer NOT NULL CHECK (goods >= 0),
  discount integer NOT NULL CHECK (discount BETWEEN 0 AND goods),
  shipping integer NOT NULL CHECK (shipping >= 0),
  total integer GENERATED ALWAYS AS (goods - discount + shipping) STORED,
  consent_at timestamptz NOT NULL
);

CREATE TABLE shop.order_items (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id bigint NOT NULL REFERENCES shop.orders(id),
  product_id integer NOT NULL,
  product_name text NOT NULL,
  weight integer NOT NULL CHECK (weight > 0),
  units integer CHECK (units > 0),
  warehouse text NOT NULL,
  grind text,
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price integer NOT NULL CHECK (unit_price >= 0),
  list_price integer NOT NULL CHECK (list_price >= unit_price),
  is_gift boolean NOT NULL DEFAULT false,
  CHECK (NOT is_gift OR (quantity = 1 AND unit_price = 0 AND list_price = 0))
);
CREATE INDEX order_items_order_id ON shop.order_items(order_id);

GRANT USAGE ON SCHEMA shop TO tatte_api;
GRANT SELECT, UPDATE(stock) ON shop.inventory TO tatte_api;
GRANT INSERT ON shop.orders, shop.order_items TO tatte_api;
GRANT SELECT (id, request_id, total) ON shop.orders TO tatte_api;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA shop TO tatte_api;
COMMIT;
```

Для первого теста проверьте, что у [товара 10](https://wl-it.ru/api/products/10) ещё есть упаковка 250 г и склад `moscow`. Добавьте тестовый запас в три упаковки от имени владельца.

```sql
INSERT INTO shop.inventory(product_id, weight, warehouse, stock)
VALUES (10, 250, 'moscow', 3)
ON CONFLICT DO NOTHING;
```

Для полного каталога один раз прочитайте `GET /products?limit=100&page=1`, затем остальные страницы до `meta.pages`. Для каждого товара пройдите по `variants` и для каждой пары из `stock_by_warehouse` создайте строку inventory. Для импорта используйте роль владельца и `ON CONFLICT DO NOTHING`, чтобы повторная загрузка не восстановила уже проданные остатки. Для теста с подарком добавьте и его складскую позицию или уберите подарок в корзине.

## 3. Подготовить отдельное серверное приложение

Создайте папку рядом с папкой фронтенда. В PowerShell из корня этого проекта выполните на следующем этапе следующие команды.

```powershell
Set-Location ..
New-Item -ItemType Directory -Path tatte-api
Set-Location tatte-api
npm init -y
npm pkg set type=module
npm install express pg cors
Set-Content .gitignore -Value ".env","node_modules/"
```

В серверном `.env` задайте параметры подключения. Подставьте пароль роли приложения.

```dotenv
PGHOST=localhost
PGPORT=5432
PGDATABASE=tatte
PGUSER=tatte_api
PGPASSWORD=замените_на_пароль
PORT=3000
CLIENT_ORIGIN=http://localhost:5173
```

Для проверки соединения создайте в этой папке файл `check.js`.

```js
import pg from 'pg'
const pool = new pg.Pool()
try {
  const result = await pool.query('SELECT count(*) FROM shop.inventory')
  console.log(result.rows[0])
} finally {
  await pool.end()
}
```

Запустите `node --env-file=.env check.js`. Если добавили только тестовую строку, ожидается `count` со значением 1. Не добавляйте пароль, строку подключения или серверный .env в репозиторий. Значения [переменных VITE_*](https://vite.dev/guide/env-and-mode.html#env-variables) доступны в браузере.

## 4. Реализовать API заказов

Это **предлагаемый контракт вашего будущего сервера**. На wl-it.ru такого маршрута нет. Создайте `server.js` с Express, JSON-парсером с ограничением размера, пулом pg и CORS только для адреса вашего интерфейса. Запускайте его через `node --env-file=.env server.js`. Для разработки разрешите фактический origin Vite, включая порт. После публикации укажите HTTPS-адрес фронтенда без пути репозитория.

Будущий `POST /orders` получает тот же объект, который уже формируется в [Checkout.jsx](../src/pages/Checkout.jsx). Для проверки используйте вымышленные значения.

```json
{
  "customer": { "firstName": "Иван", "lastName": "Иванов", "phone": "+79990000000", "email": "demo@example.org" },
  "address": { "city": "Алматы", "street": "Тестовая", "house": "1", "flat": "", "intercom": "", "entrance": "", "floor": "", "courier": "" },
  "comment": "",
  "items": [{ "id": 10, "weight": 250, "warehouse": "moscow", "grind": "beans", "quantity": 1, "selected": true }],
  "gift": null,
  "promoCode": "TATTE10",
  "split": false,
  "delivery": "center",
  "payment": "cash",
  "consent": true
}
```

Обработчик должен выполнить следующие действия.

1. Проверьте согласие, обязательные поля, телефон, почту, длины строк и положительные целые количества. Ограничьте число позиций. Проверьте значения доставки и оплаты по [конфигурации](../src/config/shop.js).
2. Получите товары по ID из доверенного каталога. Сверьте склад, вариант, допустимость помола и подарка. У дрипов и капсул значение grind равно null. Названия, цены, число штук и скидки определяет сервер. Пересчитайте итог по [правилам магазина](../src/utils/order.js). Для подарка обе цены равны нулю.
3. Для повторной отправки одной и той же заявки используйте один UUID из заголовка `Idempotency-Key`. Сохраните его как request_id. При новой корзине или изменении заказа создайте новый ключ.
4. Возьмите клиент через `pool.connect()` и откройте транзакцию. Создайте заказ через `INSERT ... ON CONFLICT (request_id) DO NOTHING RETURNING id, total`. При повторном запросе верните ранее полученный ID и сумму, без повторного списания. Для учебного проекта не возвращайте контакты в ответе.
5. Сгруппируйте количества, включая подарок, по товару, весу и складу. Обходите группы в едином порядке по ключу. Для каждой группы выполните запрос ниже с параметрами `[quantity, id, weight, warehouse]`.

```sql
UPDATE shop.inventory
SET stock = stock - $1
WHERE product_id = $2 AND weight = $3 AND warehouse = $4
  AND stock >= $1
RETURNING stock;
```

6. Если обновлено ноль строк, откатите заказ и верните HTTP 409. Иначе сохраните строки order_items с отдельными помолами и ценами на момент заказа. Подтвердите транзакцию и верните HTTP 201 с JSON вида `{"id":"42","total":1338}`. При ошибке выполните ROLLBACK. Освободите клиент в finally. Для всех запросов одной [транзакции](https://node-postgres.com/features/transactions) нужен один клиент. Используйте [параметры SQL](https://node-postgres.com/features/queries), включая поля получателя и адрес.
7. Для показа собственных остатков реализуйте чтение каталога на своём сервере в формате учебного API. В обоих ответах, для списка и для одного товара, заменяйте остатки данными inventory, пересчитывайте stock, warehouses и in_stock. Фильтры по складу и наличию учитывайте до пагинации. Сохраните поддержку /filters и отдавайте доступные ссылки на изображения.

## 5. Подключить фронтенд

Сначала проверьте сервер отдельно с тестовыми данными. Пока готова только запись заказов, оставьте VITE_API_URL без изменений. В корне фронтенда добавьте в `.env.local` строку `VITE_ORDERS_URL=http://localhost:3000/orders`. Перезапустите Vite. В [src/api/orders.js](../src/api/orders.js) замените демо-вызов на запрос только после реализации сервера.

```js
export async function submitOrder(order, requestId) {
  const response = await fetch(import.meta.env.VITE_ORDERS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': requestId },
    body: JSON.stringify(order),
  })
  const result = await response.json()
  if (!response.ok || !result.id) throw new Error('Не удалось создать заказ')
  return result
}
```

Одновременно измените вызов в Checkout.jsx. Передавайте вторым аргументом ключ, созданный через `crypto.randomUUID()` при первой попытке. Держите его в памяти до подтверждения, повторно используйте при сетевой ошибке и сбрасывайте при редактировании данных. Для HTTP 409 обновите остатки и предложите изменить заказ. Очищайте выбранные строки только после успешного ответа. Когда собственный каталог тоже готов, задайте VITE_API_URL адресом его API.

На GitHub Pages публикуется только фронтенд. Разместите сервер с PostgreSQL отдельно, подключите HTTPS и добавьте публичный адрес VITE_ORDERS_URL в переменные репозитория и в env шага сборки [workflow](../.github/workflows/pages.yml). Перед приёмом реальных данных замените демонстрационные условия, ограничьте доступ к заказам, определите сроки хранения и настройте резервное копирование. Не записывайте тела запросов и контакты в журналы.

## 6. Проверить результат

Выполните от имени владельца после первого тестового заказа.

```sql
SELECT id, status, goods, discount, shipping, total FROM shop.orders ORDER BY id DESC LIMIT 5;
SELECT order_id, product_id, weight, warehouse, quantity, unit_price FROM shop.order_items ORDER BY id DESC LIMIT 10;
SELECT stock FROM shop.inventory WHERE product_id = 10 AND weight = 250 AND warehouse = 'moscow';
```

После покупки одной из трёх пачек должно остаться две. Повтор с тем же ключом не меняет остаток. Попытка купить ещё три пачки должна вернуть 409 и не создать заказ. При двух одновременных покупках последней пачки подтвердиться должна только одна.
