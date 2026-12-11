CREATE TABLE player_profiles (
  player_id TEXT PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  username TEXT NOT NULL,
  username_key TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  bio TEXT NOT NULL DEFAULT '',
  avatar TEXT,
  avatar_version TEXT,
  CHECK (username_key = lower(username)),
  CHECK (length(username) BETWEEN 3 AND 20),
  CHECK (length(display_name) BETWEEN 1 AND 24),
  CHECK (length(bio) <= 160),
  CHECK (avatar IS NULL OR length(avatar) <= 65536),
  CHECK ((avatar IS NULL) = (avatar_version IS NULL))
);
