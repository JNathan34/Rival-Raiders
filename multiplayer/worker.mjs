import { cooldownMs, displayedHeadquartersLevel, prepareRaid, raidCost, scout, settleRaid, shortName, validVillage } from './game-rules.mjs';
import { googleClientId, googleKeys, sessionCookie, sessionSeconds, sessionToken, verifyGoogleIdentity } from './google-identity.mjs';
import { raiderAvatarPresets, raiderPortraits } from '../src/raider-roster.mjs';
import { playerLevelFromXp } from '../src/player-progression.mjs';

const maximumRequestBytes = 384 * 1024;
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const secretFormat = /^[a-f0-9]{64}$/i;
const encoder = new TextEncoder();
const friendAlphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const challengeLifetime = 10 * 60 * 1000;
const usernameFormat = /^[a-z0-9_]{3,20}$/i;
const usernameChangeInterval = 30 * 24 * 60 * 60 * 1000;
const rewardCodeFormat = /^[A-Z0-9-]{3,32}$/;
const rewardResources = new Set(['gold', 'wood', 'stone', 'iron', 'wheat', 'gems']);

class ApiError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
function json(body, status = 200, headers = {}) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers } });
}
function reject(status, message, code) {
  throw new ApiError(status, message, code);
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
const validIsland = island => island === 'survival' || island === 'creative';
const signedInSession = 'SELECT 1 FROM google_sessions WHERE player_id = ? AND token_hash = ? AND expires_at > ?';
const activePlaySession = signedInSession + ' AND play_session = ?';
const sessionBinding = player => [player.id, player.session_hash, Date.now()];
const playBinding = player => [...sessionBinding(player), player.play_session];
const moved = () => reject(409, 'Your account is playing on another device.', 'PLAY_SESSION_MOVED');

async function authenticate(db, request, { allowLegacy = false, requirePlay = true } = {}) {
  const authorization = request.headers.get('Authorization');
  if (allowLegacy && authorization) {
    const key = authorization.match(/^Bearer ([a-f0-9]{64})$/i)?.[1];
    const player = key && await db.prepare('SELECT id, friend_code, revision FROM players WHERE key_hash = ?')
      .bind(await digest(key.toLowerCase())).first();
    if (player) return player;
    reject(401, 'This private sign-in key was not recognized.');
  }
  const token = sessionToken(request);
  if (token) {
    if (request.method !== 'GET') requireSameOrigin(request);
    const player = await db.prepare(`SELECT p.id, p.friend_code, p.revision, p.active_island, s.token_hash AS session_hash, s.play_session,
      EXISTS (SELECT 1 FROM player_profiles WHERE player_id = p.id) AS has_profile FROM google_sessions s
      JOIN players p ON p.id = s.player_id WHERE s.token_hash = ? AND s.expires_at > ?`)
      .bind(await digest(token), Date.now()).first();
    if (player) {
      const lease = request.headers.get('X-Play-Session');
      if (requirePlay && (!player.play_session || (lease !== null && player.play_session !== lease))) moved();
      return player;
    }
  }
  reject(401, 'Sign in with Google to play Rival Raiders.');
}
async function requireCurrentPlay(db, player) {
  const row = await db.prepare('SELECT play_session FROM google_sessions WHERE player_id = ? AND token_hash = ? AND expires_at > ?')
    .bind(...sessionBinding(player)).first();
  if (!row) reject(401, 'Your Google session has ended. Sign in again.');
  if (!player.play_session || row.play_session !== player.play_session) moved();
}
function requirePlayHeader(request, player) {
  if (!request.headers.has('X-Play-Session') && player.play_session !== 'legacy') {
    reject(409, 'Reload the game to continue with this play session.', 'PLAY_SESSION_MOVED');
  }
}
async function readPlayer(db, id) {
  return db.prepare('SELECT id, name, friend_code, revision, village FROM players WHERE id = ?').bind(id).first();
}
async function limit(binding, key) {
  if (binding && !(await binding.limit({ key })).success) reject(429, 'Too many attempts. Try again in a minute.');
}

async function insertPlayer(db, village, googleSubject) {
  if (!validVillage(village)) reject(400, 'This village save is invalid.');
  const id = crypto.randomUUID(), key = randomToken(), keyHash = await digest(key);
  for (let attempt = 0; attempt < 3; attempt++) {
    const code = Array.from(crypto.getRandomValues(new Uint8Array(8)), byte => friendAlphabet[byte % friendAlphabet.length]).join('');
    const insert = db.prepare(`INSERT INTO players(id, key_hash, friend_code, name, hq, village)
      SELECT ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM google_identities WHERE subject = ?)
      ON CONFLICT(friend_code) DO NOTHING`)
      .bind(id, keyHash, code, shortName(village), village.level, JSON.stringify(village), googleSubject);
    await db.batch([
      insert,
      db.prepare('INSERT INTO google_identities(subject, player_id) SELECT ?, id FROM players WHERE id = ?')
        .bind(googleSubject, id),
    ]);
    const playerId = await googlePlayer(db, googleSubject);
    if (playerId) return playerId;
  }
  reject(503, 'Could not create the player account. Try again.');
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
  const player = link === true ? await authenticate(DB, request, { allowLegacy: true }) : null;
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
  const player = link === true ? await authenticate(DB, request, { allowLegacy: true }) : null;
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
  }

  const id = player?.id ?? await googlePlayer(DB, subject) ?? await insertPlayer(DB, village, subject);
  const token = randomToken(), playSession = crypto.randomUUID(), now = Date.now();
  await DB.batch([
    DB.prepare('DELETE FROM google_sessions WHERE expires_at <= ?').bind(now),
    DB.prepare('UPDATE google_sessions SET play_session = NULL WHERE player_id = ? AND play_session IS NOT NULL').bind(id),
    DB.prepare('INSERT INTO google_sessions(token_hash, player_id, expires_at, play_session) VALUES (?, ?, ?, ?)')
      .bind(await digest(token), id, now + sessionSeconds * 1000, playSession),
  ]);
  return json({ ...session(await readPlayer(DB, id)), playSession }, 200, { 'Set-Cookie': sessionCookie(token) });
}
async function signOutGoogle(db, request) {
  requireSameOrigin(request);
  const token = sessionToken(request);
  if (token) await db.prepare('DELETE FROM google_sessions WHERE token_hash = ?').bind(await digest(token)).run();
  return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie('', 0) });
}

