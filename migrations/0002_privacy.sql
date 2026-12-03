ALTER TABLE shops ADD COLUMN active INTEGER NOT NULL DEFAULT 1;
CREATE TABLE privacy_requests (
  shop TEXT NOT NULL REFERENCES shops(shop) ON DELETE CASCADE,
  request_id TEXT NOT NULL,
  email TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (shop, request_id)
);
CREATE INDEX privacy_requests_email ON privacy_requests(shop, email);
