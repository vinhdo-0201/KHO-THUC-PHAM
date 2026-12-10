CREATE TABLE IF NOT EXISTS webOrders (id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, createdAt TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('pending','confirmed','completed','cancelled')), name TEXT NOT NULL, phone TEXT NOT NULL, address TEXT NOT NULL, note TEXT NOT NULL, total INTEGER NOT NULL CHECK(total>=0), warehouse TEXT NOT NULL REFERENCES warehouses(id), document TEXT REFERENCES documents(id));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS webItems (id TEXT PRIMARY KEY, webOrder TEXT NOT NULL REFERENCES webOrders(id), product TEXT NOT NULL REFERENCES products(id), label TEXT NOT NULL, unit TEXT NOT NULL, qty INTEGER NOT NULL CHECK(qty>0), price INTEGER NOT NULL CHECK(price>=0), UNIQUE(webOrder,product));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS shop_status ON webOrders(warehouse,status);

