ALTER TABLE players ADD COLUMN active_island TEXT NOT NULL DEFAULT 'survival'
  CHECK (active_island IN ('survival', 'creative'));

CREATE TABLE creative_islands (
  player_id TEXT PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  village TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1
);
