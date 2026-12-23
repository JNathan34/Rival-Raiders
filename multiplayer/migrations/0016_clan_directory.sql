ALTER TABLE clans ADD COLUMN visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'private'));
ALTER TABLE clans ADD COLUMN join_code TEXT;
ALTER TABLE clans ADD COLUMN raid_wins INTEGER NOT NULL DEFAULT 0 CHECK (raid_wins >= 0);
CREATE UNIQUE INDEX clans_join_code ON clans(join_code) WHERE join_code IS NOT NULL;
