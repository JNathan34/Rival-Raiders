ALTER TABLE google_sessions ADD COLUMN play_seen_at INTEGER NOT NULL DEFAULT 0;
-- Give sessions already in use one lease window to send their next heartbeat.
UPDATE google_sessions SET play_seen_at = CAST(strftime('%s','now') AS INTEGER) * 1000
WHERE play_session IS NOT NULL;