async function claimPlaySession(db, player) {
  const claimed = crypto.randomUUID();
  const identity = sessionBinding(player);
  const [, result] = await db.batch([
    db.prepare(`UPDATE google_sessions SET play_session = NULL
      WHERE player_id = ? AND token_hash <> ? AND play_session IS NOT NULL AND EXISTS (${signedInSession})`)
      .bind(player.id, player.session_hash, ...identity),
    db.prepare(`UPDATE google_sessions SET play_session = COALESCE(play_session, ?)
      WHERE player_id = ? AND token_hash = ? AND expires_at > ? RETURNING play_session`)
      .bind(claimed, ...identity),
  ]);
  const playSession = result.results[0]?.play_session;
  if (!playSession) reject(401, 'Your Google session has ended. Sign in again.');
  return activeIsland(db, { ...player, play_session: playSession });
}

async function activeIsland(db, player, includeVillage = true) {
  if (!player.has_profile) {
    await requireCurrentPlay(db, player);
    return json({ profileRequired: true, playSession: player.play_session });
  }
  const row = await db.prepare(`SELECT p.id, p.friend_code, p.active_island,
    CASE WHEN p.active_island = 'creative' THEN c.revision ELSE p.revision END AS revision
    ${includeVillage ? ", CASE WHEN p.active_island = 'creative' THEN c.village ELSE p.village END AS village" : ""}
    FROM players p LEFT JOIN creative_islands c ON c.player_id = p.id
    WHERE p.id = ? AND EXISTS (${activePlaySession})`)
    .bind(player.id, ...playBinding(player)).first();
  if (!row) {
    await requireCurrentPlay(db, player);
    moved();
  }
  return json({ island: row.active_island, playSession: player.play_session,
    ...(includeVillage ? session(row) : { player: metadata(row) }) });
}

async function switchIsland(db, player, request) {
  requirePlayHeader(request, player);
  const { island, seed } = await readJson(request);
  if (!validIsland(island)) reject(400, 'Choose Survival or Creative.');
  const statements = [];
  if (island === 'creative' && seed !== undefined) {
    if (!validVillage(seed, true)) reject(400, 'This Creative island is invalid.');
    statements.push(db.prepare(`INSERT INTO creative_islands (player_id, village)
      SELECT ?, ? WHERE EXISTS (${activePlaySession}) ON CONFLICT(player_id) DO NOTHING`)
      .bind(player.id, JSON.stringify(seed), ...playBinding(player)));
  }
  statements.push(db.prepare(`UPDATE players SET active_island = ?
    WHERE id = ? AND EXISTS (${activePlaySession})
      AND (? = 'survival' OR EXISTS (SELECT 1 FROM creative_islands WHERE player_id = players.id))
    RETURNING active_island`).bind(island, player.id, ...playBinding(player), island));
  const results = await db.batch(statements);
  const response = await activeIsland(db, player);
  if (!results.at(-1).results.length) reject(400, 'A starting layout is required for a new Creative island.');
  return response;
}

