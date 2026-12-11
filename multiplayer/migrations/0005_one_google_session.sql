DELETE FROM google_sessions WHERE rowid IN (
  SELECT rowid FROM (
    SELECT rowid, ROW_NUMBER() OVER (PARTITION BY player_id ORDER BY expires_at DESC, rowid DESC) AS position
    FROM google_sessions
  ) WHERE position > 1
);

CREATE UNIQUE INDEX google_sessions_active_player ON google_sessions(player_id);
