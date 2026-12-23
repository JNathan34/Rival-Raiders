import { keysForPush, normalizeEndpoint, processPush, subscriptionFrom } from './web-push.mjs';
import { activePlayerPresence, playLeaseIdleMs, presenceBindings } from './player-presence.mjs';
import { cooldownMs, currentPlayerVictoryLootMultiplier, displayedHeadquartersLevel, friendGiftLoot, headquartersProgressAt, islandScenery, playerRaidPayoutPreview, prepareRaid, raidCost, raidLootPreview, scout, scoutScene, settleRaid, shortName, validVillage } from './game-rules.mjs';
import { googleClientId, googleKeys, sessionCookie, sessionSeconds, sessionToken, verifyGoogleIdentity } from './google-identity.mjs';
import { raiderAvatarPresets, raiderPortraits } from '../src/raider-roster.mjs';
import { medalRanks, playerLevelFromXp } from '../src/player-progression.mjs';
import { clanUnlockHeadquarters, clanMemberLimits, clanEmblems, clanNameLimit, clanDescriptionLimit, clanWinsPerLevel,
  clanJoinCodeLength, clanJoinCodeAlphabet } from '../src/clan-rules.mjs';
import { chatMessageLimit } from '../src/chat-rules.mjs';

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
const rewardBoostDurations = Object.freeze({ resources: 30 * 60_000, troopDamage: 60 * 60_000, troopHealth: 60 * 60_000 });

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
// A slot is a bounded arrangement, never a second village or a source of units.
function validPathStyles(styles, paths) {
  if (styles === undefined) return true;
  if (!styles || typeof styles !== 'object' || Array.isArray(styles) || !Array.isArray(paths)) return false;
  const tiles = new Set(paths);
  return Object.keys(styles).length <= 4096 && Object.entries(styles).every(([tile, style]) =>
    tiles.has(tile) && (style === 'cobble' || style === 'slabs' || style === 'timber'));
}
function validBaseLayouts(slots) {
  if (slots === undefined) return true;
  if (!Array.isArray(slots) || slots.length !== 3) return false;
  return slots.every(slot => {
    if (slot === null) return true;
    if (!Array.isArray(slot) || (slot.length !== 4 && slot.length !== 5)) return false;
    const [name, savedAt, buildings, paths, styles] = slot;
    if (typeof name !== 'string' || name !== name.trim() || !name || name.length > 28 || /[\u0000-\u001f\u007f]/.test(name) ||
        !Number.isSafeInteger(savedAt) || savedAt <= 0 || !Array.isArray(buildings) || !buildings.length || buildings.length > 1200 ||
        !Array.isArray(paths) || paths.length > 4096 || !paths.every(tile => Number.isInteger(tile) && tile >= 0 && tile < 4096) ||
        new Set(paths).size !== paths.length) return false;
    if (!validPathStyles(styles, paths.map(tile => Math.floor(tile / 64) + ',' + tile % 64))) return false;
    const ids = new Set();
    return buildings.every(value => {
      if (!Number.isSafeInteger(value) || value < 8192 || Math.floor(value / 8192) > 999_999_999_999) return false;
      const id = Math.floor(value / 8192);
      if (ids.has(id)) return false;
      ids.add(id);
      return true;
    });
  });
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
const playLeaseTouchMs = 20_000;
const sessionBinding = player => [player.id, player.session_hash, Date.now()];
const playBinding = player => [...sessionBinding(player), player.play_session];
const moved = () => reject(409, 'Your account is playing on another device.', 'PLAY_SESSION_MOVED');

async function renewPlayLease(db, player, now = Date.now()) {
  if (!player.play_session || player.play_seen_at > now - playLeaseTouchMs) return;
  // This cannot revive a displaced generation: the active token must still match.
  const refreshed = await db.prepare(`UPDATE google_sessions SET play_seen_at = ?
    WHERE player_id = ? AND token_hash = ? AND expires_at > ? AND play_session = ? RETURNING play_session`)
    .bind(now, player.id, player.session_hash, now, player.play_session).first();
  if (!refreshed) moved();
  player.play_seen_at = now;
}
async function authenticate(db, request, { allowLegacy = false, requirePlay = true, heartbeat = false } = {}) {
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
    const player = await db.prepare(`SELECT p.id, p.friend_code, p.revision, p.active_island, s.token_hash AS session_hash, s.play_session, s.play_seen_at,
      EXISTS (SELECT 1 FROM player_profiles WHERE player_id = p.id) AS has_profile FROM google_sessions s
      JOIN players p ON p.id = s.player_id WHERE s.token_hash = ? AND s.expires_at > ?`)
      .bind(await digest(token), Date.now()).first();
    if (player) {
      const lease = request.headers.get('X-Play-Session');
      if (requirePlay && (!player.play_session || (lease !== null && player.play_session !== lease))) moved();
      if (requirePlay && heartbeat && lease === player.play_session) await renewPlayLease(db, player);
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
  if (village && typeof village === 'object') delete village.rewardBoosts;
  if (!validVillage(village) || !validBaseLayouts(village.baseLayouts) || !validPathStyles(village.pathStyles, village.paths)) reject(400, 'This village save is invalid.');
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
  const [, , inserted] = await DB.batch([
    DB.prepare('DELETE FROM google_sessions WHERE expires_at <= ?').bind(now),
    DB.prepare(`UPDATE google_sessions SET play_session = NULL, play_seen_at = 0
      WHERE player_id = ? AND play_session IS NOT NULL AND play_seen_at <= ?`)
      .bind(id, now - playLeaseIdleMs),
    DB.prepare(`INSERT INTO google_sessions(token_hash, player_id, expires_at, play_session, play_seen_at)
      SELECT ?, ?, ?, CASE WHEN EXISTS (SELECT 1 FROM google_sessions WHERE player_id = ? AND play_session IS NOT NULL)
        THEN NULL ELSE ? END, ? RETURNING play_session`)
      .bind(await digest(token), id, now + sessionSeconds * 1000, id, playSession, now),
  ]);
  return json({ ...session(await readPlayer(DB, id)), playSession: inserted.results[0]?.play_session ?? null },
    200, { 'Set-Cookie': sessionCookie(token) });
}
async function signOutGoogle(db, request) {
  requireSameOrigin(request);
  const token = sessionToken(request);
  if (token) await db.prepare('DELETE FROM google_sessions WHERE token_hash = ?').bind(await digest(token)).run();
  return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie('', 0) });
}

async function claimPlaySession(db, player, force = true) {
  const candidate = crypto.randomUUID(), now = Date.now();
  const identity = [player.id, player.session_hash, now];
  if (!force && player.play_session) {
    await renewPlayLease(db, player, now);
    return activeIsland(db, player);
  }
  // D1 executes both changes atomically. A boot request only relinquishes an
  // expired/idle lease; the explicit Play Here action may replace a live one.
  const [, result] = await db.batch([
    db.prepare(`UPDATE google_sessions SET play_session = NULL, play_seen_at = 0
      WHERE player_id = ? AND token_hash <> ? AND play_session IS NOT NULL AND EXISTS (${signedInSession})
      AND (? = 1 OR expires_at <= ? OR play_seen_at <= ?)`)
      .bind(player.id, player.session_hash, ...identity, force?1:0, now, now-playLeaseIdleMs),
    db.prepare(`UPDATE google_sessions SET play_session = COALESCE(play_session, ?), play_seen_at = ?
      WHERE player_id = ? AND token_hash = ? AND expires_at > ?
      AND (play_session IS NOT NULL OR NOT EXISTS (
        SELECT 1 FROM google_sessions holder WHERE holder.player_id = ? AND holder.play_session IS NOT NULL
      )) RETURNING play_session`)
      .bind(candidate, now, ...identity, player.id),
  ]);
  const playSession = result.results[0]?.play_session;
  if (!playSession) {
    if (!await db.prepare(signedInSession).bind(...identity).first()) reject(401, 'Your Google session has ended. Sign in again.');
    moved();
  }
  return activeIsland(db, { ...player, play_session: playSession, play_seen_at: now });
}

async function activeIsland(db, player, includeVillage = true) {
  const protection = { 'X-Raid-Protection-Ms': String(Math.max(0, (player.play_seen_at ?? 0) + playLeaseIdleMs - Date.now())) };
  if (!player.has_profile) {
    await requireCurrentPlay(db, player);
    return json({ profileRequired: true, playSession: player.play_session }, 200, protection);
  }
  const row = await db.prepare(`SELECT p.id, p.friend_code, p.active_island, p.last_defense_id,
    CASE WHEN p.active_island = 'creative' THEN c.revision ELSE p.revision END AS revision
    ${includeVillage ? `, CASE WHEN p.active_island = 'creative' THEN c.village ELSE p.village END AS village,
      CASE WHEN p.active_island = 'creative' THEN p.village END AS survival_village` : ''}
    FROM players p LEFT JOIN creative_islands c ON c.player_id = p.id
    WHERE p.id = ? AND EXISTS (${activePlaySession})`)
    .bind(player.id, ...playBinding(player)).first();
  if (!row) {
    await requireCurrentPlay(db, player);
    moved();
  }
  return json({ island: row.active_island, playSession: player.play_session,
    ...(row.active_island === 'survival' && row.last_defense_id ? { lastDefense: String(row.last_defense_id) } : {}),
    ...(includeVillage ? session(row) : { player: metadata(row) }),
    ...(row.survival_village ? { clanUnlockAt: clanUnlockTime(JSON.parse(row.survival_village)) } : {}) }, 200, protection);
}