async function saveVillage(db, player, request) {
  requirePlayHeader(request, player);
  const { revision, village, previousWrite, island = 'survival' } = await readJson(request);
  if (!validIsland(island)) reject(400, 'Choose Survival or Creative.');
  if (!Number.isSafeInteger(revision)) stale();
  if (previousWrite !== undefined && (typeof previousWrite !== 'string' || !uuid.test(previousWrite))) {
    reject(400, 'This village save has an invalid predecessor.');
  }
  const survival = island === 'survival';
  if (!validVillage(village, !survival)) reject(400, 'This village save is invalid.');
  const table = survival ? 'players' : 'creative_islands';
  const owner = survival ? 'id' : 'player_id';
  const profileColumns = survival ? 'name = ?, hq = ?, ' : '';
  const profileValues = survival ? [shortName(village), village.level] : [];
  const activeIslandGuard = 'EXISTS (SELECT 1 FROM players WHERE id = ? AND active_island = ?)';
  // A page leaving during a save can send a newer snapshot without waiting for
  // that save's response. Accept either arrival order, but never a different device's write.
  const result = await db.prepare(`UPDATE ${table} SET ${profileColumns}village = ?, revision = revision + 1
    WHERE ${owner} = ? AND (revision = ? OR (revision = ? AND json_extract(village, '$.cloudWrite') = ?))
      AND ${activeIslandGuard} AND EXISTS (${activePlaySession})
    RETURNING revision`).bind(...profileValues, JSON.stringify(village), player.id,
      revision, revision + 1, previousWrite ?? null, player.id, island, ...playBinding(player)).first();
  if (result) return json({ player: metadata({ ...player, revision: result.revision }) });
  await requireCurrentPlay(db, player);
  if (typeof village.cloudWrite === 'string' && uuid.test(village.cloudWrite)) {
    const existing = await db.prepare(`SELECT revision FROM ${table}
      WHERE ${owner} = ? AND json_extract(village, '$.cloudWrite') = ?
        AND ${activeIslandGuard} AND EXISTS (${activePlaySession})`)
      .bind(player.id, village.cloudWrite, player.id, island, ...playBinding(player)).first();
    if (existing) return json({ player: metadata({ ...player, revision: existing.revision }) });
  }
  stale();
}

async function rewardCodeReceipt(db, player, code, requestId) {
  const claim = await db.prepare('SELECT request_id, rewards FROM reward_code_claims WHERE player_id = ? AND code = ?')
    .bind(player.id, code).first();
  if (!claim) return null;
  if (claim.request_id !== requestId) reject(409, 'You already redeemed this code.', 'CODE_ALREADY_REDEEMED');
  const response = await activeIsland(db, player);
  const current = await response.json();
  if (current.island !== 'survival') reject(403, 'Switch to Survival to redeem codes.');
  return json({ ...current, reward: JSON.parse(claim.rewards), replayed: true });
}

async function redeemRewardCode(db, player, request) {
  requirePlayHeader(request, player);
  if (player.active_island !== 'survival') reject(403, 'Switch to Survival to redeem codes.');
  const { code: input, requestId, revision } = await readJson(request);
  const code = typeof input === 'string' ? input.trim().toUpperCase() : '';
  if (!rewardCodeFormat.test(code)) reject(400, 'Enter a valid reward code.');
  if (typeof requestId !== 'string' || !uuid.test(requestId)) reject(400, 'This code request is invalid. Try again.');
  const replay = await rewardCodeReceipt(db, player, code, requestId);
  if (replay) return replay;
  const [offer, current] = await Promise.all([
    db.prepare('SELECT rewards FROM reward_codes WHERE code = ? AND (expires_at IS NULL OR expires_at > ?)')
      .bind(code, Date.now()).first(),
    readPlayer(db, player.id),
  ]);
  if (!offer) reject(404, 'That code is invalid or has expired.');
  if (current.revision !== revision) return await rewardCodeReceipt(db, player, code, requestId) || stale();
  const reward = JSON.parse(offer.rewards), items = Object.entries(reward);
  if (!items.length || items.some(([key, amount]) => !rewardResources.has(key) || !Number.isSafeInteger(amount) || amount <= 0)) {
    reject(503, 'This reward is temporarily unavailable.');
  }
  const village = JSON.parse(current.village);
  for (const [key, amount] of items) village.res[key] += amount;
  delete village.cloudWrite;
  if (!validVillage(village)) reject(422, 'This reward cannot be added to your current balance.');

  // The claim and balance update commit together. The same code cannot grant twice.
  const [, updated] = await db.batch([
    db.prepare(`INSERT INTO reward_code_claims (player_id, code, request_id, rewards)
      SELECT p.id, c.code, ?, c.rewards FROM players p CROSS JOIN reward_codes c
      WHERE p.id = ? AND p.revision = ? AND p.active_island = 'survival'
        AND c.code = ? AND c.rewards = ? AND (c.expires_at IS NULL OR c.expires_at > ?)
        AND EXISTS (${activePlaySession}) ON CONFLICT(player_id, code) DO NOTHING`)
      .bind(requestId, player.id, revision, code, offer.rewards, Date.now(), ...playBinding(player)),
    db.prepare(`UPDATE players SET village = ?, revision = revision + 1
      WHERE id = ? AND changes() = 1 RETURNING id, friend_code, revision, village`)
      .bind(JSON.stringify(village), player.id),
  ]);
  const saved = updated.results[0];
  if (saved) return json({ ...session(saved), island: 'survival', reward });
  await requireCurrentPlay(db, player);
  return await rewardCodeReceipt(db, player, code, requestId) || stale();
}

