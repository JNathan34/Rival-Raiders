import { battle, cooldownMs, raidCost, scout, shortName, validVillage } from './game-rules.mjs';
import { googleClientId, googleKeys, sessionCookie, sessionSeconds, sessionToken, verifyGoogleIdentity } from './google-identity.mjs';

const maximumRequestBytes = 384 * 1024;
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const secretFormat = /^[a-f0-9]{64}$/i;
const encoder = new TextEncoder();
const friendAlphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const challengeLifetime = 10 * 60 * 1000;

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
function json(body, status = 200, headers = {}) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers } });
}
function reject(status, message) {
  throw new ApiError(status, message);
}
async function readJson(request) {
  if (request.headers.get('Content-Type')?.split(';')[0].trim() !== 'application/json') {
    reject(415, 'Send a JSON request.');
  }
  if (Number(request.headers.get('Content-Length')) > maximumRequestBytes) reject(413, 'This village save is too large.');
  const reader = request.body?.getReader();
  if (!reader) reject(400, 'A request body is required.');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0, body = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.length;
      if (bytes > maximumRequestBytes) {
        await reader.cancel();
        reject(413, 'This village save is too large.');
      }
      body += decoder.decode(value, { stream: true });
    }
    const parsed = JSON.parse(body + decoder.decode());
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) reject(400, 'Invalid request.');
    return parsed;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    reject(400, 'Invalid JSON request.');
  } finally {
    reader.releaseLock();
  }
}
function hex(bytes) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}
const randomToken = () => hex(crypto.getRandomValues(new Uint8Array(32)));
async function digest(value) {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value))));
}
function metadata(player) {
  return { id: player.id, friendCode: player.friend_code, revision: player.revision };
}
function session(player) {
  return { player: metadata(player), village: JSON.parse(player.village) };
}
const sortedPair = (first, second) => [first, second].sort();
const stale = () => reject(409, 'A newer village save is online. Load it before continuing.');

async function authenticate(db, request) {
  const authorization = request.headers.get('Authorization');
  if (authorization) {
    const key = authorization.match(/^Bearer ([a-f0-9]{64})$/i)?.[1];
    const player = key && await db.prepare('SELECT id, friend_code, revision FROM players WHERE key_hash = ?')
      .bind(await digest(key.toLowerCase())).first();
    if (player) return player;
    reject(401, 'This private sign-in key was not recognized.');
  }
  const token = sessionToken(request);
  if (token) {
    if (request.method !== 'GET') requireSameOrigin(request);
    const player = await db.prepare(`SELECT p.id, p.friend_code, p.revision FROM google_sessions s
      JOIN players p ON p.id = s.player_id WHERE s.token_hash = ? AND s.expires_at > ?`)
      .bind(await digest(token), Date.now()).first();
    if (player) return player;
  }
  reject(401, 'Sign in to your Rival Raiders account.');
}
async function readPlayer(db, id) {
  return db.prepare('SELECT id, name, friend_code, revision, village FROM players WHERE id = ?').bind(id).first();
}
async function limit(binding, key) {
  if (binding && !(await binding.limit({ key })).success) reject(429, 'Too many attempts. Try again in a minute.');
}

async function createAccount(db, request, env) {
  await limit(env.SIGNUPS, request.headers.get('CF-Connecting-IP') || 'local');
  const { village } = await readJson(request);
  const account = await insertPlayer(db, village);
  return json(account, 201);
}

async function insertPlayer(db, village, googleSubject = null) {
  if (!validVillage(village)) reject(400, 'This village save is invalid.');
  const id = crypto.randomUUID(), key = randomToken(), keyHash = await digest(key);
  for (let attempt = 0; attempt < 3; attempt++) {
    const code = Array.from(crypto.getRandomValues(new Uint8Array(8)), byte => friendAlphabet[byte % friendAlphabet.length]).join('');
    const insert = db.prepare(`INSERT INTO players(id, key_hash, friend_code, name, hq, village)
      SELECT ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM google_identities WHERE subject = ?)
      ON CONFLICT(friend_code) DO NOTHING`)
      .bind(id, keyHash, code, shortName(village), village.level, JSON.stringify(village), googleSubject);
    if (!googleSubject) {
      if ((await insert.run()).meta.changes) return { player: { id, friendCode: code, revision: 1 }, key };
      continue;
    }
    await db.batch([
      insert,
      db.prepare('INSERT INTO google_identities(subject, player_id) SELECT ?, id FROM players WHERE id = ?')
        .bind(googleSubject, id),
    ]);
    const playerId = await googlePlayer(db, googleSubject);
    if (playerId) return playerId;
  }
  reject(503, 'Could not generate a friend code. Try again.');
}

