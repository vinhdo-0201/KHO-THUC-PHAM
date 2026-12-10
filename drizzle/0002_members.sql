CREATE TABLE IF NOT EXISTS members (id TEXT PRIMARY KEY, username TEXT NOT NULL COLLATE NOCASE UNIQUE, name TEXT NOT NULL, password TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS memberSessions (id TEXT PRIMARY KEY, member TEXT NOT NULL REFERENCES members(id), expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS loginAttempts (username TEXT PRIMARY KEY, attempts INTEGER NOT NULL, untilTime INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS topups (id TEXT PRIMARY KEY, member TEXT NOT NULL REFERENCES members(id), code TEXT NOT NULL UNIQUE, bank TEXT NOT NULL, account TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount BETWEEN 10000 AND 5000000), status TEXT NOT NULL CHECK(status IN ('pending','approved','rejected')), createdAt TEXT NOT NULL, reviewedBy TEXT, reviewedAt TEXT);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS walletEntries (reference TEXT PRIMARY KEY, member TEXT NOT NULL REFERENCES members(id), amount INTEGER NOT NULL, label TEXT NOT NULL, createdAt TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS wallet_member ON walletEntries(member,createdAt);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS memberOrders (orderId TEXT PRIMARY KEY REFERENCES webOrders(id), member TEXT NOT NULL REFERENCES members(id), method TEXT NOT NULL CHECK(method IN ('cod','wallet')));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS shopPrivateSettings (id INTEGER PRIMARY KEY CHECK(id=1), adminConfig TEXT NOT NULL, bankConfig TEXT);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS bankReceipts (transactionId TEXT PRIMARY KEY, topup TEXT UNIQUE NOT NULL REFERENCES topups(id));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS walletChecks (member TEXT PRIMARY KEY REFERENCES members(id), nextCheck INTEGER NOT NULL);