async function listFriends(db, player) {
  const { results } = await db.prepare(`SELECT p.id, p.name, p.hq, json_extract(p.village, '$.buildingProgressionRevision') AS revision,
    json_extract(p.village, '$.playerXp') AS xp,
    f.requested_by, f.accepted, pf.username, pf.avatar_version, pf.avatar_preset, pf.character_portrait FROM friendships f
    JOIN players p ON p.id = CASE WHEN f.first_id = ? THEN f.second_id ELSE f.first_id END
    LEFT JOIN player_profiles pf ON pf.player_id = p.id
    WHERE f.first_id = ? OR f.second_id = ? ORDER BY f.accepted, p.name COLLATE NOCASE LIMIT 200`)
    .bind(player.id, player.id, player.id).all();
  return json({ friends: results.map(friend => ({
    id: friend.id, ...publicVillage(friend),
    profile: friend.username ? publicProfile(friend) : null, status: friendshipStatus(friend, player.id),
  })) });
}

function friendshipStatus(row, playerId) {
  return row.accepted ? 'accepted' : !row.requested_by ? null : row.requested_by === playerId ? 'sent' : 'received';
}

function publicProfile(row) {
  return {
    id: row.id, username: row.username, avatarPreset: row.character_portrait ?? row.avatar_preset,
    avatar: row.avatar_version ? '/api/profile-avatar/' + row.id + '?v=' + row.avatar_version : null,
  };
}

function publicVillage(row) {
  return { name: row.name, hq: displayedHeadquartersLevel(row.hq, row.revision), playerLevel: playerLevelFromXp(row.xp) };
}

async function getPublicPlayer(db, viewer, id) {
  const row = await db.prepare(`SELECT p.id, p.name, p.hq,
    json_extract(p.village, '$.buildingProgressionRevision') AS revision,
    json_extract(p.village, '$.playerXp') AS xp, json_array_length(p.village, '$.buildings') AS buildings,
    pf.username, pf.avatar_version, pf.avatar_preset, pf.character_portrait, f.requested_by, f.accepted
    FROM players p LEFT JOIN player_profiles pf ON pf.player_id = p.id
    LEFT JOIN friendships f ON f.first_id = min(p.id, ?) AND f.second_id = max(p.id, ?)
    WHERE p.id = ?`).bind(viewer, viewer, id).first();
  const status = row ? friendshipStatus(row, viewer) : null;
  if (!row || !row.username && !status) reject(404, 'That player has no profile yet.');
  return json({ profile: row.username ? publicProfile(row) : null, village: { ...publicVillage(row), buildings: row.buildings }, status });
}

function usernameChangeAvailableAt(row) {
  return row?.username_changed_at == null ? null : row.username_changed_at + usernameChangeInterval;
}

async function getProfile(db, id, managed = false) {
  const row = await db.prepare(`SELECT player_id AS id, username, avatar_version, avatar_preset, character_portrait, username_changed_at
    FROM player_profiles WHERE player_id = ?`).bind(id).first();
  const profile = row ? publicProfile(row) : null;
  return managed ? { profile, usernameChangeAvailableAt: usernameChangeAvailableAt(row) } : profile;
}