function requireSameOrigin(request) {
  if (request.headers.get('Origin') !== new URL(request.url).origin) reject(403, 'This sign-in request must come from Rival Raiders.');
}
function googlePlayer(db, subject) {
  return db.prepare('SELECT player_id FROM google_identities WHERE subject = ?').bind(subject).first('player_id');
}
async function googleChallenge(request, env) {
  const { DB } = env, clientId = googleClientId(env);
  if (!clientId) reject(503, 'Google sign-in is unavailable.');
  requireSameOrigin(request);
  await limit(env.GOOGLE_AUTH, request.headers.get('CF-Connecting-IP') || 'local');
  const { link } = await readJson(request);
  const player = link === true ? await authenticate(DB, request) : null;
  const nonce = randomToken(), now = Date.now();
  await DB.batch([
    DB.prepare('DELETE FROM google_challenges WHERE expires_at <= ?').bind(now),
    DB.prepare('INSERT INTO google_challenges(nonce_hash, player_id, expires_at) VALUES (?, ?, ?)')
      .bind(await digest(nonce), player?.id ?? null, now + challengeLifetime),
  ]);
  return json({ clientId, nonce });
}
async function finishGoogleSignIn(request, env, keys) {
  const { DB } = env, clientId = googleClientId(env);
  if (!clientId) reject(503, 'Google sign-in is unavailable.');
  requireSameOrigin(request);
  await limit(env.GOOGLE_AUTH, request.headers.get('CF-Connecting-IP') || 'local');
  const { nonce, credential, link, village } = await readJson(request);
  if (typeof nonce !== 'string' || !secretFormat.test(nonce) || typeof credential !== 'string' || credential.length > 8192) {
    reject(400, 'Start Google sign-in again.');
  }
  const player = link === true ? await authenticate(DB, request) : null;
  const hash = await digest(nonce), owner = player?.id ?? null;
  const pending = await DB.prepare('SELECT nonce_hash FROM google_challenges WHERE nonce_hash = ? AND player_id IS ? AND expires_at > ?')
    .bind(hash, owner, Date.now()).first();
  if (!pending) reject(409, 'This Google sign-in attempt expired. Start again.');
  let subject;
  try {
    subject = await verifyGoogleIdentity(credential, clientId, nonce, keys);
  } catch {
    reject(401, 'We could not verify this Google sign-in. Try again.');
  }
  const used = await DB.prepare('DELETE FROM google_challenges WHERE nonce_hash = ? AND player_id IS ? AND expires_at > ? RETURNING nonce_hash')
    .bind(hash, owner, Date.now()).first();
  if (!used) reject(409, 'This Google sign-in attempt expired. Start again.');

  if (player) {
    await DB.prepare('INSERT INTO google_identities(subject, player_id) VALUES (?, ?) ON CONFLICT DO NOTHING')
      .bind(subject, player.id).run();
    if (await googlePlayer(DB, subject) !== player.id) reject(409, 'This Google account or this village is already linked.');
    return json({ googleLinked: true });
  }

  const id = await googlePlayer(DB, subject) ?? await insertPlayer(DB, village, subject);
  const token = randomToken(), now = Date.now();
  await DB.batch([
    DB.prepare('DELETE FROM google_sessions WHERE expires_at <= ?').bind(now),
    DB.prepare('INSERT INTO google_sessions(token_hash, player_id, expires_at) VALUES (?, ?, ?)')
      .bind(await digest(token), id, now + sessionSeconds * 1000),
  ]);
  return json(session(await readPlayer(DB, id)), 200, { 'Set-Cookie': sessionCookie(token) });
}
async function signOutGoogle(db, request) {
  requireSameOrigin(request);
  const token = sessionToken(request);
  if (token) await db.prepare('DELETE FROM google_sessions WHERE token_hash = ?').bind(await digest(token)).run();
  return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie('', 0) });
}

async function saveVillage(db, player, request) {
  const { revision, village } = await readJson(request);
  if (revision !== player.revision) stale();
  if (!validVillage(village)) reject(400, 'This village save is invalid.');
  const result = await db.prepare(`UPDATE players SET name = ?, hq = ?, village = ?, revision = revision + 1
    WHERE id = ? AND revision = ?`).bind(shortName(village), village.level, JSON.stringify(village), player.id, revision).run();
  if (!result.meta.changes) stale();
  return json({ player: metadata({ ...player, revision: revision + 1 }) });
}

async function listFriends(db, player) {
  const { results } = await db.prepare(`SELECT p.id, p.name, p.hq, f.requested_by, f.accepted FROM friendships f
    JOIN players p ON p.id = CASE WHEN f.first_id = ? THEN f.second_id ELSE f.first_id END
    WHERE f.first_id = ? OR f.second_id = ? ORDER BY f.accepted, p.name COLLATE NOCASE LIMIT 200`)
    .bind(player.id, player.id, player.id).all();
  return json({ friends: results.map(friend => ({
    id: friend.id, name: friend.name, hq: friend.hq,
    status: friend.accepted ? 'accepted' : friend.requested_by === player.id ? 'sent' : 'received',
  })) });
}

