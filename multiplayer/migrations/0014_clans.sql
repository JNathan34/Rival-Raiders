CREATE TABLE clans (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 3 AND 32),
  description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 160),
  emblem TEXT NOT NULL CHECK (emblem IN ('shield', 'flag', 'wave', 'mountain', 'lighthouse', 'sail', 'fox', 'star')),
  member_limit INTEGER NOT NULL CHECK (member_limit IN (10, 20, 30, 40, 50)),
  created_at INTEGER NOT NULL
);
CREATE INDEX clans_created ON clans (created_at DESC, id);

CREATE TABLE clan_memberships (
  player_id TEXT PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  clan_id TEXT NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('leader', 'member')),
  joined_at INTEGER NOT NULL
);
CREATE INDEX clan_memberships_clan ON clan_memberships (clan_id, joined_at, player_id);
CREATE UNIQUE INDEX clan_one_leader ON clan_memberships (clan_id) WHERE role = 'leader';

CREATE TABLE clan_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  clan_id TEXT NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  request_id TEXT NOT NULL,
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 400),
  created_at INTEGER NOT NULL,
  UNIQUE (clan_id, sender_id, request_id)
);
CREATE INDEX clan_messages_clan ON clan_messages (clan_id, id DESC);