async function searchProfiles(db, player, query) {
  const prefix = query?.trim().replace(/^@/, '').toLowerCase();
  if (!/^[a-z0-9_]{2,20}$/.test(prefix ?? '')) reject(400, 'Enter at least two username characters.');
  const { results } = await db.prepare(`SELECT pf.player_id AS id, pf.username, pf.avatar_version, pf.avatar_preset, pf.character_portrait,
    p.name, p.hq, json_extract(p.village, '$.buildingProgressionRevision') AS revision,
    json_extract(p.village, '$.playerXp') AS xp, f.requested_by, f.accepted FROM player_profiles pf
    JOIN players p ON p.id = pf.player_id
    LEFT JOIN friendships f ON f.first_id = min(pf.player_id, ?) AND f.second_id = max(pf.player_id, ?)
    WHERE pf.username_key >= ? AND pf.username_key < ? AND pf.player_id <> ?
    ORDER BY pf.username_key LIMIT 12`).bind(player.id, player.id, prefix, prefix + '{', player.id).all();
  return json({ players: results.map(row => ({ ...publicProfile(row), ...publicVillage(row), status: friendshipStatus(row, player.id) })) });
}

async function usernameAvailability(db, player, value) {
  const username = value?.trim() ?? '';
  if (!usernameFormat.test(username)) reject(400, 'Use 3–20 letters, numbers or underscores for your username.');
  const taken = await db.prepare('SELECT 1 FROM player_profiles WHERE username_key = ? AND player_id <> ?')
    .bind(username.toLowerCase(), player.id).first();
  return json({ available: !taken });
}

function isProfilePicture(value) {
  if (typeof value !== 'string' || value.length > 65536 || !/^[a-z0-9+/]+={0,2}$/i.test(value)) return false;
  let jpeg;
  try { jpeg = atob(value); } catch { return false; }
  if (!jpeg.startsWith('\xff\xd8') || !jpeg.endsWith('\xff\xd9')) return false;
  const byte = offset => jpeg.charCodeAt(offset);
  const word = offset => (byte(offset) << 8) | byte(offset + 1);
  let square = false;
  for (let offset = 2; offset + 4 <= jpeg.length;) {
    if (byte(offset) !== 0xff) return false;
    const marker = byte(offset + 1), length = word(offset + 2);
    if (length < 2 || offset + 2 + length > jpeg.length) return false;
    if (marker === 0xda) return square;
    if (marker === 0xc0 || marker === 0xc2) {
      const height = word(offset + 5), width = word(offset + 7);
      if (length < 11 || width !== height || width < 1 || width > 192) return false;
      square = true;
    }
    // Accept the encoder's colour profile while excluding camera and comment metadata.
    const colorProfile = marker === 0xe2 && jpeg.startsWith('ICC_PROFILE\0', offset + 4);
    if (((marker >= 0xe1 && marker <= 0xef) && !colorProfile) || marker === 0xfe) return false;
    offset += 2 + length;
  }
  return false;
}

async function editProfile(db, player, request) {
  const input = await readJson(request);
  const username = typeof input.username === 'string' ? input.username.trim() : '';
  if (!usernameFormat.test(username)) reject(400, 'Use 3–20 letters, numbers or underscores for your username.');
  const { avatar, avatarPreset } = input;
  if (avatar !== undefined && avatar !== null && !isProfilePicture(avatar)) reject(400, 'Choose a supported profile picture.');
  if (avatarPreset !== undefined && avatarPreset !== null && !raiderAvatarPresets.has(avatarPreset)) reject(400, 'Choose a default profile picture.');
  if (avatar && avatarPreset) reject(400, 'Choose one profile picture.');
  const key = username.toLowerCase(), replaceAvatar = avatar !== undefined || avatarPreset !== undefined ? 1 : 0;
  const characterPortrait = typeof avatarPreset === 'string' && Object.hasOwn(raiderPortraits, avatarPreset) ? avatarPreset : null;
  const now = Date.now();
  const updated = await db.prepare(`INSERT INTO player_profiles (player_id, username, username_key, display_name, avatar_preset, character_portrait, avatar, avatar_version)
    SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (
      SELECT 1 FROM player_profiles WHERE username_key = ? AND player_id <> ?
    ) AND EXISTS (${activePlaySession})
    ON CONFLICT(player_id) DO UPDATE SET username = excluded.username, username_key = excluded.username_key,
      username_changed_at = CASE WHEN player_profiles.username <> excluded.username THEN ? ELSE player_profiles.username_changed_at END,
      avatar = CASE WHEN ? THEN excluded.avatar ELSE player_profiles.avatar END,
      avatar_version = CASE WHEN ? THEN excluded.avatar_version ELSE player_profiles.avatar_version END,
      avatar_preset = CASE WHEN ? THEN excluded.avatar_preset ELSE player_profiles.avatar_preset END,
      character_portrait = CASE WHEN ? THEN excluded.character_portrait ELSE player_profiles.character_portrait END
    WHERE player_profiles.username = excluded.username OR player_profiles.username_changed_at IS NULL
      OR player_profiles.username_changed_at <= ?
    RETURNING player_id AS id, username, avatar_version, avatar_preset, character_portrait, username_changed_at`)
    .bind(player.id, username, key, username, characterPortrait ? null : avatarPreset ?? null, characterPortrait, avatar ?? null,
      avatar ? crypto.randomUUID() : null, key, player.id, ...playBinding(player), now,
      replaceAvatar, replaceAvatar, replaceAvatar, replaceAvatar, now - usernameChangeInterval).first();
  if (!updated) {
    await requireCurrentPlay(db, player);
    const current = await getProfile(db, player.id, true);
    if (current.profile?.username !== username && current.usernameChangeAvailableAt > now) {
      reject(409, 'You can change your username once every 30 days.', 'USERNAME_CHANGE_COOLDOWN');
    }
    reject(409, 'That username is already taken.');
  }
  return json({ profile: publicProfile(updated), usernameChangeAvailableAt: usernameChangeAvailableAt(updated) });
}

