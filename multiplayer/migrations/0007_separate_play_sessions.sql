ALTER TABLE google_sessions ADD COLUMN play_session TEXT DEFAULT 'legacy';

CREATE UNIQUE INDEX google_sessions_one_play_session
  ON google_sessions(player_id) WHERE play_session IS NOT NULL;

DROP INDEX google_sessions_active_player;