async function requestFriend(db, player, request) {
  const { code } = await readJson(request);
  const normalized = typeof code === 'string' ? code.trim().toUpperCase().replace(/[- ]/g, '') : '';
  if (!/^[A-Z2-9]{8}$/.test(normalized)) reject(400, 'Enter an eight-character friend code.');
  const friend = await db.prepare('SELECT id FROM players WHERE friend_code = ?').bind(normalized).first();
  if (!friend) reject(404, 'There is no player with that friend code.');
  if (friend.id === player.id) reject(400, 'This is your own friend code.');
  await db.prepare(`INSERT INTO friendships (first_id, second_id, requested_by)
    VALUES (?, ?, ?) ON CONFLICT(first_id, second_id) DO NOTHING`)
    .bind(...sortedPair(player.id, friend.id), player.id).run();
  return json({ ok: true });
}

async function acceptFriend(db, player, friend) {
  const result = await db.prepare(`UPDATE friendships SET accepted = 1
    WHERE first_id = ? AND second_id = ? AND requested_by = ?`)
    .bind(...sortedPair(player.id, friend), friend).run();
  if (!result.meta.changes) reject(404, 'This friend request is no longer available.');
  return json({ ok: true });
}
async function removeFriend(db, player, friend) {
  await db.prepare('DELETE FROM friendships WHERE first_id = ? AND second_id = ?')
    .bind(...sortedPair(player.id, friend)).run();
  return json({ ok: true });
}
async function requireFriend(db, playerId, friend) {
  const accepted = await db.prepare('SELECT accepted FROM friendships WHERE first_id = ? AND second_id = ?')
    .bind(...sortedPair(playerId, friend)).first('accepted');
  if (!accepted) reject(404, 'Accept the friend request before visiting this village.');
}
async function lastRaid(db, attacker, defender) {
  return await db.prepare('SELECT created_at FROM raids WHERE attacker_id = ? AND defender_id = ? ORDER BY created_at DESC LIMIT 1')
    .bind(attacker, defender).first('created_at') || 0;
}

async function viewBase(db, player, friend) {
  await requireFriend(db, player.id, friend);
  const now = Date.now();
  const [defender, last] = await Promise.all([readPlayer(db, friend), lastRaid(db, player.id, friend)]);
  if (!defender) reject(404, 'This village is unavailable.');
  const base = scout(JSON.parse(defender.village), now);
  return json({ name: defender.name, base, cost: raidCost(base.hq), availableAt: last + cooldownMs, chart: await digest(JSON.stringify(base)) });
}
async function replayRaid(db, attackerId, defenderId, requestId) {
  const previous = await db.prepare('SELECT defender_id, result FROM raids WHERE attacker_id = ? AND request_id = ?')
    .bind(attackerId, requestId).first();
  if (!previous) return null;
  if (previous.defender_id !== defenderId) reject(409, 'This raid request has already been used.');
  return json({ ...session(await readPlayer(db, attackerId)), result: JSON.parse(previous.result) });
}
async function raid(db, player, defenderId, request) {
  await requireFriend(db, player.id, defenderId);
  const { id, revision, chart } = await readJson(request);
  if (typeof id !== 'string' || !uuid.test(id)) reject(400, 'Invalid raid request.');
  const duplicate = await replayRaid(db, player.id, defenderId, id);
  if (duplicate) return duplicate;
  const now = Date.now();
  const [attacker, defender, last] = await Promise.all([readPlayer(db, player.id), readPlayer(db, defenderId), lastRaid(db, player.id, defenderId)]);
  if (attacker.revision !== revision) return await replayRaid(db, player.id, defenderId, id) || stale();
  if (!defender || chart !== await digest(JSON.stringify(scout(JSON.parse(defender.village), now)))) reject(412, 'Your friend’s village changed. Scout it again before attacking.');
  if (last + cooldownMs > now) return await replayRaid(db, player.id, defenderId, id) ||
    reject(429, 'This village is still recovering from your last raid.');
  const attackSave = JSON.parse(attacker.village), defendSave = JSON.parse(defender.village);
  const result = battle(attackSave, defendSave, now);
  if (result.error) reject(422, result.error);
  const transferredLoot = Object.keys(result.loot).length > 0;
  // D1 batches run in order in one transaction. Only a committed raid can change either village.
  const batch = await db.batch([
    db.prepare(`INSERT INTO raids (attacker_id, defender_id, request_id, created_at, result)
      SELECT ?, ?, ?, ?, ?
      WHERE EXISTS (SELECT 1 FROM friendships WHERE first_id = ? AND second_id = ? AND accepted = 1)
        AND EXISTS (SELECT 1 FROM players WHERE id = ? AND revision = ?)
        AND EXISTS (SELECT 1 FROM players WHERE id = ? AND revision = ?)
        AND NOT EXISTS (SELECT 1 FROM raids WHERE attacker_id = ? AND defender_id = ? AND created_at > ?)
      ON CONFLICT(attacker_id, request_id) DO NOTHING`)
      .bind(attacker.id, defenderId, id, now, JSON.stringify(result), ...sortedPair(attacker.id, defenderId),
        attacker.id, attacker.revision, defenderId, defender.revision, attacker.id, defenderId, now - cooldownMs),
    db.prepare('UPDATE players SET village = ?, revision = revision + 1 WHERE id = ? AND revision = ? AND changes() = 1')
      .bind(JSON.stringify(attackSave), attacker.id, attacker.revision),
    db.prepare('UPDATE players SET village = ?, revision = revision + 1 WHERE id = ? AND revision = ? AND changes() = 1 AND ? = 1')
      .bind(JSON.stringify(defendSave), defenderId, defender.revision, Number(transferredLoot)),
  ]);
  if (!batch[0].meta.changes) return await replayRaid(db, player.id, defenderId, id) ||
    reject(412, 'A village or recent raid changed. Scout the island again.');
  return json({ player: metadata({ ...attacker, revision: attacker.revision + 1 }), village: attackSave, result });
}

