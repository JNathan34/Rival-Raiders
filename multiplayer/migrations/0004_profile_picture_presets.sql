ALTER TABLE player_profiles ADD COLUMN avatar_preset TEXT
  CHECK (avatar_preset IN ('raider', 'wave', 'fox', 'lighthouse', 'sun', 'star'));
