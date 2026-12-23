
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { localWorker } from './worker-test-harness.mjs';

const worker = await localWorker('timed-reward-codes-test');
let cookie, playSession;
async function api(path, method = 'GET', body, status = 200) {
  const headers = { Origin: worker.origin };
  if (cookie) headers.Cookie = cookie;
  if (playSession) headers['X-Play-Session'] = playSession;
  if (body) headers['Content-Type'] = 'application/json';
  const response = await worker.fetch(worker.origin + '/api/' + path, { method, headers, body: body && JSON.stringify(body) });
  const data = await response.json();
  assert.equal(response.status, status, path + ': ' + (data.error ?? ''));
  return { data, headers: response.headers };
}
try {
  const village = JSON.parse(await readFile(new URL('./fixtures/v11-starter-village.json', import.meta.url), 'utf8'));
  const { data: { nonce } } = await api('auth/google/challenge', 'POST', {});
  const credential = await worker.credential(randomUUID(), nonce);
  const login = await api('auth/google', 'POST', { village, nonce, credential });
  cookie = login.headers.get('Set-Cookie').split(';', 1)[0];
  playSession = login.data.playSession;
  await api('profile', 'PUT', {username:'BoostTest',avatarPreset:'raider'});
  let { data: current } = await api('island');
  const grants = {};
  for (const [code, boost, ms] of [['DOUBLE-RESOURCES', 'resources', 1_800_000], ['DOUBLE-DAMAGE', 'troopDamage', 3_600_000], ['DOUBLE-HEALTH', 'troopHealth', 3_600_000]]) {
    const body = { code, requestId: randomUUID(), revision: current.player.revision };
    const at = Date.now();
    const { data } = await api('reward-codes/redeem', 'POST', body);
    assert.equal(data.reward.boost, boost);
    const { endsAt } = data.reward;
    assert(endsAt >= at + ms && endsAt <= Date.now() + ms);
    grants[boost] = endsAt;
    assert.deepEqual(data.village.rewardBoosts, grants);
    const { data: receipt } = await api('reward-codes/redeem', 'POST', body);
    assert.equal(receipt.replayed, true);
    assert.deepEqual(receipt.reward, data.reward);
    assert.equal(receipt.player.revision, data.player.revision);
    const { data: duplicate } = await api('reward-codes/redeem', 'POST', { ...body, revision: data.player.revision, requestId: randomUUID() }, 409);
    assert.equal(duplicate.code, 'CODE_ALREADY_REDEEMED');
    current = data;
  }
  const save = { ...current.village };
  delete save.rewardBoosts;
  await api('save', 'PUT', { revision: current.player.revision, village: save });
  const { data: after } = await api('island');
  assert.deepEqual(after.village.rewardBoosts, grants, 'A normal save may not discard an active grant');
  const { data: welcome } = await api('reward-codes/redeem', 'POST', { code: 'WELCOME', requestId: randomUUID(), revision: after.player.revision });
  assert.deepEqual(welcome.reward, { gold: 1000, wood: 400 });
  assert.equal(welcome.village.res.gold, after.village.res.gold + 1000);
  assert.deepEqual(welcome.village.rewardBoosts, grants);
  const {data: raiders} = await api('reward-codes/redeem','POST',
    {code:' raiders ',requestId:randomUUID(),revision:welcome.player.revision});
  assert.equal(raiders.village.res.gems,welcome.village.res.gems+20);
  assert.deepEqual(raiders.reward,{gems:20});
  // Mirror the deliberately expired live promotion without changing live accounts.
  await worker.DB.prepare("UPDATE reward_codes SET expires_at=0 WHERE code='SUPPLY100K'").run();
  for(const code of ['SUPPLY100K','UNKNOWN-CODE']){
    const {data}=await api('reward-codes/redeem','POST',{code,requestId:randomUUID(),revision:raiders.player.revision},404);
    assert.match(data.error,/invalid or has expired/);
  }
  console.log('Verified five active codes, no duplicate grants, and expired/invalid feedback.');
} finally {
  await worker.dispose();
}
