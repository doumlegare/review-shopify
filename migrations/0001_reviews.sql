CREATE TABLE shops (
  shop TEXT PRIMARY KEY,
  admin_email TEXT NOT NULL
);

CREATE TABLE reviews (
  id TEXT PRIMARY KEY,
  shop TEXT NOT NULL REFERENCES shops(shop) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  author TEXT NOT NULL,
  email TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body TEXT NOT NULL,
  language TEXT NOT NULL CHECK (language IN ('fr','en')),
  ip_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','published','rejected')),
  created_at INTEGER NOT NULL,
  UNIQUE (shop, product_id, email)
);

CREATE INDEX reviews_public ON reviews(shop, product_id, status, created_at DESC);
CREATE INDEX reviews_admin ON reviews(shop, status, created_at DESC);
CREATE INDEX reviews_rate ON reviews(shop, ip_hash, created_at);
CREATE INDEX reviews_email_rate ON reviews(shop, email, created_at);

CREATE TABLE notifications (
  id INTEGER PRIMARY KEY,
  review_id TEXT NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('admin','author')),
  recipient TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  available_at INTEGER NOT NULL DEFAULT 0,
  sent_at INTEGER,
  UNIQUE (review_id, kind)
);

CREATE INDEX notifications_due ON notifications(sent_at, available_at, id);
