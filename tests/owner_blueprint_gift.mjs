import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import { localWorker } from './worker-test-harness.mjs';

const worker = await localWorker('owner-blueprint-gift-test', {
  ...(process.env.RR_TEST_BUNDLE ? { createWorker: (await import(pathToFileURL(process.env.RR_TEST_BUNDLE))).createWorker } : {})
});
async function call(account, path, method = 'GET', body) {
  const headers = { Origin: worker.origin };
  if (account?.cookie) headers.Cookie = account.cookie;
  if (account?.lease) headers['X-Play-Session'] = account.lease;
  if (body) headers['Content-Type'] = 'application/json';
  const response = await worker.fetch(worker.origin + '/api/' + path, { method, headers, body: body && JSON.stringify(body) });
  return { status: response.status, data: await response.json(), headers: response.headers };
}
async function ok(...args) {
  const result = await call(...args);
  assert.equal(result.status, 200, args[1] + ': ' + (result.data.error ?? ''));
  return result.data;
}
const migration = (await readFile(new URL('../multiplayer/migrations/0022_owner_blueprint_gift.sql', import.meta.url), 'utf8'))
  .split(';').map(sql => sql.trim()).filter(Boolean).map(sql => worker.DB.prepare(sql));
const village = JSON.parse(await readFile(new URL('./fixtures/v11-starter-village.json', import.meta.url), 'utf8'));
async function signIn(account) {
  const { nonce } = await ok(null, 'auth/google/challenge', 'POST', {});
  const credential = await worker.credential(account.subject, nonce);
  const login = await call(null, 'auth/google', 'POST', { village, nonce, credential });
  assert.equal(login.status, 200);
  account.cookie = login.headers.get('Set-Cookie').split(';', 1)[0];
  account.lease = login.data.playSession;
  if (!account.lease) account.lease = (await ok(account, 'play/claim', 'POST')).playSession;
}
async function account(username) {
  const user = { subject: randomUUID() };
  await signIn(user);
  await ok(user, 'profile', 'PUT', { username, avatarPreset: 'raider' });
  return user;
}
try {
  await worker.DB.prepare('DROP TABLE owner_blueprint_gift').run();
  const alice = await account('GiftAlice');
  const bob = await account('GiftBob');
  await worker.DB.batch(migration);
  const late = await account('GiftLate');
  await assert.rejects(worker.DB.batch(migration));
  assert.deepEqual(await ok(late, 'owner-gift'), { available: false });
  assert.equal((await call(late, 'owner-gift', 'POST', { requestId: randomUUID(), revision: 1 })).status, 404);
  assert.equal((await call(null, 'owner-gift')).status, 401);
  assert.deepEqual(await ok(alice, 'owner-gift'), { available: true });
  await signIn(alice);
  assert.deepEqual(await ok(alice, 'owner-gift'), { available: true });
  assert.deepEqual(await ok(bob, 'owner-gift'), { available: true });

  const initial = await ok(alice, 'island');
  const previousWrite = randomUUID();
  const { player } = await ok(alice, 'save', 'PUT', {
    revision: initial.player.revision,
    village: { ...initial.village, cloudWrite: previousWrite,
      marketItems: { stock: { blueprint: 5, attackPlan: 2 }, bought: { blueprint: 1 }, day: 42, attackUntil: 77 } },
  });
  const claim = { requestId: randomUUID(), revision: player.revision };
  assert.equal((await call({ ...alice, lease: undefined }, 'owner-gift', 'POST', claim)).status, 409);
  assert.equal((await call(alice, 'owner-gift', 'POST', { ...claim, revision: player.revision - 1 })).status, 409);
  const concurrent = { ...claim, requestId: randomUUID() };
  const outcomes = await Promise.all([claim, concurrent].map(body => call(alice, 'owner-gift', 'POST', body)));
  assert.deepEqual(outcomes.map(x=>x.status).sort(), [200, 409]);
  const result = outcomes.find(x=>x.status===200).data;
  const winnerRequest = outcomes[0].status === 200 ? claim.requestId : concurrent.requestId;
  assert.equal(result.player.revision, player.revision + 1);
  assert.deepEqual(result.reward, { item: 'blueprint', amount: 1 });
  assert.deepEqual(result.village.marketItems, { stock: { blueprint: 6, attackPlan: 2 }, bought: { blueprint: 1 }, day: 42, attackUntil: 77 });
  const replay = await ok(alice, 'owner-gift', 'POST', { ...claim, requestId: winnerRequest });
  assert.equal(replay.replayed, true);
  assert.deepEqual(replay.village.marketItems, result.village.marketItems);
  assert.equal((await call(alice, 'save', 'PUT', {
    revision: player.revision, previousWrite, village: initial.village,
  })).status, 409, 'a queued pre-claim save cannot overwrite the gift');
  await ok(alice, 'save', 'PUT', { revision: result.player.revision, village: { ...result.village } });
  assert.equal((await ok(alice, 'island')).village.marketItems.stock.blueprint, 6);
  await signIn(alice);
  assert.deepEqual(await ok(alice, 'owner-gift'), { available: false });
  assert.equal((await call(alice, 'owner-gift', 'POST', { ...claim, requestId: randomUUID() })).data.code, 'GIFT_ALREADY_OPENED');
  await ok(bob, 'island', 'PUT', { island: 'creative', seed: village });
  assert.deepEqual(await ok(bob, 'owner-gift'), { available: false });
  assert.equal((await call(bob, 'owner-gift', 'POST', { requestId: randomUUID(), revision: 1 })).status, 403);
  await ok(bob, 'island', 'PUT', { island: 'survival' });
  const b = await ok(bob, 'island');
  assert.equal((await ok(bob, 'owner-gift', 'POST', { requestId: randomUUID(), revision: b.player.revision })).village.marketItems.stock.blueprint, 1);
  console.log('Owner gift: rollout roster only, Survival only, optional repeat login until claim, concurrency + replay, sixth blueprint, persistence and stale-save protection passed.');
} finally {
  await worker.dispose();
}
