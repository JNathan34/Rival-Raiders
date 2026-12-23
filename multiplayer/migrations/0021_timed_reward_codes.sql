INSERT INTO reward_codes (code, rewards) VALUES
  ('DOUBLE-RESOURCES', '{"boost":"resources"}'),
  ('DOUBLE-DAMAGE', '{"boost":"troopDamage"}'),
  ('DOUBLE-HEALTH', '{"boost":"troopHealth"}')
ON CONFLICT(code) DO NOTHING;
