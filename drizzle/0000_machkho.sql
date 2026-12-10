CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY CHECK(id=1), version INTEGER NOT NULL DEFAULT 0, title TEXT NOT NULL DEFAULT 'Mạch Kho', seeded INTEGER NOT NULL DEFAULT 0);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS warehouses (id TEXT PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE UNIQUE, address TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS products (id TEXT PRIMARY KEY, sku TEXT NOT NULL COLLATE NOCASE UNIQUE, name TEXT NOT NULL, category TEXT NOT NULL, unit TEXT NOT NULL, cost INTEGER NOT NULL CHECK(cost >= 0), price INTEGER NOT NULL CHECK(price >= 0), minimum INTEGER NOT NULL CHECK(minimum >= 0), active INTEGER NOT NULL, icon TEXT NOT NULL, color TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS partners (id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('customer','supplier')), code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, phone TEXT NOT NULL, email TEXT NOT NULL, address TEXT NOT NULL, active INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS documents (id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, kind TEXT NOT NULL, status TEXT NOT NULL, day TEXT NOT NULL, createdAt TEXT NOT NULL, warehouse TEXT NOT NULL REFERENCES warehouses(id), destination TEXT REFERENCES warehouses(id), partner TEXT REFERENCES partners(id), source TEXT REFERENCES documents(id), partnerName TEXT NOT NULL, subtotal INTEGER NOT NULL, discount INTEGER NOT NULL, total INTEGER NOT NULL, note TEXT NOT NULL, actor TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS lines (id TEXT PRIMARY KEY, document TEXT NOT NULL REFERENCES documents(id), product TEXT NOT NULL REFERENCES products(id), label TEXT NOT NULL, sku TEXT NOT NULL, unit TEXT NOT NULL, qty INTEGER NOT NULL, price INTEGER NOT NULL, costValue INTEGER NOT NULL, expected INTEGER NOT NULL, delta INTEGER NOT NULL, UNIQUE(document,product));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS movements (id TEXT PRIMARY KEY, document TEXT NOT NULL REFERENCES documents(id), product TEXT NOT NULL REFERENCES products(id), warehouse TEXT NOT NULL REFERENCES warehouses(id), day TEXT NOT NULL, qty INTEGER NOT NULL, value INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS payments (id TEXT PRIMARY KEY, document TEXT NOT NULL REFERENCES documents(id), day TEXT NOT NULL, amount INTEGER NOT NULL, method TEXT NOT NULL, actor TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS audit (id TEXT PRIMARY KEY, at TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS operations (id TEXT PRIMARY KEY, actor TEXT NOT NULL, result TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS staff (id TEXT PRIMARY KEY, email TEXT NOT NULL COLLATE NOCASE UNIQUE, name TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('admin','sales','stock')), password TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, staffId TEXT NOT NULL REFERENCES staff(id), expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS stock_lookup ON movements(warehouse, product);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS document_days ON documents(day,kind);

