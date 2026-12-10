CREATE TABLE IF NOT EXISTS shopOwners (member TEXT PRIMARY KEY REFERENCES members(id), ownerDigest TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS memberLocks (member TEXT PRIMARY KEY REFERENCES members(id), changedAt TEXT NOT NULL, changedBy TEXT NOT NULL);
