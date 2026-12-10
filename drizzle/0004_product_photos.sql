CREATE TABLE IF NOT EXISTS productPhotos (
  product TEXT PRIMARY KEY REFERENCES products(id),
  revision TEXT NOT NULL,
  jpeg TEXT NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS product_photo_revision ON productPhotos(revision);