async function profileAvatar(db, id, version) {
  if (!uuid.test(version ?? '')) reject(404, 'Profile picture unavailable.');
  const avatar = await db.prepare('SELECT avatar FROM player_profiles WHERE player_id = ? AND avatar_version = ?')
    .bind(id, version).first('avatar');
  if (!avatar) reject(404, 'Profile picture unavailable.');
  return new Response(Uint8Array.from(atob(avatar), char => char.charCodeAt(0)), {
    headers: {
      'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox",
    },
  });
}

async function requestFriend(db, player, request) {
  const { playerId, code } = await readJson(request);
  let friend;
  if (playerId !== undefined) {
    if (typeof playerId !== 'string' || !uuid.test(playerId)) reject(400, 'Choose a player from the username search.');
    friend = await db.prepare('SELECT player_id AS id FROM player_profiles WHERE player_id = ?').bind(playerId).first();
  } else {
    // Existing clients can finish connecting by code until they reload.
    const normalized = typeof code === 'string' ? code.trim().toUpperCase().replace(/[- ]/g, '') : '';
    if (!/^[A-Z2-9]{8}$/.test(normalized)) reject(400, 'Choose a player from the username search.');
    friend = await db.prepare('SELECT id FROM players WHERE friend_code = ?').bind(normalized).first();
  }
  if (!friend) reject(404, 'That player could not be found.');
  if (friend.id === player.id) reject(400, 'Choose another player.');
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
  return json({ name: defender.name, base, cost: raidCost(base.hqProgress), availableAt: last + cooldownMs, chart: await digest(JSON.stringify(base)) });
}
async function raidReceipt(db, attackerId, defenderId, requestId) {
  const previous = await db.prepare('SELECT defender_id, created_at, result FROM raids WHERE attacker_id = ? AND request_id = ?')
    .bind(attackerId, requestId).first();
  if (!previous) return null;
  if (previous.defender_id !== defenderId) reject(409, 'This raid request has already been used.');
  return { ...previous, parsed: JSON.parse(previous.result) };
}
async function raidDeparture(db, player, defenderId, request) {
  requirePlayHeader(request, player);
  if (player.active_island !== 'survival') reject(403, 'Switch to Survival to raid other players.');
  await requireFriend(db, player.id, defenderId);
  const { id, revision, chart, supplies } = await readJson(request);
  if (typeof id !== 'string' || !uuid.test(id)) reject(400, 'Invalid raid request.');
  const previous = await raidReceipt(db, player.id, defenderId, id);
  if (previous?.parsed.phase === 'departed') return json({
    ...session(await readPlayer(db, player.id)), mission: previous.parsed.mission,
  });
  if (previous) reject(409, 'This raid has already finished.');
  const now = Date.now();
  const [attacker, defender, last] = await Promise.all([readPlayer(db, player.id), readPlayer(db, defenderId), lastRaid(db, player.id, defenderId)]);
  const retry = async () => {
    await requireCurrentPlay(db, player);
    const found = await raidReceipt(db, player.id, defenderId, id);
    if (found?.parsed.phase === 'departed') return json({
      ...session(await readPlayer(db, player.id)), mission: found.parsed.mission,
    });
    reject(412, 'A village or recent raid changed. Scout the island again.');
  };
  if (attacker.revision !== revision) return retry();
  const base = defender && scout(JSON.parse(defender.village), now);
  if (!base || chart !== await digest(JSON.stringify(base))) reject(412, 'Your friend’s village changed. Scout it again before attacking.');
  if (last + cooldownMs > now) {
    const found = await raidReceipt(db, player.id, defenderId, id);
    if (found?.parsed.phase === 'departed') return retry();
    reject(429, 'This village is still recovering from your last raid.');
  }
  const attackSave = JSON.parse(attacker.village);
  const departure = prepareRaid(attackSave, base, now, supplies === true);
  if (departure.error) reject(422, departure.error);
  attackSave.res.gold -= departure.cost;
  delete attackSave.cloudWrite;
  const batch = await db.batch([
    db.prepare(`INSERT INTO raids (attacker_id, defender_id, request_id, created_at, result)
      SELECT ?, ?, ?, ?, ?
      WHERE EXISTS (SELECT 1 FROM friendships WHERE first_id = ? AND second_id = ? AND accepted = 1)
        AND EXISTS (SELECT 1 FROM players WHERE id = ? AND revision = ? AND active_island = 'survival')
        AND EXISTS (SELECT 1 FROM players WHERE id = ? AND revision = ?)
        AND EXISTS (${activePlaySession})
        AND NOT EXISTS (SELECT 1 FROM raids WHERE attacker_id = ? AND defender_id = ? AND created_at > ?)
      ON CONFLICT(attacker_id, request_id) DO NOTHING`)
      .bind(attacker.id, defenderId, id, now, JSON.stringify({ ...departure, phase: 'departed' }), ...sortedPair(attacker.id, defenderId),
        attacker.id, attacker.revision, defenderId, defender.revision, ...playBinding(player),
        attacker.id, defenderId, now - cooldownMs),
    db.prepare('UPDATE players SET village = ?, revision = revision + 1 WHERE id = ? AND revision = ? AND changes() = 1')
      .bind(JSON.stringify(attackSave), attacker.id, attacker.revision),
  ]);
  if (!batch[0].meta.changes) return retry();
  return json({ player: metadata({ ...attacker, revision: attacker.revision + 1 }), village: attackSave, mission: departure.mission });
}

