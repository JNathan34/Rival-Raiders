ALTER TABLE clans ADD COLUMN avatar TEXT
  CHECK (avatar IS NULL OR length(avatar) <= 65536);
ALTER TABLE clans ADD COLUMN avatar_version TEXT
  CHECK ((avatar IS NULL) = (avatar_version IS NULL));
