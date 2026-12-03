ALTER TABLE reviews ADD COLUMN read_at INTEGER;
ALTER TABLE reviews ADD COLUMN flagged_at INTEGER;
ALTER TABLE reviews ADD COLUMN reply TEXT CHECK (reply IS NULL OR length(reply) BETWEEN 1 AND 1500);
ALTER TABLE reviews ADD COLUMN replied_at INTEGER;

CREATE INDEX reviews_shop_created ON reviews(shop, created_at DESC, id DESC);
CREATE INDEX reviews_unread ON reviews(shop, created_at DESC) WHERE read_at IS NULL;
CREATE INDEX reviews_flagged ON reviews(shop, created_at DESC) WHERE flagged_at IS NOT NULL;
CREATE INDEX reviews_awaiting_reply ON reviews(shop, created_at DESC)
  WHERE status = 'published' AND reply IS NULL AND author != '';