async function raidLog(db, player) {
  const { results } = await db.prepare(`SELECT p.name, r.attacker_id, r.created_at, r.result FROM raids r
    JOIN players p ON p.id = CASE WHEN r.attacker_id = ? THEN r.defender_id ELSE r.attacker_id END
    WHERE r.attacker_id = ? OR r.defender_id = ? ORDER BY r.created_at DESC LIMIT 12`).bind(player.id, player.id, player.id).all();
  return json({ raids: results.map(entry => ({
    name: entry.name, incoming: entry.attacker_id !== player.id, at: entry.created_at, ...JSON.parse(entry.result),
  })) });
}

async function api(request, env, path, keys) {
  const { DB } = env;
  const method = request.method;
  if (path === '/api/health' && method === 'GET') {
    await DB.prepare('SELECT id FROM players LIMIT 1').first();
    return json({ multiplayer: true, google: !!googleClientId(env) });
  }
  if (path === '/api/account' && method === 'POST') return createAccount(DB, request, env);
  if (path === '/api/auth/google/challenge' && method === 'POST') return googleChallenge(request, env);
  if (path === '/api/auth/google' && method === 'POST') return finishGoogleSignIn(request, env, keys);
  if (path === '/api/auth/sign-out' && method === 'POST') return signOutGoogle(DB, request);
  const player = await authenticate(DB, request);
  if (path === '/api/auth/methods' && method === 'GET') {
    const googleLinked = await DB.prepare('SELECT player_id FROM google_identities WHERE player_id = ?')
      .bind(player.id).first('player_id');
    return json({ google: !!googleClientId(env), googleLinked: !!googleLinked });
  }
  if (path === '/api/revision' && method === 'GET') return json({ player: metadata(player) });
  if (path === '/api/session' && method === 'GET') return json(session(await readPlayer(DB, player.id)));
  if (path === '/api/save' && method === 'PUT') return saveVillage(DB, player, request);
  if (path === '/api/raids' && method === 'GET') return raidLog(DB, player);
  if (path === '/api/friends' && method === 'GET') return listFriends(DB, player);
  if (path === '/api/friends' && method === 'POST') {
    await limit(env.FRIEND_ACTIONS, player.id);
    return requestFriend(DB, player, request);
  }
  const [, friend, action] = path.match(/^\/api\/friends\/([^/]+)(?:\/(accept|base|raid))?$/) || [];
  if (friend && uuid.test(friend) && friend !== player.id) {
    if (!action && method === 'DELETE') return removeFriend(DB, player, friend);
    if (action === 'accept' && method === 'POST') return acceptFriend(DB, player, friend);
    if (action === 'base' && method === 'GET') return viewBase(DB, player, friend);
    if (action === 'raid' && method === 'POST') {
      await limit(env.FRIEND_ACTIONS, player.id);
      return raid(DB, player, friend, request);
    }
  }
  reject(404, 'Multiplayer request unavailable.');
}

export const createWorker = (keys = googleKeys) => ({
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/') {
      url.pathname = '/frontier-islands-v11.html';
      return env.ASSETS.fetch(new Request(url, request));
    }
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    try {
      return await api(request, env, url.pathname, keys);
    } catch (error) {
      if (error instanceof ApiError) return json({ error: error.message }, error.status);
      console.error(error.name, error.message);
      return json({ error: 'Multiplayer is temporarily unavailable.' }, 500);
    }
  },
});

export default createWorker();
