CREATE TABLE google_identities (
  subject TEXT PRIMARY KEY,
  player_id TEXT NOT NULL UNIQUE REFERENCES players(id) ON DELETE CASCADE
);

CREATE TABLE google_challenges (
  nonce_hash TEXT PRIMARY KEY,
  player_id TEXT REFERENCES players(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE INDEX google_challenges_expiry ON google_challenges(expires_at);

CREATE TABLE google_sessions (
  token_hash TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE INDEX google_sessions_expiry ON google_sessions(expires_at);
CREATE INDEX google_sessions_player ON google_sessions(player_id);
