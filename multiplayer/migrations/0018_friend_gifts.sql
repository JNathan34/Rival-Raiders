CREATE TABLE friend_gifts (
  id TEXT PRIMARY KEY,
  sender_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  recipient_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  gift_day INTEGER NOT NULL,
  sent_at INTEGER NOT NULL,
  opened_at INTEGER,
  request_id TEXT,
  rewards TEXT,
  CHECK (sender_id <> recipient_id),
  UNIQUE (sender_id, recipient_id, gift_day)
);

CREATE INDEX friend_gifts_inbox ON friend_gifts (recipient_id, opened_at, sent_at, id);
