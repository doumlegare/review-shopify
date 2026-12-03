CREATE TABLE review_photos (
  id TEXT PRIMARY KEY,
  review_id TEXT NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position BETWEEN 0 AND 2),
  image BLOB NOT NULL CHECK (length(image) BETWEEN 1 AND 184320),
  UNIQUE (review_id, position)
);
