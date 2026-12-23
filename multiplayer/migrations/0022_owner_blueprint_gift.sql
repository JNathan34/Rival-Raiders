CREATE TABLE owner_blueprint_gift (
  player_id TEXT PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  request_id TEXT
);
INSERT INTO owner_blueprint_gift (player_id) SELECT id FROM players;
