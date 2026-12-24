# Tatte API — SQL Server в Docker

Сервер заказов и собственного каталога по инструкции [docs/BACKEND.md](../docs/BACKEND.md), но вместо PostgreSQL используется **Microsoft SQL Server в Docker**. База просматривается и редактируется через расширение **SQL Server (mssql)** в VS Code.

## Что понадобится

- Node.js 24;
- Docker Desktop (движок Linux-контейнеров);
- VS Code и расширение `ms-mssql.mssql` (уже установлено в этом проекте).

## 1. Запустить SQL Server в Docker

Файл `backend/.env` с локальными паролями уже создан и не попадает в git. Для нового клона скопируйте пример и задайте свои пароли:

```powershell
Set-Location C:\Users\COFFEE-ONLINE-STORE\backend
Copy-Item .env.example .env
notepad .env
```

В `.env` важны:

- `MSSQL_SA_PASSWORD` — пароль администратора контейнера. SQL Server требует минимум 8 символов: заглавные, строчные буквы, цифры или спецсимволы;
- `MSSQL_PASSWORD` — пароль будущего пользователя API `tatte_api`;
- `TATTE_OWNER_PASSWORD` — пароль владельца базы `tatte_owner`.

Пароль SA применяется только при первом создании тома. Если поменяли его позже, пересоздайте том: `docker compose down -v`, затем снова `docker compose up -d --wait`.

Запуск базы (из папки `backend`):

```powershell
docker compose up -d --wait
docker compose ps
```

Контейнер `tatte-sql` слушает `localhost:1433`, данные хранятся в томе `tatte-sql-data`.

## 2. Создать базу, входы, таблицы и права

Установите зависимости и выполните скрипт. Он подключается как `sa`, создаёт базу `tatte`, входы `tatte_owner` и `tatte_api`, схему `shop`, таблицы `inventory`, `orders`, `order_items`, права для API и тестовый остаток товара 10 (250 г, склад `moscow`, 3 шт.):

```powershell
npm install
npm run db:setup
```

Проверка подключения от имени `tatte_api`:

```powershell
npm run check
```

Ожидается `{ count: 1 }`, пока добавлена только тестовая строка. Полный каталог загружается отдельно (повторный запуск не восстанавливает уже проданные остатки):

```powershell
npm run db:import
```

После импорта `SELECT COUNT(*) FROM shop.inventory` вернёт все складские позиции каталога.

## 3. Подключиться в VS Code через расширение MSSQL

1. Нажмите значок **SQL Server** на панели слева (или команду `MS SQL: Connect`).
2. **Add Connection**:
   - Server name: `localhost,1433`
   - Database: `tatte` (для первого подключения можно `master`)
   - Authentication type: `SQL Login`
   - User name: `tatte_owner` (полные права на базу) или `tatte_api` (только права API)
   - Password: значение `TATTE_OWNER_PASSWORD` или `MSSQL_PASSWORD` из `backend/.env`
   - Save password: по желанию
   - Encrypt: `False` / Trust server certificate: `Yes`
3. Подключитесь и откройте нужные таблицы в Object Explorer: `Databases → tatte → Tables → shop.*`.

Проверка после тестового заказа (выполнить от `tatte_owner`):

```sql
SELECT id, status, goods, discount, shipping, total
FROM shop.orders ORDER BY id DESC;

SELECT order_id, product_id, weight, warehouse, quantity, unit_price
FROM shop.order_items ORDER BY id DESC;

SELECT stock FROM shop.inventory
WHERE product_id = 10 AND weight = 250 AND warehouse = 'moscow';
```

## 4. Запустить API и фронтенд

В первом терминале (папка `backend`):

```powershell
npm start
```

Сервер поднимется на `http://localhost:3000`, CORS разрешён для `http://localhost:5173` и `http://127.0.0.1:5173` из `.env`.

Во втором терминале (корень проекта):

```powershell
Set-Location C:\Users\COFFEE-ONLINE-STORE
npm run dev
```

В корневом `.env.local` уже указаны:

```dotenv
VITE_API_URL=http://localhost:3000/api
VITE_ORDERS_URL=http://localhost:3000/orders
```

Если меняли `.env.local`, перезапустите Vite. Каталог и фото теперь отдаёт ваш API (`/api/products`, `/api/filters`, `/api/img/*`), а остатки берутся из `shop.inventory`. Заказы уходят на `POST http://localhost:3000/orders` с заголовком `Idempotency-Key`.

## Маршруты API

| Метод | Адрес | Назначение |
| --- | --- | --- |
| `GET` | `/health` | Проверка, что сервер жив |
| `GET` | `/api/filters` | Справочники фильтров в формате учебного API |
| `GET` | `/api/products` | Каталог; фильтры `category`, `country`, `roast`, `processing`, `feature`, `flavor`, `flavor_group`, `grind`, `brew_method`, `acidity`, `body`, `weight`, `tab`, `q`, `warehouse`, `in_stock`, `sort`, `limit`, `page` |
| `GET` | `/api/products/:id` | Товар с вашими остатками |
| `GET` | `/api/img/:name` | Фото товара (проксируется с `CATALOG_URL`) |
| `POST` | `/orders` | Создать заказ; нужен `Content-Type: application/json` и `Idempotency-Key: <UUID>` |

Ответы `POST /orders`:

- `201` — новый заказ: `{"id":"1","total":1338}`;
- `200` — повтор с тем же `Idempotency-Key`: прежние `id` и `total`, остатки не меняются;
- `400` — ошибка проверки данных или заголовка;
- `409` — не хватает остатка на складе, заказ и списания откачены;
- `503` — недоступен источник каталога.

Правила цен, доставки, подарков и промокодов продублированы в `backend/src/shop.js` и `src/config/shop.js` — при изменении условий магазина обновите оба файла.

## Ручная проверка заказа

```powershell
$key = [guid]::NewGuid().ToString()
$body = @'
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
'@
Invoke-RestMethod -Method Post -Uri http://localhost:3000/orders -ContentType 'application/json' -Headers @{ 'Idempotency-Key' = $key } -Body $body
```

Повторите запрос с тем же `$key` — вернутся тот же `id` и `total`, а остаток не изменится. Запрос на 3 пачки при остатке 2 вернёт `409`.

## Тесты backend

```powershell
npm test
```

Юнит-тесты проверяют расчёт итогов, валидацию заказа, фильтры и сортировки каталога, подмену остатков и HTTP-маршруты без подключения к SQL Server.

## Если что-то не запускается

- `docker compose ps` должен показывать `healthy`; логи: `docker compose logs sql`.
- Порт 1433 занят — остановите другую SQL Server или поменяйте `MSSQL_PORT` в `.env` и `MSSQL_PORT` подключения API.
- Ошибка входа SA после смены пароля — пересоздайте том `docker compose down -v`.
- Фронтенд не видит API — проверьте, что сервер запущен на 3000, а origin Vite есть в `CLIENT_ORIGIN`.
- Для публикации на GitHub Pages добавьте `VITE_API_URL` и `VITE_ORDERS_URL` в переменные репозитория; workflow уже передаёт их в сборку. Сервер размещается отдельно с HTTPS, секреты и `backend/.env` в репозиторий не добавляются.
