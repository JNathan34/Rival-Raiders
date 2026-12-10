CREATE TABLE players (
  id TEXT PRIMARY KEY,
  key_hash TEXT NOT NULL UNIQUE,
  friend_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  hq INTEGER NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  village TEXT NOT NULL
);

CREATE TABLE friendships (
  first_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  second_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  requested_by TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  accepted INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (first_id, second_id),
  CHECK (first_id < second_id),
  CHECK (requested_by IN (first_id, second_id)),
  CHECK (accepted IN (0, 1))
);
CREATE INDEX friendships_recipient ON friendships(second_id);

CREATE TABLE raids (
  attacker_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  defender_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  request_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  result TEXT NOT NULL,
  PRIMARY KEY (attacker_id, request_id)
);
CREATE INDEX raids_cooldown ON raids(attacker_id, defender_id, created_at DESC);
CREATE INDEX raids_defender_history ON raids(defender_id, created_at DESC);
