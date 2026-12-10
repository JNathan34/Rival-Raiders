import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';

const url = process.env.FRONTIER_MULTIPLAYER_URL || 'http://127.0.0.1:8787';
const fixture = JSON.parse(await readFile(new URL('./fixtures/v11-starter-village.json', import.meta.url), 'utf8'));
const created = [];
function village(name, attacking) {
  const source = structuredClone(fixture);
  source.profile.name = name;
  source.buildings = source.buildings.filter(b => ['hq', 'lumber', 'tower', 'radar', 'goldstorage', 'cottage'].includes(b.type));
  source.res.gold = attacking ? 650 : 6500;
  source.res.wood = attacking ? 100 : 1500;
  source.res.iron = 500;
  source.paths = ['21,49', '21,50'];
  source.landingCraft = attacking ? [{ berth: 1, squad: { type: 'infantry', count: 5, paid: 150 } }] : [];
  return source;
}
async function request(path, { key, body, method = 'GET', status = 200 } = {}) {
  const headers = {};
  if (key) headers.Authorization = 'Bearer ' + key;
  if (body) headers['Content-Type'] = 'application/json';
  const response = await fetch(url + '/api/' + path, { method, headers, body: body && JSON.stringify(body) });
  const data = await response.json();
  assert.equal(response.status, status, path + (data.error ? ' — ' + data.error : ''));
  return data;
}
async function account(source) {
  const result = await request('account', { method: 'POST', body: { village: source }, status: 201 });
  created.push(result.player.id);
  assert.match(result.key, /^[a-f0-9]{64}$/);
  assert.match(result.player.friendCode, /^[A-Z2-9]{8}$/);
  return result;
}

try {
  await request('health');
  await request('session', { status: 401 });
  const invalid = village('Invalid', false);
  invalid.buildings.push({ ...invalid.buildings[0], id: 'b999' });
  await request('account', { method: 'POST', body: { village: invalid }, status: 400 });
  const first = village('Harbour Test', true);
  const second = village('Cliff Test', false);
  const attacker = await account(first), defender = await account(second);
  const { key } = attacker, other = defender.key;
  const friendRoute = 'friends/' + defender.player.id;
  const ownRoute = 'friends/' + attacker.player.id;
  const requestId = randomUUID();
  await request(friendRoute + '/base', { key, status: 404 });
  await request('friends', { key, method: 'POST', body: { code: defender.player.friendCode.toLowerCase() } });
  assert.equal((await request('friends', { key: other })).friends[0].status, 'received');
  await request(friendRoute + '/accept', { key, method: 'POST', status: 404 });
  await request(friendRoute + '/base', { key, status: 404 });
  await request(ownRoute + '/accept', { key: other, method: 'POST' });
  assert.equal((await request('friends', { key })).friends[0].status, 'accepted');

  const scout = await request(friendRoute + '/base', { key });
  assert.deepEqual(scout.base.paths, second.paths);
  assert.deepEqual(scout.base.buildings.map(b => [b.type, b.x, b.y, b.l]), second.buildings.map(b => [b.type, b.x, b.y, b.l]));
  assert.equal('village' in scout, false);
  assert.equal('res' in scout.base, false);

  first.profile.name = 'Second Device';
  const sync = await request('save', { key, method: 'PUT', body: { revision: 1, village: first } });
  assert.equal(sync.player.revision, 2);
  await request('save', { key, method: 'PUT', body: { revision: 1, village: first }, status: 409 });
  const reconnected = await request('session', { key });
  assert.deepEqual(reconnected.village, first);
  assert.equal((await request('revision', { key })).player.revision, 2);

  // An autosave with a changed balance should keep an otherwise identical chart valid.
  second.res.gold += 100;
  await request('save', { key: other, method: 'PUT', body: { revision: 1, village: second } });
  await request(friendRoute + '/raid', { key, method: 'POST', body: { id: requestId, revision: 2, chart: 'invalid' }, status: 412 });
  const payload = { id: requestId, revision: 2, chart: scout.chart };
  const [attack, simultaneousRetry] = await Promise.all([
    request(friendRoute + '/raid', { key, method: 'POST', body: payload }),
    request(friendRoute + '/raid', { key, method: 'POST', body: payload }),
  ]);
  assert.deepEqual(simultaneousRetry.result, attack.result);
  assert.equal(attack.result.won, true);
  assert.equal(attack.result.cost, 150);
  assert.equal(attack.result.loot.iron, undefined);
  assert.ok(attack.result.loot.gold > 0);

  assert.equal((await request('session', { key })).village.res.gold, first.res.gold - 150 + attack.result.loot.gold);
  const defeated = await request('session', { key: other });
  assert.equal(defeated.village.res.gold, second.res.gold - attack.result.loot.gold);
  assert.equal(defeated.player.revision, 3);
  await request('save', { key: other, method: 'PUT', body: { revision: 2, village: second }, status: 409 });
  const duplicate = await request(friendRoute + '/raid', { key, method: 'POST', body: payload });
  assert.deepEqual(duplicate.result, attack.result);
  assert.equal(duplicate.player.revision, 3);
  await request(friendRoute + '/raid', { key, method: 'POST', body: { ...payload, id: randomUUID(), revision: 3 }, status: 429 });

  // In the reverse direction one infantry member loses against the starter defenses.
  defeated.village.landingCraft = [{ berth: 1, squad: { type: 'infantry', count: 1, paid: 30 } }];
  await request('save', { key: other, method: 'PUT', body: { revision: 3, village: defeated.village } });
  const reverseScout = await request(ownRoute + '/base', { key: other });
  const reverse = await request(ownRoute + '/raid', { key: other, method: 'POST', body: {
    id: randomUUID(), revision: 4, chart: reverseScout.chart,
  } });
  assert.equal(reverse.result.won, false);
  assert.equal(reverse.result.casualties, 1);
  assert.equal(reverse.village.landingCraft[0].squad, undefined);
  assert.equal((await request('session', { key })).player.revision, 3);
  assert.equal((await request('raids', { key })).raids.length, 2);
  await request(friendRoute, { key, method: 'DELETE' });
  await request(friendRoute + '/base', { key, status: 404 });
  console.log('PASS two accounts, private scouting, cross-device save, stale writes, raid outcomes, loot transfer and idempotency');
} finally {
  console.log('Test account IDs:', created.join(', '));
}