async function switchIsland(db, player, request) {
  requirePlayHeader(request, player);
  const { island, seed } = await readJson(request);
  if (!validIsland(island)) reject(400, 'Choose Survival or Creative.');
  const statements = [];
  if (island === 'creative' && seed !== undefined) {
    if (seed && typeof seed === 'object') delete seed.rewardBoosts;
    if (!validVillage(seed, true) || !validBaseLayouts(seed.baseLayouts) || !validPathStyles(seed.pathStyles, seed.paths)) reject(400, 'This Creative island is invalid.');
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
  // Reward boost grants are authoritative on the server, not set by saves.
  if (village && typeof village === 'object') delete village.rewardBoosts;
  if (!validVillage(village, !survival) || !validBaseLayouts(village.baseLayouts) || !validPathStyles(village.pathStyles, village.paths)) reject(400, 'This village save is invalid.');
  const table = survival ? 'players' : 'creative_islands';
  const owner = survival ? 'id' : 'player_id';
  const profileColumns = survival ? 'name = ?, hq = ?, ' : '';
  const profileValues = survival ? [shortName(village), village.level] : [];
  const activeIslandGuard = 'EXISTS (SELECT 1 FROM players WHERE id = ? AND active_island = ?)';
  // A page leaving during a save can send a newer snapshot without waiting for
  // that save's response. Accept either arrival order, but never a different device's write.
  const incoming = '(SELECT data FROM incoming_save)';
  // Older open tabs omit the hold; new clients send an empty object after
  // unloading it. Preserve paid cargo when a cached game posts a snapshot.
  const cargoCompatible = `CASE WHEN json_type(${incoming}, '$.archipelago.battleCargo') IS NULL
      AND json_type(village, '$.archipelago.battleCargo') = 'object'
    THEN json_set(${incoming}, '$.archipelago',
      json_set(coalesce(json_extract(${incoming}, '$.archipelago'), '{}'),
        '$.battleCargo', json_extract(village, '$.archipelago.battleCargo')))
    ELSE ${incoming} END`;
  const villageValue = survival ? `json_patch((${cargoCompatible}), json_object('rewardBoosts', json_extract(village, '$.rewardBoosts')))` : cargoCompatible;
  // Rank rewards are permanent. The optimistic UPDATE merges only valid rank indices
  // from this payload and the current row, so a cached build cannot drop prior claims.
  const ranks = `SELECT json_group_array(rank) FROM (
    SELECT value AS rank FROM json_each(village, '$.claimedRanks')
      WHERE typeof(key) = 'integer' AND type = 'integer' AND value BETWEEN 0 AND ${medalRanks.length-1}
    UNION
    SELECT value AS rank FROM json_each(${incoming}, '$.claimedRanks')
      WHERE typeof(key) = 'integer' AND type = 'integer' AND value BETWEEN 0 AND ${medalRanks.length-1}
    ORDER BY rank
  )`;
  const ledger = `CASE WHEN json_type(village, '$.claimedRanks') IS NOT NULL
      OR json_type(${incoming}, '$.claimedRanks') IS NOT NULL
    THEN json_object('claimedRanks', json((${ranks}))) ELSE '{}' END`;
  // A cached game does not send baseLayouts. Preserve its private slots with the same revision guard.
  const layouts = `CASE WHEN json_type(${incoming}, '$.baseLayouts') IS NULL AND json_type(village, '$.baseLayouts') = 'array'
    THEN json_object('baseLayouts', json_extract(village, '$.baseLayouts')) ELSE '{}' END`;
  const hasStyledPaths = `(EXISTS (SELECT 1 FROM json_each(village, '$.pathStyles'))
    OR EXISTS (SELECT 1 FROM json_each(village, '$.baseLayouts')
      WHERE type = 'array' AND json_type(value, '$[4]') = 'object'))`;
  const hasNewLandscape = `EXISTS (SELECT 1 FROM json_each(village, '$.buildings') WHERE json_extract(value, '$.type') IN ('gardenPalm', 'gardenBlossom', 'gardenCypress', 'gardenBush', 'gardenBoulder'))`;
  const hasStoredWalls = `EXISTS (SELECT 1 FROM json_each(village, '$.buildings')
    WHERE json_extract(value, '$.type') = 'wall' AND json_extract(value, '$.stored') = 1)`;
  // Older clients only preserved stored walls and scenery. Block their writes
  // before they can turn stored structures into overlapping placed ones.
  const hasStoredStructures = `EXISTS (SELECT 1 FROM json_each(village, '$.buildings')
    WHERE json_extract(value, '$.type') NOT IN ('wall','gardenOak','gardenPine','gardenPalm','gardenBlossom','gardenCypress','gardenBush','gardenBoulder','fountain','flowerbed','lantern')
      AND json_extract(value, '$.stored') = 1)`;
  const result = await db.prepare(`WITH incoming_save(data) AS (VALUES (?))
    UPDATE ${table} SET ${profileColumns}village = json_patch(json_patch(${villageValue}, ${ledger}), ${layouts}), revision = revision + 1
    WHERE ${owner} = ? AND (revision = ? OR (revision = ? AND json_extract(village, '$.cloudWrite') = ?))
      AND ${activeIslandGuard} AND EXISTS (${activePlaySession})
      AND (coalesce(json_extract(${incoming}, '$.pathMaterialsVersion') = 1, 0) OR NOT ${hasStyledPaths})
      AND (coalesce(json_extract(${incoming}, '$.landscapeVersion') = 1, 0) OR NOT ${hasNewLandscape})
      AND (coalesce(json_extract(${incoming}, '$.wallStorageVersion') = 1, 0) OR NOT ${hasStoredWalls})
      AND (coalesce(json_extract(${incoming}, '$.buildingStorageVersion') = 1, 0) OR NOT ${hasStoredStructures})
    RETURNING revision`).bind(JSON.stringify(village), ...profileValues, player.id,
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
  if (village.pathMaterialsVersion !== 1) {
    const styled = await db.prepare(`SELECT 1 FROM ${table}
      WHERE ${owner} = ? AND ${activeIslandGuard} AND ${hasStyledPaths}`)
      .bind(player.id, player.id, island).first();
    if (styled) reject(409, 'Reload Rival Raiders to save without losing your path styles.', 'PATH_MATERIALS_RELOAD');
  }
  if (village.buildingStorageVersion !== 1) {
    const structures = await db.prepare(`SELECT 1 FROM ${table}
      WHERE ${owner} = ? AND ${activeIslandGuard} AND ${hasStoredStructures}`)
      .bind(player.id, player.id, island).first();
    if (structures) reject(409, 'Reload Rival Raiders before saving your stored buildings.', 'BUILDING_STORAGE_RELOAD');
  }
  if (village.wallStorageVersion !== 1) {
    const walls = await db.prepare(`SELECT 1 FROM ${table}
      WHERE ${owner} = ? AND ${activeIslandGuard} AND ${hasStoredWalls}`)
      .bind(player.id, player.id, island).first();
    if (walls) reject(409, 'Reload Rival Raiders before saving your stored walls.', 'WALL_STORAGE_RELOAD');
  }
  if (village.landscapeVersion !== 1) {
    const landscape = await db.prepare(`SELECT 1 FROM ${table}
      WHERE ${owner} = ? AND ${activeIslandGuard} AND ${hasNewLandscape}`)
      .bind(player.id, player.id, island).first();
    if (landscape) reject(409, 'Reload Rival Raiders to save without losing your new scenery.', 'LANDSCAPE_RELOAD');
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
  const offered = JSON.parse(offer.rewards), items = Object.entries(offered);
  const village = JSON.parse(current.village), now = Date.now();
  let reward;
  if (items.length === 1 && typeof offered.boost === 'string' && Object.hasOwn(rewardBoostDurations, offered.boost)) {
    const boost = offered.boost;
    if (Number.isSafeInteger(village.rewardBoosts?.[boost]) && village.rewardBoosts[boost] > now) {
      reject(409, 'That boost is already active. Redeem the code after it ends.', 'BOOST_ALREADY_ACTIVE');
    }
    const endsAt = now + rewardBoostDurations[boost];
    village.rewardBoosts = { ...village.rewardBoosts, [boost]: endsAt };
    reward = { boost, endsAt };
  } else {
    if (!items.length || items.some(([key, amount]) => !rewardResources.has(key) || !Number.isSafeInteger(amount) || amount <= 0)) {
      reject(503, 'This reward is temporarily unavailable.');
    }
    const multiplier = Number.isSafeInteger(village.rewardBoosts?.resources) && village.rewardBoosts.resources > now ? 2 : 1;
    reward = Object.fromEntries(items.map(([key, amount]) => [key, amount * multiplier]));
    for (const [key, amount] of Object.entries(reward)) village.res[key] += amount;
  }
  delete village.cloudWrite;
  if (!validVillage(village)) reject(422, 'This reward cannot be added to your current balance.');

  // The claim and balance update commit together. The same code cannot grant twice.
  const [, updated] = await db.batch([
    db.prepare(`INSERT INTO reward_code_claims (player_id, code, request_id, rewards)
      SELECT p.id, c.code, ?, ? FROM players p CROSS JOIN reward_codes c
      WHERE p.id = ? AND p.revision = ? AND p.active_island = 'survival'
        AND c.code = ? AND c.rewards = ? AND (c.expires_at IS NULL OR c.expires_at > ?)
        AND EXISTS (${activePlaySession}) ON CONFLICT(player_id, code) DO NOTHING`)
      .bind(requestId, JSON.stringify(reward), player.id, revision, code, offer.rewards, Date.now(), ...playBinding(player)),
    db.prepare(`UPDATE players SET village = ?, revision = revision + 1
      WHERE id = ? AND changes() = 1 RETURNING id, friend_code, revision, village`)
      .bind(JSON.stringify(village), player.id),
  ]);
  const saved = updated.results[0];
  if (saved) return json({ ...session(saved), island: 'survival', reward });
  await requireCurrentPlay(db, player);
  return await rewardCodeReceipt(db, player, code, requestId) || stale();
}

async function ownerGiftAvailability(db, player) {
  const gift = await db.prepare(`SELECT 1 FROM owner_blueprint_gift g
    JOIN players p ON p.id = g.player_id
    WHERE g.player_id = ? AND g.request_id IS NULL AND p.active_island = 'survival'
      AND EXISTS (${activePlaySession})`).bind(player.id, ...playBinding(player)).first();
  if (!gift) await requireCurrentPlay(db, player);
  return json({ available: Boolean(gift) });
}

async function claimOwnerGift(db, player, request) {
  requirePlayHeader(request, player);
  if (player.active_island !== 'survival') reject(403, 'Switch to Survival to claim this gift.');
  const { requestId, revision } = await readJson(request);
  if (typeof requestId !== 'string' || !uuid.test(requestId)) reject(400, 'Invalid gift request.');
  const giftRecord = db.prepare('SELECT request_id FROM owner_blueprint_gift WHERE player_id = ?').bind(player.id);
  const reward = { item: 'blueprint', amount: 1 };
  const receipt = async gift => {
    if (gift.request_id !== requestId) reject(409, 'This gift has already been claimed.', 'GIFT_ALREADY_OPENED');
    const current = await (await activeIsland(db, player)).json();
    if (current.island !== 'survival') reject(403, 'Switch to Survival to claim this gift.');
    return json({ ...current, reward, replayed: true });
  };
  const [gift, current] = await Promise.all([giftRecord.first(), readPlayer(db, player.id)]);
  if (!gift) reject(404, 'That gift is unavailable.');
  if (gift.request_id !== null) return receipt(gift);
  if (current.revision !== revision) return stale();

  const village = JSON.parse(current.village);
  const record = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const market = record(village.marketItems);
  const stock = record(market.stock);
  const held = Number.isSafeInteger(stock.blueprint) ? Math.max(0, Math.min(stock.blueprint, 5)) : 0;
  village.marketItems = { bought: {}, day: 0, attackUntil: 0, ...market,
    stock: { ...stock, blueprint: held + reward.amount } };
  // Make sure queued saves with the pre-claim cloudWrite do not overwrite the gift.
  delete village.cloudWrite;
  if (!validVillage(village)) reject(422, 'This gift cannot be added to your current inventory.');

  const [, updated] = await db.batch([
    db.prepare(`UPDATE owner_blueprint_gift SET request_id = ?
      WHERE player_id = ? AND request_id IS NULL AND EXISTS (
        SELECT 1 FROM players WHERE id = ? AND revision = ? AND active_island = 'survival'
      ) AND EXISTS (${activePlaySession})`)
      .bind(requestId, player.id, player.id, revision, ...playBinding(player)),
    db.prepare(`UPDATE players SET village = ?, revision = revision + 1
      WHERE id = ? AND changes() = 1 RETURNING id, friend_code, revision, village`)
      .bind(JSON.stringify(village), player.id),
  ]);
  if (updated.results[0]) return json({ ...session(updated.results[0]), island: 'survival', playSession: player.play_session, reward });
  await requireCurrentPlay(db, player);
  const latest = await giftRecord.first();
  return latest?.request_id != null ? receipt(latest) : stale();
}


const ownFriends = `WITH own_friends AS (
  SELECT *, CASE WHEN first_id = ?1 THEN second_id ELSE first_id END AS friend_id
  FROM friendships WHERE first_id = ?1 OR second_id = ?1
)`;
const incomingFriendRequest = 'f.accepted = 0 AND f.requested_by <> ?1';
const friendNoticeColumns = `CASE WHEN ${incomingFriendRequest} THEN f.request_notice END AS request_notice,
  CASE WHEN f.accepted = 1 THEN (
    SELECT COUNT(*) FROM friend_messages m WHERE m.first_id = f.first_id AND m.second_id = f.second_id
      AND m.sender_id = f.friend_id AND m.id > coalesce(r.last_read_id, 0)
  ) ELSE 0 END AS unread_count`;
const friendReadsJoin = `LEFT JOIN friend_chat_reads r ON r.first_id = f.first_id
  AND r.second_id = f.second_id AND r.reader_id = ?1`;

async function listFriends(db, player) {
  const { results } = await db.prepare(`${ownFriends}
    SELECT p.id, p.name, p.hq, json_extract(p.village, '$.buildingProgressionRevision') AS revision,
    json_extract(p.village, '$.playerXp') AS xp, f.requested_by, f.accepted,
    pf.username, pf.avatar_version, pf.avatar_preset, pf.character_portrait, ${friendNoticeColumns},
    EXISTS (SELECT 1 FROM friend_gifts g WHERE f.accepted = 1 AND g.sender_id = ?1
      AND g.recipient_id = p.id AND g.gift_day = ?2) AS gift_sent,
    EXISTS (SELECT 1 FROM friend_gifts g WHERE f.accepted = 1 AND g.sender_id = ?1
      AND g.recipient_id = p.id AND g.opened_at IS NULL) AS gift_pending
    FROM own_friends f JOIN players p ON p.id = f.friend_id
    LEFT JOIN player_profiles pf ON pf.player_id = p.id
    ${friendReadsJoin}
    ORDER BY (${incomingFriendRequest}) DESC, f.accepted, p.name COLLATE NOCASE LIMIT 200`)
    .bind(player.id, giftDay(Date.now())).all();
  return json({ friends: results.map(friend => ({
    id: friend.id, ...publicVillage(friend),
    profile: friend.username ? publicProfile(friend) : null, status: friendshipStatus(friend, player.id),
    unread: friend.unread_count > 0, unreadCount: friend.unread_count, requestNotice: friend.request_notice,
    ...(friend.accepted ? { giftSentToday: Boolean(friend.gift_sent), giftPending: Boolean(friend.gift_pending) } : {}),
  })) });
}

async function friendNotifications(db, player) {
  const [{ results }, inbox] = await db.batch([
    db.prepare(`${ownFriends}
    SELECT * FROM (SELECT f.friend_id, ${friendNoticeColumns} FROM own_friends f ${friendReadsJoin})
    WHERE unread_count > 0 OR request_notice IS NOT NULL`).bind(player.id),
    db.prepare('SELECT count(*) AS gifts FROM friend_gifts WHERE recipient_id = ? AND opened_at IS NULL').bind(player.id),
  ]);
  const messages = {};
  let requests = 0;
  for (const row of results) {
    if (row.request_notice !== null) requests++;
    if (row.unread_count) messages[row.friend_id] = row.unread_count;
  }
  return json({ requests, messages, gifts: inbox.results[0].gifts });
}

async function markFriendRequestsSeen(db, player, request) {
  const { requests } = await readJson(request);
  if (!requests || typeof requests !== 'object' || Array.isArray(requests)) reject(400, 'Invalid friend requests.');
  const notices = Object.entries(requests);
  if (!notices.length || notices.length > 200 || notices.some(([id, notice]) =>
    !uuid.test(id) || typeof notice !== 'string' || (notice !== 'existing' && !uuid.test(notice)))) {
    reject(400, 'Invalid friend requests.');
  }
  const saved = await db.prepare(`UPDATE friendships SET request_notice = NULL
    WHERE (first_id = ?1 OR second_id = ?1) AND accepted = 0 AND requested_by <> ?1
      AND request_notice = json_extract(?, '$."' || requested_by || '"') AND EXISTS (${activePlaySession})`)
    .bind(player.id, JSON.stringify(requests), ...playBinding(player)).run();
  if (!saved.meta.changes) await requireCurrentPlay(db, player);
  return json({ ok: true });
}

function friendshipStatus(row, playerId) {
  return row.accepted ? 'accepted' : !row.requested_by ? null : row.requested_by === playerId ? 'sent' : 'received';
}

function publicProfile(row) {
  const preset = row.character_portrait ?? row.avatar_preset;
  return {
    id: row.id, username: row.username, avatarPreset: preset && !raiderAvatarPresets.has(preset) ? 'rook' : preset,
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
    pf.username, pf.avatar_version, pf.avatar_preset, pf.character_portrait, f.requested_by, f.accepted,
    EXISTS (SELECT 1 FROM friend_gifts WHERE sender_id = ?1 AND recipient_id = p.id AND gift_day = ?2) AS gift_sent,
    EXISTS (SELECT 1 FROM friend_gifts WHERE sender_id = ?1 AND recipient_id = p.id AND opened_at IS NULL) AS gift_pending
    FROM players p LEFT JOIN player_profiles pf ON pf.player_id = p.id
    LEFT JOIN friendships f ON f.first_id = min(p.id, ?) AND f.second_id = max(p.id, ?)
    WHERE p.id = ?`).bind(viewer, giftDay(Date.now()), viewer, viewer, id).first();
  const status = row ? friendshipStatus(row, viewer) : null;
  if (!row || !row.username && !status) reject(404, 'That player has no profile yet.');
  return json({ profile: row.username ? publicProfile(row) : null, village: { ...publicVillage(row), buildings: row.buildings },
    status, ...(status === 'accepted' ? { giftSentToday: Boolean(row.gift_sent), giftPending: Boolean(row.gift_pending) } : {}) });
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
  await db.prepare(`INSERT INTO friendships (first_id, second_id, requested_by, request_notice)
    VALUES (?, ?, ?, ?) ON CONFLICT(first_id, second_id) DO NOTHING`)
    .bind(...sortedPair(player.id, friend.id), player.id, crypto.randomUUID()).run();
  return json({ ok: true });
}

async function acceptFriend(db, player, friend) {
  const result = await db.prepare(`UPDATE friendships SET accepted = 1, request_notice = NULL
    WHERE first_id = ? AND second_id = ? AND requested_by = ?`)
    .bind(...sortedPair(player.id, friend), friend).run();
  if (!result.meta.changes) reject(404, 'This friend request is no longer available.');
  return json({ ok: true });
}
async function declineFriend(db, player, friend) {
  const result = await db.prepare(`DELETE FROM friendships WHERE first_id = ? AND second_id = ?
    AND accepted = 0 AND requested_by = ? AND EXISTS (${activePlaySession})`)
    .bind(...sortedPair(player.id, friend), friend, ...playBinding(player)).run();
  if (!result.meta.changes) {
    await requireCurrentPlay(db, player);
    reject(404, 'This friend request is no longer available.');
  }
  return json({ ok: true });
}
async function removeFriend(db, player, friend) {
  await db.prepare('DELETE FROM friendships WHERE first_id = ? AND second_id = ?')
    .bind(...sortedPair(player.id, friend)).run();
  return json({ ok: true });
}
const acceptedFriendship = 'SELECT 1 FROM friendships WHERE first_id = ? AND second_id = ? AND accepted = 1';
async function requireFriend(db, playerId, friend) {
  const accepted = await db.prepare(acceptedFriendship).bind(...sortedPair(playerId, friend)).first();
  if (!accepted) reject(404, 'Accept the friend request before visiting this village.');
}

const giftDay = now => Math.floor(now / 86_400_000);

async function sendFriendGift(db, player, friend) {
  const now = Date.now(), day = giftDay(now), pair = sortedPair(player.id, friend);
  const result = await db.prepare(`INSERT INTO friend_gifts (id, sender_id, recipient_id, gift_day, sent_at)
    SELECT ?, ?, ?, ?, ? WHERE EXISTS (${acceptedFriendship}) AND EXISTS (${activePlaySession})
      AND NOT EXISTS (SELECT 1 FROM friend_gifts WHERE sender_id = ? AND recipient_id = ? AND opened_at IS NULL)
    ON CONFLICT(sender_id, recipient_id, gift_day) DO NOTHING`)
    .bind(crypto.randomUUID(), player.id, friend, day, now, ...pair, ...playBinding(player), player.id, friend).run();
  if (result.meta.changes) return json({ sent: true });
  await requireCurrentPlay(db, player);
  if (!await db.prepare(acceptedFriendship).bind(...pair).first()) reject(403, 'You can only send gifts to friends.');
  const pending = await db.prepare("SELECT 1 FROM friend_gifts WHERE sender_id = ? AND recipient_id = ? AND opened_at IS NULL")
    .bind(player.id, friend).first();
  return json({ sent: false, pending: Boolean(pending) });
}

async function friendGiftInbox(db, player) {
  const { results } = await db.prepare(`SELECT g.id, g.sent_at AS sentAt, p.name, pf.username
    FROM friend_gifts g JOIN players p ON p.id = g.sender_id
    LEFT JOIN player_profiles pf ON pf.player_id = p.id
    WHERE g.recipient_id = ? AND g.opened_at IS NULL ORDER BY g.sent_at, g.id LIMIT 100`).bind(player.id).all();
  return json({ gifts: results });
}

async function giftContents(id, village, now) {
  const seed = await digest(id);
  const roll = Array.from({ length: 6 }, (_, i) => parseInt(seed.slice(i * 2, i * 2 + 2), 16) / 256);
  return friendGiftLoot(village, playerLevelFromXp(village.playerXp), roll, now);
}

async function previewFriendGift(db, player, id) {
  if (player.active_island !== 'survival') reject(403, 'Switch to Survival to open gifts.');
  const [gift, current] = await Promise.all([
    db.prepare('SELECT opened_at FROM friend_gifts WHERE id = ? AND recipient_id = ?').bind(id, player.id).first(),
    readPlayer(db, player.id),
  ]);
  if (!gift) reject(404, 'That gift is unavailable.');
  if (gift.opened_at !== null) reject(409, 'This gift has already been claimed.', 'GIFT_ALREADY_OPENED');
  const { reward } = await giftContents(id, JSON.parse(current.village), Date.now());
  return json({ reward });
}

async function openFriendGift(db, player, id, request) {
  requirePlayHeader(request, player);
  if (player.active_island !== 'survival') reject(403, 'Switch to Survival to open gifts.');
  const { requestId, revision, expectedReward } = await readJson(request);
  if (typeof requestId !== 'string' || !uuid.test(requestId)) reject(400, 'Invalid gift request.');
  const giftRecord = db.prepare('SELECT opened_at, request_id, rewards FROM friend_gifts WHERE id = ? AND recipient_id = ?')
    .bind(id, player.id);
  const receipt = async gift => {
    if (gift.request_id !== requestId) reject(409, 'This gift has already been opened.', 'GIFT_ALREADY_OPENED');
    const current = await (await activeIsland(db, player)).json();
    if (current.island !== 'survival') reject(403, 'Switch to Survival to open gifts.');
    return json({ ...current, reward: JSON.parse(gift.rewards), replayed: true });
  };
  const [gift, current] = await Promise.all([giftRecord.first(), readPlayer(db, player.id)]);
  if (!gift) reject(404, 'That gift is unavailable.');
  if (gift.opened_at !== null) return receipt(gift);
  if (current.revision !== revision) return stale();

  const village = JSON.parse(current.village), now = Date.now();
  const { reward, fits } = await giftContents(id, village, now);
  const items = Object.entries(reward);
  if (expectedReward !== undefined && (!expectedReward || Object.keys(expectedReward).length !== items.length ||
    items.some(([key, amount]) => expectedReward[key] !== amount))) {
    reject(409, 'Your gift contents changed with your island progress.', 'GIFT_REWARD_CHANGED');
  }
  if (!fits) reject(422, 'Make room in storage to claim this gift.', 'GIFT_STORAGE_FULL');
  for (const [key, amount] of Object.entries(reward)) village.res[key] += amount;
  delete village.cloudWrite;
  if (!validVillage(village)) reject(422, 'This gift cannot be added to your current balance.');

  const [, updated] = await db.batch([
    db.prepare(`UPDATE friend_gifts SET opened_at = ?, request_id = ?, rewards = ?
      WHERE id = ? AND recipient_id = ? AND opened_at IS NULL AND EXISTS (
        SELECT 1 FROM players WHERE id = ? AND revision = ? AND active_island = 'survival'
      ) AND EXISTS (${activePlaySession})`)
      .bind(now, requestId, JSON.stringify(reward), id, player.id, player.id, revision, ...playBinding(player)),
    db.prepare(`UPDATE players SET village = ?, revision = revision + 1
      WHERE id = ? AND changes() = 1 RETURNING id, friend_code, revision, village`)
      .bind(JSON.stringify(village), player.id),
  ]);
  if (updated.results[0]) return json({ ...session(updated.results[0]), island: 'survival', reward });
  await requireCurrentPlay(db, player);
  const latest = await giftRecord.first();
  return latest?.opened_at != null ? receipt(latest) : stale();
}

const friendChatAccess = 'You can message accepted friends.';
async function friendChat(db, player, friend, cursor) {
  const after = chatCursor(cursor), pair = sortedPair(player.id, friend);
  const [membership, messages] = await db.batch([
    db.prepare(acceptedFriendship).bind(...pair),
    db.prepare(`SELECT m.id, m.sender_id AS senderId, p.username, m.body, m.created_at AS createdAt,
      m.replay_token IS NOT NULL AS replay
      FROM friend_messages m JOIN player_profiles p ON p.player_id = m.sender_id
      WHERE m.first_id = ? AND m.second_id = ? AND m.id > ? AND EXISTS (${acceptedFriendship})
      ORDER BY m.id ${after ? 'ASC' : 'DESC'} LIMIT 60`).bind(...pair, after, ...pair),
  ]);
  return chatHistory(after, membership, messages, friendChatAccess);
}

async function sendFriendMessage(db, player, friend, request) {
  const { body, requestId } = await readChatMessage(request);
  const pair = sortedPair(player.id, friend);
  const result = await db.batch([
    db.prepare(`INSERT INTO friend_messages (first_id, second_id, sender_id, request_id, body, created_at)
      SELECT ?, ?, ?, ?, ?, ? WHERE EXISTS (${acceptedFriendship}) AND EXISTS (${activePlaySession})
      ON CONFLICT(first_id, second_id, sender_id, request_id) DO NOTHING`)
      .bind(...pair, player.id, requestId, body, Date.now(), ...pair, ...playBinding(player)),
    db.prepare(`SELECT id, body FROM friend_messages WHERE first_id = ? AND second_id = ? AND sender_id = ? AND request_id = ?
      AND EXISTS (${acceptedFriendship})`).bind(...pair, player.id, requestId, ...pair),
  ]);
  return chatReceipt(db, player, body, result, friendChatAccess);
}

async function markFriendChatRead(db, player, friend, request) {
  const { messageId } = await readJson(request);
  if (!Number.isSafeInteger(messageId) || messageId < 1) reject(400, 'Invalid message cursor.');
  const pair = sortedPair(player.id, friend);
  const result = await db.prepare(`INSERT INTO friend_chat_reads (first_id, second_id, reader_id, last_read_id)
    SELECT m.first_id, m.second_id, ?, m.id FROM friend_messages m
    WHERE m.id = ? AND m.first_id = ? AND m.second_id = ? AND m.sender_id = ?
      AND EXISTS (${acceptedFriendship}) AND EXISTS (${activePlaySession})
    ON CONFLICT(first_id, second_id, reader_id) DO UPDATE SET last_read_id = max(last_read_id, excluded.last_read_id)`)
    .bind(player.id, messageId, ...pair, friend, ...pair, ...playBinding(player)).run();
  if (!result.meta.changes) {
    await requireCurrentPlay(db, player);
    if (!await db.prepare(acceptedFriendship).bind(...pair).first()) reject(403, friendChatAccess);
    reject(404, 'That message is unavailable.');
  }
  return json({ ok: true });
}
// A visit is always read-only, even when today's chart rival is also a friend.
async function viewBase(db, player, friend, includeScene) {
  await requireFriend(db, player.id, friend);
  const defender = await readPlayer(db, friend);
  if (!defender) reject(404, 'This village is unavailable.');
  const village = JSON.parse(defender.village);
  return json({ name: defender.name, base: scout(village, Date.now()), mode: 'practice', cost: 0,
    ...(includeScene ? { scene: scoutScene(village) } : {}) });
}

const dayMs = 86_400_000;
const raidRound = now => Math.floor((now - 8 * 3_600_000) / dayMs);
const roundStart = round => round * dayMs + 8 * 3_600_000;
const unbrokenRival = `NOT EXISTS (SELECT 1 FROM raids win
  WHERE win.attacker_id = m.attacker_id AND win.created_at >= m.round * ${dayMs} + ${8 * 3_600_000}
    AND json_type(win.result, '$.rivalReturnsAt') = 'integer')`;
const assignedRival = `SELECT 1 FROM player_raid_matches m
  WHERE (m.round = ? OR m.slot_id IS NOT NULL) AND m.attacker_id = ? AND m.defender_id = ? AND ${unbrokenRival}`;
const rivalReturnDelay = () => dayMs + crypto.getRandomValues(new Uint32Array(1))[0] % dayMs;
const rivalPlaying = activePlayerPresence('p.id');

async function lookupRival(db, player, now) {
  const round = raidRound(now);
  // An interrupted crossing retains its original target across the daily
  // reset. Show just the receipt ID here, and load its mission when scouting.
  const row = await db.prepare(`WITH target AS (
      SELECT defender_id, request_id, created_at, json_extract(result, '$.slotId') AS slot_id, NULL AS match_round FROM raids
        WHERE attacker_id = ? AND created_at > ?
          AND json_extract(result, '$.mode') = 'chart' AND json_extract(result, '$.phase') = 'departed'
      UNION ALL
      SELECT defender_id, NULL, NULL, slot_id, m.round FROM player_raid_matches m
        WHERE (m.round = ? OR m.slot_id IS NOT NULL) AND attacker_id = ? AND ${unbrokenRival}
      ORDER BY created_at DESC, match_round DESC LIMIT 1
    )
    SELECT p.id, p.name, p.hq, json_extract(p.village, '$.playerXp') AS xp, pf.username, pf.avatar_version, pf.avatar_preset, pf.character_portrait,
      ${rivalPlaying} AS playing,
      p.active_island AS island, m.request_id, m.created_at, m.slot_id,
      EXISTS (SELECT 1 FROM raids WHERE defender_id = p.id AND created_at > ?
        AND json_extract(result, '$.mode') = 'chart' AND json_extract(result, '$.phase') = 'departed') AS busy
    FROM target m JOIN players p ON p.id = m.defender_id
    JOIN player_profiles pf ON pf.player_id = p.id`)
    .bind(player.id, now - cooldownMs, round, player.id, ...presenceBindings(now), now - cooldownMs).first();
  if (!row) return null;
  return { ...publicProfile(row), name: row.name, tier: row.hq, playerLevel: playerLevelFromXp(row.xp),
    ...(row.slot_id ? { slotId: row.slot_id } : {}),
    ...(row.request_id ? { pending: { id: row.request_id, expiresAt: row.created_at + cooldownMs } } : {}),
    playing: Boolean(row.playing) || row.island !== 'survival', busy: Boolean(row.busy) && !row.request_id };
}

async function chartOpponent(db, player) {
  if (player.active_island !== 'survival') return json({ opponent: null });
  const now = Date.now(), round = raidRound(now);
  let opponent = await lookupRival(db, player, now);
  let returning = null;
  if (!opponent) {
    returning = await db.prepare(`SELECT json_extract(result, '$.rivalReturnsAt') AS ready,
      json_extract(result, '$.slotId') AS previous_slot FROM raids
      WHERE attacker_id = ? AND json_type(result, '$.rivalReturnsAt') = 'integer'
      ORDER BY created_at DESC LIMIT 1`).bind(player.id).first();
    if (returning?.ready > now) return json({ opponent: null, returning: true, refreshAt: returning.ready });
    // Assign on demand so a new player can join after the day's first visit.
    // The two unique constraints arbitrate simultaneous requests. Friendship
    // and client-supplied target IDs have no effect on matchmaking.
    await db.batch([
      db.prepare(`DELETE FROM player_raid_matches AS m WHERE round < ? AND (slot_id IS NULL OR NOT (${unbrokenRival}))`).bind(round - 1),
      db.prepare(`INSERT OR IGNORE INTO player_raid_matches (round, attacker_id, defender_id, slot_id)
        WITH slot AS (SELECT camp.key AS id FROM players owner, json_each(owner.village, '$.archipelago.camps') camp
          WHERE owner.id = ? AND json_extract(camp.value, '$.owned') = 1
          ORDER BY camp.key IS ?, random() LIMIT 1)
        SELECT ?, a.id, p.id, CASE WHEN ? = 1 THEN (SELECT id FROM slot) ELSE NULL END
        FROM players a JOIN players p ON p.id <> a.id
        JOIN player_profiles pf ON pf.player_id = p.id
        WHERE a.id = ? AND a.active_island = 'survival' AND p.active_island = 'survival'
          AND p.hq BETWEEN a.hq - 2 AND a.hq + 2 AND (p.hq = 1) = (a.hq = 1)
          AND EXISTS (SELECT 1 FROM google_sessions s WHERE s.player_id = p.id AND s.expires_at > ? AND s.play_seen_at >= ?)
          AND NOT EXISTS (SELECT 1 FROM player_raid_matches WHERE round = ? AND defender_id = p.id)
          AND EXISTS (${activePlaySession}) AND (? = 0 OR EXISTS (SELECT 1 FROM slot))
        ORDER BY ${rivalPlaying}, abs(p.hq - a.hq), random() LIMIT 1`)
        .bind(player.id, returning?.previous_slot ?? null, round, Number(!!returning), player.id, now,
          now - 7 * dayMs, round, ...playBinding(player), Number(!!returning), ...presenceBindings(now)),
    ]);
    opponent = await lookupRival(db, player, now);
  }
  return json({ opponent, ...(!opponent && returning ? { returning: true } : {}),
    refreshAt: opponent?.pending?.expiresAt ?? roundStart(round + 1) });
}

async function requireRival(db, player, defenderId, now) {
  if (player.active_island !== 'survival') reject(403, 'Switch to Survival to scout rival players.');
  const opponent = await lookupRival(db, player, now);
  if (opponent?.id !== defenderId) reject(404, 'This player is no longer on your map.');
  return opponent;
}
const raidChart = (player, defenderId, now, base) =>
  digest(JSON.stringify(['chart', raidRound(now), player.id, defenderId, base], (key, value) => key === 'progress' ? undefined : value));

async function scoutRival(db, player, defenderId) {
  const now = Date.now(), opponent = await requireRival(db, player, defenderId, now);
  const [attacker, defender] = await Promise.all([readPlayer(db, player.id), readPlayer(db, defenderId)]);
  if (!defender) reject(404, 'This village is unavailable.');
  const village = JSON.parse(defender.village), base = scout(village, now, { raidUpgrades: true }), cost = raidCost(base.hqProgress);
  if (opponent.pending) {
    const receipt = await raidReceipt(db, player.id, defenderId, opponent.pending.id);
    if (receipt?.parsed.phase !== 'departed') reject(412, 'This raid has already finished. Check your Activity Log.');
    const { mission, cost: paid, name } = receipt.parsed;
    const loot = playerRaidPayoutPreview(JSON.parse(attacker.village), village, 0, now, receipt.parsed);
    return json({ ...opponent, mode: 'chart', name, base, cost: paid, loot, scene: scoutScene(village),
      pending: { ...opponent.pending, mission }, refreshAt: opponent.pending.expiresAt });
  }
  return json({ ...opponent, mode: 'chart', name: defender.name, base, cost, scene: scoutScene(village),
    chart: await raidChart(player, defenderId, now, base), refreshAt: roundStart(raidRound(now) + 1),
    loot: playerRaidPayoutPreview(JSON.parse(attacker.village), village, cost, now) });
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
  const { id, revision, chart } = await readJson(request);
  if (typeof id !== 'string' || !uuid.test(id)) reject(400, 'Invalid raid request.');
  const previous = await raidReceipt(db, player.id, defenderId, id);
  if (previous && previous.parsed.mode !== 'chart') reject(409, 'This is not a map raid.');
  if (previous && Date.now() - previous.created_at > cooldownMs) reject(412, 'This raid has expired.');
  if (previous?.parsed.phase === 'departed') return json({
    ...session(await readPlayer(db, player.id)), mission: previous.parsed.mission,
  });
  if (previous) reject(409, 'This raid has already finished.');
  const now = Date.now(), round = raidRound(now);
  const opponent = await requireRival(db, player, defenderId, now);
  if (opponent.pending && opponent.pending.id !== id) reject(429, 'Resume your existing raid on the map.', 'RAID_COOLDOWN');
  const [attacker, defender] = await Promise.all([readPlayer(db, player.id), readPlayer(db, defenderId)]);
  const retry = async () => {
    await requireCurrentPlay(db, player);
    const found = await raidReceipt(db, player.id, defenderId, id);
    if (found?.parsed.phase === 'departed') return json({
      ...session(await readPlayer(db, player.id)), mission: found.parsed.mission,
    });
    reject(412, 'A village or recent raid changed. Scout the island again.');
  };
  if (attacker.revision !== revision) return retry();
  const defendSave = defender && JSON.parse(defender.village), base = defendSave && scout(defendSave, now, { raidUpgrades: true });
  if (!base || chart !== await raidChart(player, defenderId, now, base))
    reject(412, 'The rival island changed. Scout again before attacking.');
  if (opponent.playing) reject(409, 'This player is online. Scout again later.', 'RIVAL_PLAYING');
  if (opponent.busy) reject(409, 'Another raid is in progress on this island.', 'RIVAL_BUSY');
  const attackSave = JSON.parse(attacker.village);
  const departure = prepareRaid(attackSave, base, now, { island: true });
  if (departure.error) reject(422, departure.error);
  departure.mission.scenery = islandScenery(defendSave);
  departure.lootCap = raidLootPreview(attackSave, defendSave, departure.cost, now, true);
  departure.mode = 'chart';
  departure.victoryBonus = true;
  departure.victoryTier = base.hqProgress;
  departure.victoryMultiplier = currentPlayerVictoryLootMultiplier;
  departure.name = defender.name;
  if (opponent.slotId) departure.slotId = opponent.slotId;
  attackSave.res.gold -= departure.cost;
  delete attackSave.cloudWrite;
  const batch = await db.batch([
    db.prepare(`INSERT INTO raids (attacker_id, defender_id, request_id, created_at, result)
      SELECT ?, ?, ?, ?, ?
      WHERE EXISTS (${assignedRival})
        AND EXISTS (SELECT 1 FROM players WHERE id = ? AND revision = ? AND active_island = 'survival')
        AND EXISTS (SELECT 1 FROM players p WHERE p.id = ? AND p.revision = ? AND p.active_island = 'survival' AND NOT ${rivalPlaying})
        AND EXISTS (${activePlaySession})
        AND NOT EXISTS (SELECT 1 FROM raids WHERE (attacker_id = ? OR defender_id = ?) AND created_at > ?
          AND json_extract(result, '$.mode') = 'chart' AND json_extract(result, '$.phase') = 'departed')
      ON CONFLICT(attacker_id, request_id) DO NOTHING`)
      .bind(attacker.id, defenderId, id, now, JSON.stringify({ ...departure, phase: 'departed' }), round, attacker.id, defenderId,
        attacker.id, attacker.revision, defenderId, defender.revision, ...presenceBindings(now), ...playBinding(player),
        attacker.id, defenderId, now - cooldownMs),
    db.prepare('UPDATE players SET village = ?, revision = revision + 1 WHERE id = ? AND revision = ? AND changes() = 1')
      .bind(JSON.stringify(attackSave), attacker.id, attacker.revision),
  ]);
  if (!batch[0].meta.changes) {
    // A defender can return after scouting or while the departure was being prepared.
    const latest = await lookupRival(db, player, Date.now());
    if (latest?.id === defenderId && latest.playing && !latest.pending)
      reject(409, 'This player is online. Scout again later.', 'RIVAL_PLAYING');
    if (latest?.id === defenderId && latest.busy)
      reject(409, 'Another raid is in progress on this island.', 'RIVAL_BUSY');
    return retry();
  }
  return json({ player: metadata({ ...attacker, revision: attacker.revision + 1 }), village: attackSave, mission: departure.mission });
}

async function raid(db, player, defenderId, request) {
  requirePlayHeader(request, player);
  if (player.active_island !== 'survival') reject(403, 'Switch to Survival to raid other players.');
  const { id, revision, orders: submitted, abandon } = await readJson(request);
  if (typeof id !== 'string' || !uuid.test(id)) reject(400, 'Invalid raid request.');
  const departure = await raidReceipt(db, player.id, defenderId, id);
  if (!departure || departure.parsed.mode !== 'chart') reject(422, 'Launch a map raid before submitting orders.');
  const receipt = async result => json({ ...session(await readPlayer(db, player.id)), result });
  const publicResult = ({ replay, ...result }) => result;
  if (departure.parsed.phase !== 'departed') return receipt(publicResult(departure.parsed));
  if (abandon === true && submitted === undefined) {
    // Leaving before the first order ends the crossing without a second debit,
    // a replay, or a false defence notice for the other player.
    const result = {mode:'chart',phase:'abandoned',won:false,reason:'retreat'};
    const change = await db.prepare(`UPDATE raids SET result = ?
      WHERE attacker_id = ? AND request_id = ? AND result = ? AND EXISTS (${activePlaySession})`)
      .bind(JSON.stringify(result), player.id, id, departure.result, ...playBinding(player)).run();
    if (change.meta.changes) return receipt(result);
    await requireCurrentPlay(db, player);
    const current = await raidReceipt(db, player.id, defenderId, id);
    if (current && current.parsed.phase !== 'departed') return receipt(publicResult(current.parsed));
    reject(503, 'The previous raid could not be closed. Try again.');
  }
  const now = Date.now();
  if (now - departure.created_at > cooldownMs) reject(412, 'This raid has expired.');
  const [attacker, defender] = await Promise.all([readPlayer(db, player.id), readPlayer(db, defenderId)]);
  if (!defender) reject(404, 'This village is unavailable.');
  const retry = async () => {
    await requireCurrentPlay(db, player);
    const current = await raidReceipt(db, player.id, defenderId, id);
    if (current && current.parsed.phase !== 'departed') return receipt(publicResult(current.parsed));
    reject(503, 'A village changed while the raid was being saved. Try saving again.');
  };
  if (attacker.revision !== revision) return retry();
  const attackSave = JSON.parse(attacker.village), defendSave = JSON.parse(defender.village);
  if (!Array.isArray(submitted) || !submitted.length || submitted.length > 96)
    reject(422, 'Invalid raid orders.');
  // Persist only inputs consumed by the simulator, never client metadata or a proposed result.
  const orders = submitted.map(order => {
    if (!order || !Number.isInteger(order.tick)) reject(422, 'Invalid raid order.');
    const { tick, kind, berth, lane, target, ability, x, y } = order;
    if (kind === 'retreat') return { tick, kind };
    if (kind === 'deploy' && [berth, lane].every(Number.isInteger) &&
        [x, y].every(value => value === undefined || Number.isInteger(value))) return { tick, kind, berth, lane, x, y };
    if (kind === 'support' && typeof ability === 'string' && Number.isInteger(x) && Number.isInteger(y) &&
        (target === undefined || Number.isInteger(target))) return { tick, kind, target, ability, x, y };
    reject(422, 'Invalid raid order.');
  });
  const result = settleRaid(attackSave, defendSave, now, departure.parsed, orders);
  if (result.error) reject(422, result.error);
  const mission = departure.parsed.mission;
  const replay = {
    site: { id: 'rival-' + defenderId, kind: 'rival', name: departure.parsed.name,
      seed: mission.shoreSeed, tier: mission.buildings.find(building => building.type === 'hq')?.l ?? 1 },
    mission, orders,
  };
  result.mode = 'chart';
  if (result.won) {
    result.rivalReturnsAt = now + rivalReturnDelay();
    if (departure.parsed.slotId) result.slotId = departure.parsed.slotId;
  }
  delete attackSave.cloudWrite;
  delete defendSave.cloudWrite;
  const settlementGuard = `attacker_id = ? AND request_id = ? AND result = ?
      AND EXISTS (SELECT 1 FROM players WHERE id = ? AND revision = ? AND active_island = 'survival')
      AND EXISTS (SELECT 1 FROM players WHERE id = ? AND revision = ?)
      AND EXISTS (${activePlaySession})`;
  const settlementBindings = [attacker.id, id, departure.result, attacker.id, attacker.revision,
    defenderId, defender.revision, ...playBinding(player)];
  const batch = [
    db.prepare(`UPDATE raids SET result = ? WHERE ${settlementGuard}`).bind(JSON.stringify({ ...result, replay }), ...settlementBindings),
    db.prepare('UPDATE players SET village = ?, revision = revision + 1 WHERE id = ? AND revision = ? AND changes() = 1')
      .bind(JSON.stringify(attackSave), attacker.id, attacker.revision),
    db.prepare(`UPDATE players SET last_defense_id = (SELECT rowid FROM raids WHERE attacker_id = ? AND request_id = ?),
        village = COALESCE(?, village), revision = revision + ?
      WHERE id = ? AND revision = ? AND changes() = 1`)
      .bind(attacker.id, id, Object.keys(result.loot).length ? JSON.stringify(defendSave) : null,
        Number(Object.keys(result.loot).length > 0), defenderId, defender.revision),
  ];
  // Use the same receipt guard before updating the raid so a retry cannot count another win.
  if (result.won) batch.unshift(db.prepare(`UPDATE clans SET raid_wins = raid_wins + 1
    WHERE id = (SELECT clan_id FROM clan_memberships WHERE player_id = ? AND joined_at <= ?)
    AND EXISTS (SELECT 1 FROM raids WHERE ${settlementGuard})`).bind(attacker.id, departure.created_at, ...settlementBindings));
  const results = await db.batch(batch);
  if (!results[result.won ? 1 : 0].meta.changes) return retry();
  return json({ player: metadata({ ...attacker, revision: attacker.revision + 1 }), village: attackSave, result });
}

async function raidLog(db, player) {
  const { results } = await db.prepare(`SELECT p.name, r.attacker_id, r.created_at,
      json_remove(r.result, '$.replay') AS result FROM raids r
    JOIN players p ON p.id = CASE WHEN r.attacker_id = ? THEN r.defender_id ELSE r.attacker_id END
    WHERE (r.attacker_id = ? OR r.defender_id = ?) AND json_extract(r.result, '$.phase') IS NULL
    ORDER BY r.created_at DESC LIMIT 12`).bind(player.id, player.id, player.id).all();
  return json({ raids: results.map(entry => ({
    name: entry.name, incoming: entry.attacker_id !== player.id, at: entry.created_at, ...JSON.parse(entry.result),
  })) });
}

async function raidActivity(db, player, defensesOnly=false) {
  const { results } = await db.prepare(`SELECT r.rowid AS id, p.name, pf.username, r.attacker_id, r.created_at,
      json_extract(r.result, '$.reason') AS reason, json_extract(r.result, '$.won') AS won,
      json_remove(r.result, '$.replay') AS detail,
      json_type(r.result, '$.replay') AS has_replay
    FROM raids r JOIN players p ON p.id = CASE WHEN r.attacker_id = ? THEN r.defender_id ELSE r.attacker_id END
    LEFT JOIN player_profiles pf ON pf.player_id = p.id
    WHERE ${defensesOnly ? 'r.defender_id = ?' : '(r.attacker_id = ? OR r.defender_id = ?)'} AND json_extract(r.result, '$.phase') IS NULL
    ORDER BY r.created_at DESC, r.rowid DESC LIMIT 24`).bind(...(defensesOnly?[player.id, player.id]:[player.id, player.id, player.id])).all();
  return json({ entries: results.map(entry => {
    const incoming = entry.attacker_id !== player.id;
    const { loot, bonusLoot, cost, xp, medals, casualties, summary } = JSON.parse(entry.detail);
    return { id: String(entry.id), at: entry.created_at, kind: 'battle', subject: entry.name,
      username: entry.username, loot, casualties, summary, ...(incoming ? {} : { cost, bonusLoot, xp, medals }),
      direction: incoming ? 'defense' : 'attack',
      outcome: incoming ? (entry.won ? 'lost' : 'defended') : entry.reason,
      replayAvailable: entry.has_replay === 'object' };
  }) });
}

async function raidRecording(db, player, id) {
  const row = await db.prepare(`SELECT json_extract(result, '$.replay') AS replay FROM raids
    WHERE rowid = ? AND (attacker_id = ? OR defender_id = ?) AND json_extract(result, '$.phase') IS NULL`)
    .bind(id, player.id, player.id).first();
  if (!row?.replay) reject(404, 'This battle replay is unavailable.');
  return JSON.parse(row.replay);
}

async function shareReplay(env, player, friend, request) {
  requirePlayHeader(request, player);
  await limit(env.FRIEND_ACTIONS, 'share-replay:' + player.id);
  const { id, remote, requestId } = await readJson(request) ?? {};
  if (typeof requestId !== 'string' || !uuid.test(requestId)) reject(400, 'Invalid message request.');
  const pair = sortedPair(player.id, friend);
  if (!await env.DB.prepare(acceptedFriendship).bind(...pair).first()) reject(403, friendChatAccess);
  if (typeof id !== 'string' || !/^[a-z0-9_-]{1,96}$/i.test(id) || typeof remote !== 'boolean')
    reject(400, 'Invalid recording.');
  const db = env.DB;
  let replay;
  if (remote) {
    if (!/^[1-9]\d{0,14}$/.test(id)) reject(400, 'Invalid raid.');
    replay = await raidRecording(db, player, Number(id));
  } else {
    const sql = player.active_island === 'creative' ?
      'SELECT village FROM creative_islands WHERE player_id = ?' : 'SELECT village FROM players WHERE id = ?';
    const village = JSON.parse(await db.prepare(sql).bind(player.id).first('village'));
    const log = village?.activityLog;
    if (Array.isArray(log)) replay = log.find(e => e?.kind === 'battle' && e.id === id)?.replay;
  }
  if (!replay?.site || !Array.isArray(replay.mission?.buildings) || !Array.isArray(replay.orders) ||
      !replay.orders.length || replay.orders.length > 96 || replay.mission.buildings.length > 1200)
    reject(404, 'This recording is unavailable.');
  // Snapshot only the recorded encounter. Never publish the save, player IDs or settlement.
  const { name, seed, tier, kind, resource, x, y } = replay.site;
  const { mission } = replay;
  if (typeof name !== 'string' || name.length > 80 || !Number.isFinite(seed) ||
      !Array.isArray(mission.squads) || mission.squads.length > 8 || mission.landings?.length !== 3 ||
      !mission.buildings.some(b => b?.type === 'hq')) reject(422, 'Invalid recording.');
  const orders = replay.orders.map(({ tick, kind, berth, lane, target, ability, x, y }) =>
    ({ tick, kind, berth, lane, target, ability, x, y }));
  const recording = JSON.stringify({ site: { id: 'shared', name, seed, tier, kind, resource, x, y },
    mission, orders });
  if (encoder.encode(recording).length > maximumRequestBytes) reject(413, 'Recording too large.');
  const now = Date.now(), source = 'chat:' + (remote ? 'raid' : player.active_island) + ':' + id;
  const body = name.trim() || 'Island battle';
  const [, , sent, receipt] = await db.batch([
    db.prepare('DELETE FROM shared_replays WHERE expires_at <= ?').bind(now),
    db.prepare(`INSERT INTO shared_replays(token,owner_id,source,recording,expires_at) VALUES(?,?,?,?,?)
      ON CONFLICT(owner_id,source) DO UPDATE SET expires_at=excluded.expires_at`)
      .bind(crypto.randomUUID(), player.id, source, recording, now + 30 * 86400000),
    db.prepare(`INSERT INTO friend_messages(first_id,second_id,sender_id,request_id,body,created_at,replay_token)
      SELECT ?,?,?,?,?,?,token FROM shared_replays WHERE owner_id=? AND source=?
      AND EXISTS (${acceptedFriendship}) AND EXISTS (${activePlaySession})
      ON CONFLICT(first_id,second_id,sender_id,request_id) DO NOTHING`)
      .bind(...pair, player.id, requestId, body, now, player.id, source, ...pair, ...playBinding(player)),
    db.prepare(`SELECT m.id, m.body, r.source FROM friend_messages m LEFT JOIN shared_replays r ON r.token=m.replay_token
      WHERE first_id=? AND second_id=? AND sender_id=? AND request_id=? AND EXISTS (${acceptedFriendship})`)
      .bind(...pair, player.id, requestId, ...pair),
  ]);
  if (receipt.results.length && receipt.results[0].source !== source) reject(409, 'That message request was already used.');
  return chatReceipt(db, player, body, [sent, receipt], friendChatAccess);
}

const clanMembership = 'SELECT 1 FROM clan_memberships WHERE clan_id = ? AND player_id = ?';
const clanLeadership = clanMembership + " AND role = 'leader'";
const clanSize = '(SELECT count(*) FROM clan_memberships WHERE clan_id = c.id)';
const clanColumns = `c.id, c.name, c.description, c.emblem, c.visibility, c.avatar_version AS avatarVersion,
  c.member_limit AS memberLimit, ${clanSize} AS memberCount, 1 + c.raid_wins / ${clanWinsPerLevel} AS level`;
const newClanCode = () => Array.from(crypto.getRandomValues(new Uint8Array(clanJoinCodeLength)),
  byte => clanJoinCodeAlphabet[byte % clanJoinCodeAlphabet.length]).join('');

function clanUnlockTime(village) {
  const hq = village.buildings.find(b => b.type === 'hq');
  if (headquartersProgressAt(village, hq, Date.now()) >= clanUnlockHeadquarters) return 0;
  const endsAt = hq.buildEndsAt;
  return endsAt && headquartersProgressAt(village, hq, endsAt) >= clanUnlockHeadquarters ? endsAt : null;
}

async function clanEligibility(db, player) {
  const row = await readPlayer(db, player.id);
  return clanUnlockTime(JSON.parse(row.village)) === 0;
}

async function listClans(db, player, query) {
  const [mine, roster] = await db.batch([
    db.prepare(`SELECT ${clanColumns}, m.role, c.raid_wins AS raidWins,
      CASE WHEN m.role = 'leader' THEN c.join_code END AS joinCode FROM clan_memberships m
      JOIN clans c ON c.id = m.clan_id WHERE m.player_id = ?`).bind(player.id),
    db.prepare(`SELECT m.player_id AS id, p.username, m.role FROM clan_memberships m
      JOIN player_profiles p ON p.player_id = m.player_id
      WHERE m.clan_id = (SELECT clan_id FROM clan_memberships WHERE player_id = ?)
      ORDER BY m.role, m.joined_at, m.player_id`).bind(player.id),
  ]);
  const clan = mine.results[0];
  if (clan) return json({ clan, members: roster.results, playerId: player.id });
  if (!await clanEligibility(db, player)) return json({ locked: true });
  const term = (query ?? '').trim().slice(0, clanNameLimit);
  const { results } = await db.prepare(`SELECT ${clanColumns} FROM clans c
    WHERE c.visibility = 'public' AND instr(lower(c.name), lower(?)) > 0 ORDER BY c.created_at DESC, c.id LIMIT 24`).bind(term).all();
  return json({ clans: results, hasClan: false });
}

async function readClanSettings(request) {
  const body = await readJson(request);
  const name = typeof body.name === 'string' ? body.name.trim().replace(/\s+/g, ' ') : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  if (name.length < 3 || name.length > clanNameLimit || Array.from(name).length < 3) {
    reject(400, `Use 3 to ${clanNameLimit} characters for the clan name.`);
  }
  if (description.length > clanDescriptionLimit || /[\u0000-\u001f\u007f]/.test(name + description)) {
    reject(400, `Use up to ${clanDescriptionLimit} characters on one line for the description.`);
  }
  if (typeof body.emblem !== 'string' || !Object.hasOwn(clanEmblems, body.emblem)) reject(400, 'Choose a clan emblem.');
  if (!clanMemberLimits.includes(body.memberLimit)) reject(400, 'Choose a limit of 10, 20, 30, 40 or 50 members.');
  const { visibility = null } = body;
  if (visibility !== null && visibility !== 'public' && visibility !== 'private') reject(400, 'Choose public or private.');
  const { avatar } = body;
  if (avatar !== undefined && avatar !== null && !isProfilePicture(avatar)) reject(400, 'Choose a supported clan picture.');
  return { values: [name, description, body.emblem, body.memberLimit], visibility, memberLimit: body.memberLimit, avatar };
}

async function createClan(db, player, request) {
  const { values, visibility, avatar } = await readClanSettings(request);
  if (!await clanEligibility(db, player)) reject(403, `Clans unlock at Headquarters level ${clanUnlockHeadquarters}.`);
  const id = crypto.randomUUID(), now = Date.now();
  const [created] = await db.batch([
    db.prepare(`INSERT INTO clans (id, name, description, emblem, member_limit, created_at, visibility, join_code, avatar, avatar_version)
      SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM clan_memberships WHERE player_id = ?)
      AND EXISTS (${activePlaySession})`).bind(id, ...values, now, visibility ?? 'public',
      visibility === 'private' ? newClanCode() : null, avatar ?? null, avatar ? crypto.randomUUID() : null, player.id, ...playBinding(player)),
    db.prepare(`INSERT INTO clan_memberships (player_id, clan_id, role, joined_at)
      SELECT ?, id, 'leader', ? FROM clans WHERE id = ?`).bind(player.id, now, id),
  ]);
  if (!created.meta.changes) {
    await requireCurrentPlay(db, player);
    reject(409, 'You already belong to a clan.');
  }
  return json({ clanId: id }, 201);
}

async function joinClan(db, player, selector, byCode = false) {
  if (!await clanEligibility(db, player)) reject(403, `Clans unlock at Headquarters level ${clanUnlockHeadquarters}.`);
  const match = byCode ? "c.visibility = 'private' AND c.join_code = ?" : "c.visibility = 'public' AND c.id = ?";
  const joined = await db.prepare(`INSERT INTO clan_memberships (player_id, clan_id, role, joined_at)
    SELECT ?, c.id, 'member', ? FROM clans c WHERE ${match} AND ${clanSize} < c.member_limit
    AND EXISTS (${activePlaySession}) ON CONFLICT(player_id) DO NOTHING RETURNING clan_id AS clanId`)
    .bind(player.id, Date.now(), selector, ...playBinding(player)).first();
  if (joined) return json(joined);
  await requireCurrentPlay(db, player);
  const matchId = await db.prepare(`SELECT c.id FROM clans c WHERE ${match}`).bind(selector).first('id');
  if (!matchId) reject(404, byCode ? 'That clan code is invalid or expired.' : 'That public clan is no longer available.');
  const membership = await db.prepare('SELECT clan_id FROM clan_memberships WHERE player_id = ?').bind(player.id).first('clan_id');
  if (membership === matchId) return json({ clanId: matchId });
  if (membership) reject(409, 'You already belong to a clan.');
  reject(409, 'That clan is full.');
}

async function joinPrivateClan(db, player, request) {
  const { code } = await readJson(request);
  const invite = typeof code === 'string' ? code.trim().toUpperCase() : '';
  if (invite.length !== clanJoinCodeLength || [...invite].some(char => !clanJoinCodeAlphabet.includes(char))) {
    reject(400, `Enter a ${clanJoinCodeLength}-character clan code.`);
  }
  return joinClan(db, player, invite, true);
}

async function editClan(db, player, id, request) {
  const { values, visibility, memberLimit, avatar } = await readClanSettings(request);
  const updated = await db.prepare(`UPDATE clans AS c SET name = ?, description = ?, emblem = ?, member_limit = ?,
    avatar = CASE WHEN ? THEN ? ELSE c.avatar END,
    avatar_version = CASE WHEN ? THEN ? ELSE c.avatar_version END,
    visibility = coalesce(?, c.visibility), join_code = CASE
      WHEN ? = 'public' THEN NULL WHEN ? = 'private' THEN coalesce(c.join_code, ?) ELSE c.join_code END
    WHERE c.id = ? AND ${clanSize} <= ? AND EXISTS (${clanLeadership}) AND EXISTS (${activePlaySession})`)
    .bind(...values, Number(avatar !== undefined), avatar ?? null,
      Number(avatar !== undefined), avatar ? crypto.randomUUID() : null,
      visibility, visibility, visibility, visibility === 'private' ? newClanCode() : null,
      id, memberLimit, id, player.id, ...playBinding(player)).run();
  if (updated.meta.changes) return json({ clanId: id });
  await requireCurrentPlay(db, player);
  if (!await db.prepare(clanLeadership).bind(id, player.id).first()) reject(403, 'Only the clan leader can change its settings.');
  reject(409, 'The member limit cannot be lower than the current roster.');
}

async function removeClanMember(db, player, id, memberId) {
  const self = player.id === memberId;
  const [removed] = await db.batch([
    db.prepare(`DELETE FROM clan_memberships WHERE clan_id = ? AND player_id = ?
      AND (? = 1 OR EXISTS (${clanLeadership})) AND EXISTS (${activePlaySession})`)
      .bind(id, memberId, Number(self), id, player.id, ...playBinding(player)),
    db.prepare(`UPDATE clan_memberships SET role = 'leader'
      WHERE player_id = (SELECT player_id FROM clan_memberships WHERE clan_id = ? ORDER BY joined_at, player_id LIMIT 1)
      AND NOT EXISTS (SELECT 1 FROM clan_memberships WHERE clan_id = ? AND role = 'leader') AND changes() = 1`).bind(id, id),
    db.prepare(`DELETE FROM clans WHERE id = ?
      AND NOT EXISTS (SELECT 1 FROM clan_memberships WHERE clan_id = ?)`).bind(id, id),
  ]);
  if (!removed.meta.changes) {
    await requireCurrentPlay(db, player);
    if (!self && !await db.prepare(clanLeadership).bind(id, player.id).first()) reject(403, 'Only the clan leader can remove members.');
  }
  return json({ ok: true });
}

function chatCursor(cursor) {
  const after = Number(cursor ?? 0);
  if (!Number.isSafeInteger(after) || after < 0) reject(400, 'Invalid message cursor.');
  return after;
}
function chatHistory(after, membership, messages, denied) {
  if (!membership.results.length) reject(403, denied);
  return json({ messages: after ? messages.results : messages.results.reverse() });
}
async function readChatMessage(request) {
  const { message, requestId } = await readJson(request);
  const body = typeof message === 'string' ? message.trim() : '';
  if (!body || body.length > chatMessageLimit || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(body)) {
    reject(400, `Enter a message of up to ${chatMessageLimit} characters.`);
  }
  if (typeof requestId !== 'string' || !uuid.test(requestId)) reject(400, 'Invalid message request.');
  return { body, requestId };
}
async function chatReceipt(db, player, body, [sent, receipt], denied) {
  if (!sent.meta.changes) await requireCurrentPlay(db, player);
  const previous = receipt.results[0];
  if (!previous) reject(403, denied);
  if (previous.body !== body) reject(409, 'That message request was already used.');
  return json({ messageId: previous.id }, sent.meta.changes ? 201 : 200);
}

async function clanChat(db, player, id, cursor) {
  const after = chatCursor(cursor);
  const [membership, messages] = await db.batch([
    db.prepare(clanMembership).bind(id, player.id),
    db.prepare(`SELECT m.id, m.sender_id AS senderId, p.username, m.body, m.created_at AS createdAt
      FROM clan_messages m JOIN player_profiles p ON p.player_id = m.sender_id
      WHERE m.clan_id = ? AND m.id > ? AND EXISTS (${clanMembership})
      ORDER BY m.id ${after ? 'ASC' : 'DESC'} LIMIT 60`).bind(id, after, id, player.id),
  ]);
  return chatHistory(after, membership, messages, 'Join this clan to read its chat.');
}

async function sendClanMessage(db, player, id, request) {
  const { body, requestId } = await readChatMessage(request);
  const result = await db.batch([
    db.prepare(`INSERT INTO clan_messages (clan_id, sender_id, request_id, body, created_at)
      SELECT ?, ?, ?, ?, ? WHERE EXISTS (${clanMembership}) AND EXISTS (${activePlaySession})
      ON CONFLICT(clan_id, sender_id, request_id) DO NOTHING`)
      .bind(id, player.id, requestId, body, Date.now(), id, player.id, ...playBinding(player)),
    db.prepare(`SELECT id, body FROM clan_messages WHERE clan_id = ? AND sender_id = ? AND request_id = ?
      AND EXISTS (${clanMembership})`).bind(id, player.id, requestId, id, player.id),
  ]);
  return chatReceipt(db, player, body, result, 'Join this clan to send messages.');
}

async function clanAvatar(db, player, id, version) {
  if (!uuid.test(version ?? '')) reject(404, 'Clan picture unavailable.');
  const avatar = await db.prepare(`SELECT c.avatar FROM clans c WHERE c.id = ? AND c.avatar_version = ?
    AND (c.visibility = 'public' OR EXISTS (${clanMembership}))`)
    .bind(id, version, id, player.id).first('avatar');
  if (!avatar) reject(404, 'Clan picture unavailable.');
  return new Response(Uint8Array.from(atob(avatar), char => char.charCodeAt(0)), {
    headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" },
  });
}

async function clanApi(env, player, request, path) {
  const { DB } = env, method = request.method;
  const params = new URL(request.url).searchParams;
  if (path === '/api/clans' && method === 'GET') return listClans(DB, player, params.get('q'));
  const [, id, action, member] = path.match(/^\/api\/clans\/([^/]+)(?:\/(join|chat|membership|members|avatar)(?:\/([^/]+))?)?$/) ?? [];
  if (method === 'GET' && uuid.test(id ?? '') && !member) {
    if (action === 'chat') return clanChat(DB, player, id, params.get('after'));
    if (action === 'avatar') return clanAvatar(DB, player, id, params.get('v'));
  }
  if (method !== 'GET') {
    requirePlayHeader(request, player);
    await limit(env.FRIEND_ACTIONS, (action === 'chat' ? 'clan-message:' : 'clan-action:') + player.id);
    if (path === '/api/clans' && method === 'POST') return createClan(DB, player, request);
    if (path === '/api/clans/join-private' && method === 'POST') return joinPrivateClan(DB, player, request);
    if (uuid.test(id ?? '')) {
      if (!action && method === 'PUT') return editClan(DB, player, id, request);
      if (action === 'join' && !member && method === 'POST') return joinClan(DB, player, id);
      if (action === 'chat' && !member && method === 'POST') return sendClanMessage(DB, player, id, request);
      if (action === 'membership' && !member && method === 'DELETE') return removeClanMember(DB, player, id, player.id);
      if (action === 'members' && uuid.test(member ?? '') && member !== player.id && method === 'DELETE') {
        return removeClanMember(DB, player, id, member);
      }
    }
  }
  reject(404, 'Clan request unavailable.');
}

async function api(request, env, path, keys) {
  const { DB } = env;
  const method = request.method;
  if (path === '/api/version' && method === 'GET') {
    // Read the manifest from this deployment's assets rather than the JS bundle.
    // An asset-only release can reuse the Worker without reusing an old version ID.
    try {
      const manifest = await env.ASSETS.fetch(new Request(new URL('/game-version.json', request.url)));
      if (manifest.ok) {
        const { version } = await manifest.json();
        if (typeof version === 'string' && /^[a-f0-9]{64}$/.test(version)) return json({ version });
      }
    } catch {
      // A manifest failure must not report a version that the game isn't serving.
    }
    return json({ error: 'Game version is temporarily unavailable.' }, 503);
  }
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
  if (path === '/api/push' && ['GET','POST','PUT','DELETE'].includes(method)) {
    const owner = await authenticate(DB, request, { requirePlay: false });
    const pushKeys = keysForPush(env);
    if (method === 'GET') return json({ available: !!pushKeys, publicKey: pushKeys?.publicKey ?? null });
    if (!pushKeys && method === 'POST') reject(503, 'Notifications are not available yet.');
    await limit(env.FRIEND_ACTIONS, 'push:' + owner.id);
    const data = await readJson(request);
    if (method === 'PUT') {
      const endpoint = normalizeEndpoint(data.endpoint);
      const prefs = endpoint ? await DB.prepare('SELECT prefs FROM push_devices WHERE endpoint=? AND player_id=? AND session_hash=?')
        .bind(endpoint,owner.id,owner.session_hash).first('prefs') : null;
      return json({ prefs: prefs ?? null });
    }
    if (method === 'DELETE') {
      const endpoint = normalizeEndpoint(data.endpoint);
      if (endpoint) await DB.prepare('DELETE FROM push_devices WHERE endpoint=? AND player_id=? AND session_hash=?')
        .bind(endpoint, owner.id, owner.session_hash).run();
      return json({ok:true});
    }
    const sub = subscriptionFrom(data);
    if (!sub) reject(400, 'This browser notification subscription is not supported.');
    const endpoint = sub.subscription.endpoint;
    const saved = await DB.prepare(`INSERT INTO push_devices(endpoint,player_id,session_hash,subscription,prefs,enabled_at)
      SELECT ?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM push_devices WHERE player_id=?)<10
         OR EXISTS (SELECT 1 FROM push_devices WHERE endpoint=? AND player_id=?)
      ON CONFLICT(endpoint) DO UPDATE SET session_hash=excluded.session_hash,subscription=excluded.subscription,
        prefs=excluded.prefs,enabled_at=CASE WHEN push_devices.prefs=excluded.prefs THEN push_devices.enabled_at ELSE excluded.enabled_at END
      WHERE push_devices.player_id=excluded.player_id
      RETURNING endpoint`).bind(endpoint,owner.id,owner.session_hash,JSON.stringify(sub.subscription),sub.prefs,Date.now(),owner.id,endpoint,owner.id).first();
    if (!saved) reject(409, 'Turn off notifications on another device first.');
    return json({ok:true});
  }
  const avatarId = path.startsWith('/api/profile-avatar/') ? path.slice(20) : '';
  if (method === 'GET' && uuid.test(avatarId)) return profileAvatar(DB, avatarId, new URL(request.url).searchParams.get('v'));
  if (path === '/api/island' && method === 'GET' && !request.headers.has('X-Play-Session')) {
    const player = await authenticate(DB, request, { requirePlay: false });
    return claimPlaySession(DB, player, false);
  }
  const player = await authenticate(DB, request, {
    // Passive polling and background saves must not keep a base protected.
    heartbeat: method === 'GET' && path === '/api/island/revision' && request.headers.get('X-Play-Activity') === '1',
  });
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
  if (path === '/api/clans' || path.startsWith('/api/clans/')) return clanApi(env, player, request, path);
  if (path === '/api/revision' && method === 'GET') return json({ player: metadata(player) });
  if (path === '/api/session' && method === 'GET') return json(session(await readPlayer(DB, player.id)));
  if (path === '/api/island' && method === 'PUT') return switchIsland(DB, player, request);
  if (path === '/api/save' && method === 'PUT') return saveVillage(DB, player, request);
  if (path === '/api/owner-gift' && method === 'GET') return ownerGiftAvailability(DB, player);
  if (path === '/api/owner-gift' && method === 'POST') {
    await limit(env.FRIEND_ACTIONS, 'owner-gift:' + player.id);
    return claimOwnerGift(DB, player, request);
  }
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
  if (path === '/api/raids/activity' && method === 'GET') return raidActivity(DB, player, new URL(request.url).searchParams.get('defenses')==='1');
  if (path === '/api/chart/opponent' && method === 'GET') {
    requirePlayHeader(request, player);
    await limit(env.FRIEND_ACTIONS, 'chart-opponent:' + player.id);
    return chartOpponent(DB, player);
  }
  const [, rival, raidAction] = path.match(/^\/api\/chart\/opponent\/([^/]+)\/(base|raid-start|raid)$/) || [];
  if (rival && uuid.test(rival) && rival !== player.id) {
    requirePlayHeader(request, player);
    await limit(env.FRIEND_ACTIONS, 'chart-' + raidAction + ':' + player.id);
    if (method === 'GET' && raidAction === 'base') return scoutRival(DB, player, rival);
    if (method === 'POST' && raidAction === 'raid-start') return raidDeparture(DB, player, rival, request);
    if (method === 'POST' && raidAction === 'raid') return raid(DB, player, rival, request);
  }
  const replayId = path.match(/^\/api\/raids\/([1-9]\d{0,14})\/replay$/)?.[1];
  if (replayId && method === 'GET') return json(await raidRecording(DB, player, Number(replayId)));
  if (path === '/api/friends' && method === 'GET') return listFriends(DB, player);
  if (path === '/api/friends/notifications' && method === 'GET') return friendNotifications(DB, player);
  if (path === '/api/friends/gifts' && method === 'GET') return friendGiftInbox(DB, player);
  const giftPreviewId = path.match(/^\/api\/friends\/gifts\/([^/]+)\/preview$/)?.[1];
  if (method === 'GET' && giftPreviewId && uuid.test(giftPreviewId)) return previewFriendGift(DB, player, giftPreviewId);
  const giftId = path.match(/^\/api\/friends\/gifts\/([^/]+)\/open$/)?.[1];
  if (method === 'POST' && giftId && uuid.test(giftId)) return openFriendGift(DB, player, giftId, request);
  if (path === '/api/friends/requests/seen' && method === 'POST') {
    requirePlayHeader(request, player);
    return markFriendRequestsSeen(DB, player, request);
  }
  if (path === '/api/friends' && method === 'POST') {
    await limit(env.FRIEND_ACTIONS, player.id);
    return requestFriend(DB, player, request);
  }
  const [, friend, action] = path.match(/^\/api\/friends\/([^/]+)(?:\/(accept|decline|base|raid|raid-start|gift|chat|chat\/read|chat\/replay))?$/) || [];
  if (friend && uuid.test(friend) && friend !== player.id) {
    if (action === 'gift' && method === 'POST') {
      requirePlayHeader(request, player);
      await limit(env.FRIEND_ACTIONS, 'friend-gift:' + player.id);
      return sendFriendGift(DB, player, friend);
    }
    if (!action && method === 'DELETE') return removeFriend(DB, player, friend);
    if (action === 'accept' && method === 'POST') return acceptFriend(DB, player, friend);
    if (action === 'decline' && method === 'POST') {
      requirePlayHeader(request, player);
      return declineFriend(DB, player, friend);
    }
    if (action === 'base' && method === 'GET') return viewBase(DB, player, friend, new URL(request.url).searchParams.get('view') === 'island');
    if (action === 'chat/replay' && method === 'POST') return shareReplay(env, player, friend, request);
    if (action === 'chat/replay' && method === 'GET') {
      const pair = sortedPair(player.id, friend);
      const messageId = Number(new URL(request.url).searchParams.get('messageId'));
      if (!Number.isSafeInteger(messageId) || messageId < 1) reject(400, 'Invalid message.');
      const recording = await DB.prepare(`SELECT r.recording FROM friend_messages m
        JOIN shared_replays r ON r.token = m.replay_token AND r.owner_id = m.sender_id
        WHERE m.id = ? AND m.first_id = ? AND m.second_id = ? AND r.expires_at > ?
        AND EXISTS (${acceptedFriendship})`).bind(messageId, ...pair, Date.now(), ...pair).first('recording');
      if (!recording) reject(404, 'This replay is unavailable or expired.');
      return json(JSON.parse(recording));
    }
    if (action === 'chat' && method === 'GET') return friendChat(DB, player, friend, new URL(request.url).searchParams.get('after'));
    if (method === 'POST' && (action === 'chat' || action === 'chat/read')) {
      requirePlayHeader(request, player);
      if (action === 'chat/read') return markFriendChatRead(DB, player, friend, request);
      await limit(env.FRIEND_ACTIONS, 'friend-message:' + player.id);
      return sendFriendMessage(DB, player, friend, request);
    }
    if ((action === 'raid' || action === 'raid-start') && method === 'POST') {
      reject(410, 'Friend battles are free practice. Reload the game to play.', 'FRIEND_PRACTICE_ONLY');
    }
  }
  reject(404, 'Multiplayer request unavailable.');
}

export const createWorker = (keys = googleKeys) => ({
  async scheduled(event, env, ctx) { if(event.cron==='* * * * *')ctx.waitUntil(processPush(env)); },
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