async function raid(db, player, defenderId, request) {
  requirePlayHeader(request, player);
  if (player.active_island !== 'survival') reject(403, 'Switch to Survival to raid other players.');
  const { id, revision, orders } = await readJson(request);
  if (typeof id !== 'string' || !uuid.test(id)) reject(400, 'Invalid raid request.');
  const departure = await raidReceipt(db, player.id, defenderId, id);
  if (!departure) reject(422, 'Deploy your first landing craft before finishing the raid.');
  const receipt = async result => json({ ...session(await readPlayer(db, player.id)), result });
  if (departure.parsed.phase !== 'departed') return receipt(departure.parsed);
  const now = Date.now();
  if (now - departure.created_at > cooldownMs) reject(412, 'This raid has expired.');
  const [attacker, defender] = await Promise.all([readPlayer(db, player.id), readPlayer(db, defenderId)]);
  if (!defender) reject(404, 'This village is unavailable.');
  const retry = async () => {
    await requireCurrentPlay(db, player);
    const current = await raidReceipt(db, player.id, defenderId, id);
    if (current && current.parsed.phase !== 'departed') return receipt(current.parsed);
    reject(503, 'A village changed while the raid was being saved. Try saving again.');
  };
  if (attacker.revision !== revision) return retry();
  const attackSave = JSON.parse(attacker.village), defendSave = JSON.parse(defender.village);
  const result = settleRaid(attackSave, defendSave, now, departure.parsed, orders);
  if (result.error) reject(422, result.error);
  delete attackSave.cloudWrite;
  delete defendSave.cloudWrite;
  const batch = await db.batch([
    db.prepare(`UPDATE raids SET result = ? WHERE attacker_id = ? AND request_id = ? AND result = ?
      AND EXISTS (SELECT 1 FROM players WHERE id = ? AND revision = ? AND active_island = 'survival')
      AND EXISTS (SELECT 1 FROM players WHERE id = ? AND revision = ?)
      AND EXISTS (${activePlaySession})`)
      .bind(JSON.stringify(result), attacker.id, id, departure.result, attacker.id, attacker.revision,
        defenderId, defender.revision, ...playBinding(player)),
    db.prepare('UPDATE players SET village = ?, revision = revision + 1 WHERE id = ? AND revision = ? AND changes() = 1')
      .bind(JSON.stringify(attackSave), attacker.id, attacker.revision),
    db.prepare('UPDATE players SET village = ?, revision = revision + 1 WHERE id = ? AND revision = ? AND changes() = 1 AND ? = 1')
      .bind(JSON.stringify(defendSave), defenderId, defender.revision, Number(Object.keys(result.loot).length > 0)),
  ]);
  if (!batch[0].meta.changes) return retry();
  return json({ player: metadata({ ...attacker, revision: attacker.revision + 1 }), village: attackSave, result });
}

