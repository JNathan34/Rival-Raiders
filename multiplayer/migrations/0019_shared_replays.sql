CREATE TABLE shared_replays (
  token TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  source TEXT NOT NULL,
  recording TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  UNIQUE(owner_id, source)
);
CREATE INDEX shared_replays_expiry ON shared_replays(expires_at);
