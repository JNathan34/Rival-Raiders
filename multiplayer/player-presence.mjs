// SQL fragment for raid admission. ownerExpression is a fixed SQL column from the caller.
export const playLeaseIdleMs = 120_000;
export const presenceBindings = now => [now, now - playLeaseIdleMs];
export const activePlayerPresence = ownerExpression =>
  `EXISTS (SELECT 1 FROM google_sessions WHERE player_id = ${ownerExpression}
    AND play_session IS NOT NULL AND expires_at > ? AND play_seen_at > ?)`;