async function raidLog(db, player) {
  const { results } = await db.prepare(`SELECT p.name, r.attacker_id, r.created_at, r.result FROM raids r
    JOIN players p ON p.id = CASE WHEN r.attacker_id = ? THEN r.defender_id ELSE r.attacker_id END
    WHERE (r.attacker_id = ? OR r.defender_id = ?) AND json_extract(r.result, '$.phase') IS NULL
    ORDER BY r.created_at DESC LIMIT 12`).bind(player.id, player.id, player.id).all();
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
  if (path === '/api/account' && method === 'POST') reject(401, 'Sign in with Google to create a Rival Raiders account.');
  if (path === '/api/auth/google/challenge' && method === 'POST') return googleChallenge(request, env);
  if (path === '/api/auth/google' && method === 'POST') return finishGoogleSignIn(request, env, keys);
  if (path === '/api/auth/sign-out' && method === 'POST') return signOutGoogle(DB, request);
  if (path === '/api/play/claim' && method === 'POST') {
    const player = await authenticate(DB, request, { requirePlay: false });
    return claimPlaySession(DB, player);
  }
  const avatarId = path.startsWith('/api/profile-avatar/') ? path.slice(20) : '';
  if (method === 'GET' && uuid.test(avatarId)) return profileAvatar(DB, avatarId, new URL(request.url).searchParams.get('v'));
  const player = await authenticate(DB, request);
  if (path === '/api/auth/methods' && method === 'GET') {
    const googleLinked = await DB.prepare('SELECT player_id FROM google_identities WHERE player_id = ?')
      .bind(player.id).first('player_id');
    return json({ google: !!googleClientId(env), googleLinked: !!googleLinked });
  }
  if (path === '/api/island' && method === 'GET') return activeIsland(DB, player);
  if (path === '/api/island/revision' && method === 'GET') return activeIsland(DB, player, false);
  if (path === '/api/profile' && method === 'GET') return json(await getProfile(DB, player.id, true));
  if (path === '/api/profile/username' && method === 'GET') {
    await limit(env.FRIEND_ACTIONS, 'username:' + player.id);
    return usernameAvailability(DB, player, new URL(request.url).searchParams.get('username'));
  }
  if (path === '/api/profile' && method === 'PUT') {
    await limit(env.FRIEND_ACTIONS, 'profile:' + player.id);
    return editProfile(DB, player, request);
  }
  if (!player.has_profile) reject(403, 'Choose a username to finish setting up your account.', 'PROFILE_REQUIRED');
  if (path === '/api/revision' && method === 'GET') return json({ player: metadata(player) });
  if (path === '/api/session' && method === 'GET') return json(session(await readPlayer(DB, player.id)));
  if (path === '/api/island' && method === 'PUT') return switchIsland(DB, player, request);
  if (path === '/api/save' && method === 'PUT') return saveVillage(DB, player, request);
  if (path === '/api/reward-codes/redeem' && method === 'POST') {
    await limit(env.FRIEND_ACTIONS, 'reward-code:' + player.id);
    return redeemRewardCode(DB, player, request);
  }
  if (path === '/api/profiles' && method === 'GET') {
    await limit(env.FRIEND_ACTIONS, 'search:' + player.id);
    return searchProfiles(DB, player, new URL(request.url).searchParams.get('q'));
  }
  const profileId = path.startsWith('/api/profiles/') ? path.slice(14) : '';
  if (method === 'GET' && uuid.test(profileId)) return getPublicPlayer(DB, player.id, profileId);
  if (path === '/api/raids' && method === 'GET') return raidLog(DB, player);
  if (path === '/api/friends' && method === 'GET') return listFriends(DB, player);
  if (path === '/api/friends' && method === 'POST') {
    await limit(env.FRIEND_ACTIONS, player.id);
    return requestFriend(DB, player, request);
  }
  const [, friend, action] = path.match(/^\/api\/friends\/([^/]+)(?:\/(accept|base|raid|raid-start))?$/) || [];
  if (friend && uuid.test(friend) && friend !== player.id) {
    if (!action && method === 'DELETE') return removeFriend(DB, player, friend);
    if (action === 'accept' && method === 'POST') return acceptFriend(DB, player, friend);
    if (action === 'base' && method === 'GET') return viewBase(DB, player, friend);
    if ((action === 'raid' || action === 'raid-start') && method === 'POST') {
      await limit(env.FRIEND_ACTIONS, player.id);
      return action === 'raid-start' ? raidDeparture(DB, player, friend, request) : raid(DB, player, friend, request);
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
      if (error instanceof ApiError) return json({ error: error.message, code: error.code }, error.status);
      console.error(error.name, error.message);
      return json({ error: 'Multiplayer is temporarily unavailable.' }, 500);
    }
  },
});

export default createWorker();
