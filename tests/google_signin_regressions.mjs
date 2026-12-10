import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { createWorker } from '../multiplayer/worker.mjs';

const { privateKey, publicKey } = await generateKeyPair('RS256');
const key = await exportJWK(publicKey);
const worker = createWorker(createLocalJWKSet({ keys: [{ ...key, kid: 'test-google-key', alg: 'RS256' }] }));
const origin = 'https://frontier.test', clientId = 'test.apps.googleusercontent.com';
const sample = JSON.parse(await readFile(new URL('./fixtures/v11-starter-village.json', import.meta.url)));
const cloud = new Miniflare(convertV4MiniflareOptions({
  modules: true,
  script: 'export default { fetch() { return new Response("local D1"); } }',
  compatibilityDate: '2026-12-10',
  d1Databases: { DB: 'frontier-google-test' },
}));

try {
  const DB = await cloud.getD1Database('DB');
  for (const filename of ['0001_players.sql', '0002_google_sign_in.sql']) {
    const sql = await readFile(new URL('../multiplayer/migrations/' + filename, import.meta.url), 'utf8');
    await DB.batch(sql.split(';').map(statement => statement.trim()).filter(Boolean).map(statement => DB.prepare(statement)));
  }
  const env = { DB, GOOGLE_CLIENT_ID: clientId };
  async function request(path, { body, key, cookie, status = 200, from = origin, config = env } = {}) {
    const headers = { Origin: from };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (key) headers.Authorization = 'Bearer ' + key;
    if (cookie) headers.Cookie = cookie;
    const response = await worker.fetch(new Request(origin + '/api/' + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    }), config);
    const data = await response.json();
    assert.equal(response.status, status, path + ' ' + (data.error ?? ''));
    return { ...data, cookie: response.headers.get('Set-Cookie') };
  }
  const challenge = async (auth={}) =>
    request('auth/google/challenge', { ...auth, body: { link: !!auth.key } });
  function credential(subject, nonce, audience=clientId, expires='5m') {
    return new SignJWT({ nonce })
      .setProtectedHeader({ alg: 'RS256', kid: 'test-google-key' })
      .setIssuer('https://accounts.google.com')
      .setAudience(audience).setSubject(subject).setIssuedAt().setExpirationTime(expires).sign(privateKey);
  }
  async function finish(subject, nonce, options={}) {
    const { status, key, village=sample }=options;
    return request('auth/google', { status, key, body: { link: !!key, nonce, village, credential: await credential(subject, nonce) } });
  }
  const sessionCookie = result => result.cookie.split(';', 1)[0];

  assert.equal((await request('health', { config: { DB } })).google, false);
  await request('auth/google/challenge', { body: {}, config: { DB }, status: 503 });
  await request('auth/google/challenge', { body: {}, status: 403, from: 'https://unrelated.example' });

  const existing = await request('account', { body: { village: sample }, status: 201 });
  const { nonce: linkNonce } = await challenge({ key: existing.key });
  await finish('first-google-account', linkNonce, { status: 409 });
  await finish('first-google-account', linkNonce, { key: existing.key });
  assert.equal((await request('auth/methods', { key: existing.key })).googleLinked, true);
  await finish('first-google-account', linkNonce, { key: existing.key, status: 409 });
  const { nonce: reassignment } = await challenge({ key: existing.key });
  await finish('different-google-account', reassignment, { key: existing.key, status: 409 });

  const { nonce } = await challenge();
  await request('auth/google', { status: 401, body: { nonce, village: sample, credential: await credential('first-google-account', nonce, 'wrong-client') } });
  await request('auth/google', { status: 401, body: { nonce, village: sample, credential: await credential('first-google-account', 'wrong-nonce') } });
  await request('auth/google', { status: 401, body: { nonce, village: sample, credential: await credential('first-google-account', nonce, clientId, '-1m') } });
  const google = await finish('first-google-account', nonce);
  assert.deepEqual(google.player, existing.player);
  assert.equal(google.key, undefined);
  assert.match(google.cookie, /HttpOnly; Secure; SameSite=Strict/);
  const cookie = sessionCookie(google);
  assert.deepEqual((await request('session', { cookie })).village, sample);
  await request('friends', { cookie, body: { code: 'ABCDEFGH' }, from: 'https://unrelated.example', status: 403 });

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

  const signout = await request('auth/sign-out', { cookie, body: {} });
  assert.match(signout.cookie, /Max-Age=0/);
  await request('session', { cookie, status: 401 });
  await request('session', { key: existing.key });
  console.log('PASS Google sign-in, existing village linking, token validation, replay protection, concurrent signup and session revocation');
} finally {
  await cloud.dispose();
}
