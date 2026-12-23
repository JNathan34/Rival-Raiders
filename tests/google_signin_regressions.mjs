import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { localWorker } from './worker-test-harness.mjs';

const sample = JSON.parse(await readFile(new URL('./fixtures/v11-starter-village.json', import.meta.url)));
const test = await localWorker('frontier-google-test');
const { origin, clientId, DB, env, credential } = test;

try {
  async function request(path, { body, key, cookie, playSession, activity, status = 200, from = origin, config = env, method = body === undefined ? 'GET' : 'POST' } = {}) {
    const headers = { Origin: from };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (key) headers.Authorization = 'Bearer ' + key;
    if (cookie) headers.Cookie = cookie;
    if (playSession) headers['X-Play-Session'] = playSession;
    if (activity) headers['X-Play-Activity'] = '1';
    const response = await test.fetch(origin + '/api/' + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    }, config);
    const data = await response.json();
    assert.equal(response.status, status, path + ' ' + (data.error ?? ''));
    return { ...data, cookie: response.headers.get('Set-Cookie'), protection: response.headers.get('X-Raid-Protection-Ms') };
  }
  const challenge = async (auth={}) =>
    request('auth/google/challenge', { ...auth, body: { link: !!auth.key } });
  async function finish(subject, nonce, options={}) {
    const { status, key, village=sample }=options;
    return request('auth/google', { status, key, body: { link: !!key, nonce, village, credential: await credential(subject, nonce) } });
  }
  const sessionCookie = result => result.cookie.split(';', 1)[0];

  assert.equal((await request('health', { config: { DB } })).google, false);
  await request('auth/google/challenge', { body: {}, config: { DB }, status: 503 });
  await request('auth/google/challenge', { body: {}, status: 403, from: 'https://unrelated.example' });

  await request('account', { body: { village: sample }, status: 401 });
  const existing = { key: 'ab'.repeat(32), player: { id: randomUUID(), friendCode: 'LEGACY25', revision: 1 } };
  await DB.prepare('INSERT INTO players(id, key_hash, friend_code, name, hq, village) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(existing.player.id, createHash('sha256').update(existing.key).digest('hex'), existing.player.friendCode,
      sample.profile.name, sample.level, JSON.stringify(sample)).run();
  await request('session', { key: existing.key, status: 401 });
  const { nonce: linkNonce } = await challenge({ key: existing.key });
  await finish('first-google-account', linkNonce, { status: 409 });
  const upgraded = await finish('first-google-account', linkNonce, { key: existing.key });
  assert.equal((await request('auth/methods', { cookie: sessionCookie(upgraded) })).googleLinked, true);
  assert.equal(upgraded.player.id, existing.player.id);
  await finish('first-google-account', linkNonce, { key: existing.key, status: 409 });
  const { nonce: reassignment } = await challenge({ key: existing.key });
  await finish('different-google-account', reassignment, { key: existing.key, status: 409 });

  const { nonce } = await challenge();
  await request('auth/google', { status: 401, body: { nonce, village: sample, credential: await credential('first-google-account', nonce, 'wrong-client') } });
  await request('auth/google', { status: 401, body: { nonce, village: sample, credential: await credential('first-google-account', 'wrong-nonce') } });
  await request('auth/google', { status: 401, body: { nonce, village: sample, credential: await credential('first-google-account', nonce, clientId, '-1m') } });
  // The existing device went idle. A normal sign-in can acquire its lease.
  await DB.prepare('UPDATE google_sessions SET play_seen_at = 0 WHERE play_session IS NOT NULL').run();
  const google = await finish('first-google-account', nonce);
  assert.deepEqual(google.player, existing.player);
  assert.equal(google.key, undefined);
  assert.match(google.cookie, /HttpOnly; Secure; SameSite=Strict/);
  const cookie = sessionCookie(google);
  assert.equal((await request('island', { cookie })).profileRequired, true);
  assert.equal((await request('island/revision', { cookie })).profileRequired, true);
  assert.equal((await request('session', { cookie, status: 403 })).code, 'PROFILE_REQUIRED');
  assert.equal((await request('save', {
    cookie, playSession: google.playSession, method: 'PUT', body: { revision: 1, village: sample }, status: 403,
  })).code, 'PROFILE_REQUIRED');
  await request('friends', { cookie, body: { code: 'ABCDEFGH' }, from: 'https://unrelated.example', status: 403 });
  const profileInput = { username: 'HarbourGuard', avatarPreset: 'raider' };
  await request('profile', { cookie, method: 'PUT', body: profileInput, from: 'https://unrelated.example', status: 403 });
  const saved = await request('profile', { cookie, method: 'PUT', body: profileInput });
  assert.deepEqual((await request('island', { cookie })).village, sample);
  assert.equal(saved.profile.avatarPreset, 'raider');
  const reconnected = await finish('first-google-account', (await challenge()).nonce);
  const currentCookie = sessionCookie(reconnected);
  assert.equal(reconnected.playSession, null);
  assert.equal((await request('island', { cookie: currentCookie, status: 409 })).code, 'PLAY_SESSION_MOVED');
  assert.equal((await request('island', { cookie })).playSession, google.playSession);
  await DB.prepare('UPDATE google_sessions SET play_seen_at = 0 WHERE play_session IS NOT NULL').run();
  const staleLeaseBoot = await request('island', { cookie: currentCookie });
  assert.notEqual(staleLeaseBoot.playSession, google.playSession);
  assert.equal((await request('island', { cookie: currentCookie })).playSession, staleLeaseBoot.playSession);
  assert.deepEqual((await request('profile', { cookie: currentCookie })).profile, saved.profile);
  assert.equal((await request('island', { cookie, status: 409 })).code, 'PLAY_SESSION_MOVED');
  assert.equal((await request('save', {
    cookie, playSession: google.playSession, method: 'PUT', body: {revision: upgraded.player.revision, village:sample}, status: 409,
  })).code, 'PLAY_SESSION_MOVED');
  await request('play/claim', {cookie, method:'POST', from:'https://other.example', status:403});
  const claimed = await request('play/claim', { cookie, method: 'POST' });
  assert.deepEqual(claimed.village, sample);
  assert.equal(claimed.cookie, null);
  assert.notEqual(claimed.playSession, google.playSession);
  assert.equal((await request('island', { cookie: currentCookie, status: 409 })).code, 'PLAY_SESSION_MOVED');
  assert.equal((await request('save', {
    cookie, playSession: google.playSession, method: 'PUT', body: {revision: upgraded.player.revision, village:sample}, status: 409,
  })).code, 'PLAY_SESSION_MOVED');
  // Passive polls cannot revive an idle lease; new, explicit activity can.
  await DB.prepare('UPDATE google_sessions SET play_seen_at = 0 WHERE play_session = ?').bind(claimed.playSession).run();
  assert.equal((await request('island/revision',{cookie,playSession:claimed.playSession})).protection,'0');
  assert.equal((await request('island',{cookie,playSession:claimed.playSession})).protection,'0');
  const explicit=await request('island/revision',{cookie,playSession:claimed.playSession,activity:true});
  assert(Number(explicit.protection)>110_000);
  const save = { revision: claimed.player.revision, village: {...sample, res:{...sample.res, wood:sample.res.wood+10}} };
  await request('save', { cookie, playSession: claimed.playSession, method: 'PUT', body: save });
  const reclaimed = await request('play/claim', { cookie: currentCookie, method: 'POST' });
  assert.deepEqual(reclaimed.village, save.village);
  assert.equal((await request('play/claim', { cookie: currentCookie, method: 'POST' })).playSession, reclaimed.playSession);
  await request('auth/sign-out', { cookie, body: {} });
  assert.deepEqual((await request('session', { cookie: currentCookie })).village, save.village);

  const secondSample = structuredClone(sample);
  secondSample.profile.name = 'A new village';
  const [{ nonce: newNonce }, { nonce: otherNonce }] = await Promise.all([challenge(), challenge()]);
  const [newAccount, sameAccount] = await Promise.all([
    finish('new-google-account', newNonce, { village: secondSample }),
    finish('new-google-account', otherNonce, { village: secondSample }),
  ]);
  assert.equal(newAccount.player.id, sameAccount.player.id);
  assert.notEqual(newAccount.player.id, existing.player.id);
  assert.equal((await DB.prepare('SELECT COUNT(*) AS n FROM players').first()).n, 2);
  assert.equal((await DB.prepare('SELECT COUNT(*) AS n FROM google_sessions WHERE player_id = ?').bind(newAccount.player.id).first()).n, 2);
  assert.equal((await DB.prepare('SELECT COUNT(*) AS n FROM google_sessions WHERE player_id = ? AND play_session IS NOT NULL').bind(newAccount.player.id).first()).n, 1);

  const signout = await request('auth/sign-out', { cookie: currentCookie, body: {} });
  assert.match(signout.cookie, /Max-Age=0/);
  await request('session', { cookie, status: 401 });
  await request('session', { cookie: currentCookie, status: 401 });
  await request('session', { key: existing.key, status: 401 });
  console.log('PASS Google sign-in, required profile setup, legacy linking, concurrent signup and device handoff');
} finally {
  await test.dispose();
}
