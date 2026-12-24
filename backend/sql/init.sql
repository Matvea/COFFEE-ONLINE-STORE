-- Выполняется под администратором (sa) через scripts/setup-db.mjs.
-- Пароли подставляются из backend/.env вместо __OWNER_PASSWORD__ и __API_PASSWORD__.

IF DB_ID(N'tatte') IS NULL
BEGIN
  CREATE DATABASE tatte;
END
GO

IF SUSER_ID(N'tatte_owner') IS NULL
BEGIN
  CREATE LOGIN tatte_owner WITH PASSWORD = N'__OWNER_PASSWORD__', CHECK_POLICY = OFF, CHECK_EXPIRATION = OFF;
END
ELSE
BEGIN
  ALTER LOGIN tatte_owner WITH PASSWORD = N'__OWNER_PASSWORD__', CHECK_POLICY = OFF, CHECK_EXPIRATION = OFF;
END
GO

IF SUSER_ID(N'tatte_api') IS NULL
BEGIN
  CREATE LOGIN tatte_api WITH PASSWORD = N'__API_PASSWORD__', CHECK_POLICY = OFF, CHECK_EXPIRATION = OFF;
END
ELSE
BEGIN
  ALTER LOGIN tatte_api WITH PASSWORD = N'__API_PASSWORD__', CHECK_POLICY = OFF, CHECK_EXPIRATION = OFF;
END
GO

USE tatte;
GO

IF NOT EXISTS (SELECT 1 FROM sys.database_principals WHERE name = N'tatte_owner')
  CREATE USER tatte_owner FOR LOGIN tatte_owner;
IF NOT EXISTS (SELECT 1 FROM sys.database_principals WHERE name = N'tatte_api')
  CREATE USER tatte_api FOR LOGIN tatte_api;
GO

IF NOT EXISTS (
  SELECT 1
  FROM sys.database_role_members rm
  JOIN sys.database_principals r ON r.principal_id = rm.role_principal_id
  JOIN sys.database_principals m ON m.principal_id = rm.member_principal_id
  WHERE r.name = N'db_owner' AND m.name = N'tatte_owner'
)
  ALTER ROLE db_owner ADD MEMBER tatte_owner;
GO

IF NOT EXISTS (SELECT 1 FROM sys.schemas WHERE name = N'shop')
  EXEC(N'CREATE SCHEMA shop AUTHORIZATION tatte_owner');
GO

IF OBJECT_ID(N'shop.inventory', N'U') IS NULL
BEGIN
  CREATE TABLE shop.inventory (
    product_id int NOT NULL,
    weight int NOT NULL CHECK (weight > 0),
    warehouse nvarchar(50) NOT NULL,
    stock int NOT NULL CHECK (stock >= 0),
    CONSTRAINT PK_shop_inventory PRIMARY KEY (product_id, weight, warehouse)
  );
END
GO

IF OBJECT_ID(N'shop.orders', N'U') IS NULL
BEGIN
  CREATE TABLE shop.orders (
    id bigint IDENTITY(1,1) NOT NULL,
    request_id uniqueidentifier NOT NULL,
    created_at datetimeoffset NOT NULL CONSTRAINT DF_shop_orders_created_at DEFAULT SYSDATETIMEOFFSET(),
    status nvarchar(20) NOT NULL CONSTRAINT DF_shop_orders_status DEFAULT N'new',
    customer nvarchar(max) NOT NULL CHECK (ISJSON(customer) = 1),
    address nvarchar(max) NOT NULL CHECK (ISJSON(address) = 1),
    comment nvarchar(max) NULL,
    delivery nvarchar(50) NOT NULL,
    split bit NOT NULL,
    payment nvarchar(50) NOT NULL,
    promo_code nvarchar(50) NULL,
    goods int NOT NULL CHECK (goods >= 0),
    discount int NOT NULL,
    shipping int NOT NULL CHECK (shipping >= 0),
    total AS (goods - discount + shipping) PERSISTED,
    consent_at datetimeoffset NOT NULL,
    CONSTRAINT PK_shop_orders PRIMARY KEY (id),
    CONSTRAINT UQ_shop_orders_request_id UNIQUE (request_id),
    CONSTRAINT CK_shop_orders_discount CHECK (discount >= 0 AND discount <= goods)
  );
END
GO

IF OBJECT_ID(N'shop.order_items', N'U') IS NULL
BEGIN
  CREATE TABLE shop.order_items (
    id bigint IDENTITY(1,1) NOT NULL,
    order_id bigint NOT NULL,
    product_id int NOT NULL,
    product_name nvarchar(300) NOT NULL,
    weight int NOT NULL CHECK (weight > 0),
    units int NULL CHECK (units > 0),
    warehouse nvarchar(50) NOT NULL,
    grind nvarchar(50) NULL,
    quantity int NOT NULL CHECK (quantity > 0),
    unit_price int NOT NULL CHECK (unit_price >= 0),
    list_price int NOT NULL,
    is_gift bit NOT NULL CONSTRAINT DF_shop_order_items_is_gift DEFAULT 0,
    CONSTRAINT PK_shop_order_items PRIMARY KEY (id),
    CONSTRAINT FK_shop_order_items_orders FOREIGN KEY (order_id) REFERENCES shop.orders(id),
    CONSTRAINT CK_shop_order_items_prices CHECK (list_price >= unit_price),
    CONSTRAINT CK_shop_order_items_gift CHECK (
      is_gift = 0 OR (quantity = 1 AND unit_price = 0 AND list_price = 0)
    )
  );
END
GO

IF NOT EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE name = N'order_items_order_id' AND object_id = OBJECT_ID(N'shop.order_items')
)
  CREATE INDEX order_items_order_id ON shop.order_items(order_id);
GO

GRANT SELECT ON OBJECT::shop.inventory TO tatte_api;
GRANT UPDATE (stock) ON OBJECT::shop.inventory TO tatte_api;
GRANT INSERT ON OBJECT::shop.orders TO tatte_api;
GRANT SELECT (id, request_id, total) ON OBJECT::shop.orders TO tatte_api;
GRANT INSERT ON OBJECT::shop.order_items TO tatte_api;
GO

-- Тестовый запас: 3 упаковки товара 10 (250 г) на складе moscow.
IF NOT EXISTS (
  SELECT 1 FROM shop.inventory
  WHERE product_id = 10 AND weight = 250 AND warehouse = N'moscow'
)
  INSERT INTO shop.inventory (product_id, weight, warehouse, stock)
  VALUES (10, 250, N'moscow', 3);
GO
