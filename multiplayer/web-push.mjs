import { buildPushPayload } from '@block65/webcrypto-web-push';

const ttl = 30 * 60_000;
const content = {
  1: 'A build or upgrade finished.',
  2: 'Your research finished.',
  4: 'Your base was attacked.',
};
export function normalizeEndpoint(value) {
  if (typeof value !== 'string' || value.length > 2048) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.hostname !== 'fcm.googleapis.com' ||
        url.port || url.username || url.password || url.search || url.hash ||
        !/^\/(?:fcm\/send|wp)\/[A-Za-z0-9:_-]{12,1900}$/.test(url.pathname)) return null;
    return url.href;
  } catch { return null; }
}
export function subscriptionFrom(body) {
  const { subscription: sub, prefs } = body || {};
  const endpoint = normalizeEndpoint(sub?.endpoint);
  if (!endpoint || !Number.isInteger(prefs) || prefs < 1 || prefs > 7 ||
      !/^B[A-Za-z0-9_-]{86}$/.test(sub?.keys?.p256dh ?? '') ||
      !/^[A-Za-z0-9_-]{22}$/.test(sub?.keys?.auth ?? '')) return null;
  return { prefs, subscription: { endpoint, expirationTime: null, keys: {
    p256dh: sub.keys.p256dh, auth: sub.keys.auth,
  } } };
}
export function keysForPush(env) {
  if (!env.PUSH_VAPID_PRIVATE_KEY || !env.PUSH_VAPID_SUBJECT
      || !/^B[A-Za-z0-9_-]{86}$/.test(env.PUSH_VAPID_PUBLIC_KEY ?? '')) return null;
  return { publicKey: env.PUSH_VAPID_PUBLIC_KEY, privateKey: env.PUSH_VAPID_PRIVATE_KEY,
    subject: env.PUSH_VAPID_SUBJECT };
}
export async function processPush(env, now = Date.now(), send = fetch, encode = buildPushPayload) {
  const keys = keysForPush(env);
  if (!keys) return;
  const db = env.DB;
  await db.batch([
    db.prepare('DELETE FROM push_deliveries WHERE event_at < ?').bind(now - ttl),
    db.prepare(`DELETE FROM push_devices WHERE NOT EXISTS (
      SELECT 1 FROM google_sessions s WHERE s.token_hash=push_devices.session_hash AND s.expires_at > ?)`).bind(now),
    db.prepare(`INSERT OR IGNORE INTO push_deliveries(endpoint,event_id,category,event_at,next_at)
      SELECT d.endpoint,j.job || ':' || j.due,j.category,j.due,j.due
      FROM push_devices d JOIN push_timer_jobs j ON j.player_id=d.player_id
      WHERE typeof(j.due)='integer' AND j.due >= d.enabled_at AND (d.prefs & j.category)>0
        AND j.due BETWEEN ? AND ?`).bind(now - ttl, now),
  ]);
  const { results } = await db.prepare(`SELECT w.endpoint,w.event_id,w.category,w.attempts
    FROM push_deliveries w JOIN push_devices d ON d.endpoint=w.endpoint
    WHERE w.delivered=0 AND w.attempts<5 AND w.next_at<=? AND (d.prefs & w.category)>0
      AND w.event_at>=d.enabled_at ORDER BY w.next_at LIMIT 20`).bind(now).all();
  for (const row of results) {
    const { endpoint, event_id: id, category, attempts } = row;
    const claim = await db.prepare(`UPDATE push_deliveries SET attempts=attempts+1,next_at=?
      WHERE endpoint=? AND event_id=? AND delivered=0 AND attempts=? AND next_at<=?
      RETURNING endpoint`).bind(now + (2 ** (attempts + 1)) * 60_000, endpoint, id, attempts, now).first();
    if (!claim) continue;
    const saved = await db.prepare(`SELECT d.subscription FROM push_devices d JOIN google_sessions s
      ON s.token_hash=d.session_hash AND s.player_id=d.player_id WHERE d.endpoint=? AND s.expires_at>?
      AND (d.prefs & ?)>0`).bind(endpoint, Date.now(), category).first();
    if (!saved || !normalizeEndpoint(endpoint)) continue;
    try {
      const request = await encode({ data: { body: content[category], tag: id }, options: { ttl: 300 } },
        JSON.parse(saved.subscription), keys);
      const response = await send(endpoint, { ...request, redirect: 'error', signal: AbortSignal.timeout(3000) });
      if (response.status === 404 || response.status === 410) {
        await db.prepare('DELETE FROM push_devices WHERE endpoint=? AND subscription=?').bind(endpoint,saved.subscription).run();
      } else if (response.ok || (response.status >=400 && response.status <500 && response.status !== 429)) {
        await db.prepare('UPDATE push_deliveries SET delivered=1 WHERE endpoint=? AND event_id=?').bind(endpoint,id).run();
      }
    } catch {
      // Do not log a device endpoint, encryption parameters or an account identifier.
    }
  }
}
