CREATE TABLE reward_codes (
  code TEXT PRIMARY KEY,
  rewards TEXT NOT NULL CHECK (json_valid(rewards) AND json_type(rewards) = 'object'),
  expires_at INTEGER
);

CREATE TABLE reward_code_claims (
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  code TEXT NOT NULL REFERENCES reward_codes(code),
  request_id TEXT NOT NULL,
  rewards TEXT NOT NULL,
  PRIMARY KEY (player_id, code)
);

INSERT INTO reward_codes (code, rewards) VALUES
  ('WELCOME', '{"gold":500,"wood":200}'),
  ('RAIDERS', '{"gems":10}');
