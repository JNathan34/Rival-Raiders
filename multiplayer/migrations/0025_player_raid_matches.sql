-- One chart rival and at most one incoming map raid per player per round.
-- Friend practice is local and never writes either table.
CREATE TABLE player_raid_matches (
  round INTEGER NOT NULL,
  attacker_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  defender_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  PRIMARY KEY (round, attacker_id),
  UNIQUE (round, defender_id),
  CHECK (attacker_id <> defender_id)
);
CREATE INDEX raids_attacker_time ON raids(attacker_id, created_at DESC);
CREATE INDEX players_raid_pool ON players(active_island, hq);
CREATE INDEX sessions_raid_presence ON google_sessions(player_id, play_seen_at DESC);
ALTER TABLE players ADD COLUMN last_defense_id INTEGER;
