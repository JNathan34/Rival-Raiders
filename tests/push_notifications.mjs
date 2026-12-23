import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeEndpoint, subscriptionFrom, processPush } from '../multiplayer/web-push.mjs';

test('Chrome push URL accepted; untrusted hosts, ports, redirects and non-push APIs rejected', () => {
 const endpoint='https://fcm.googleapis.com/fcm/send/0123456789abcdef';
 assert.equal(normalizeEndpoint(endpoint),endpoint);
 for (const bad of [
  'http://fcm.googleapis.com/fcm/send/0123456789abcdef',
  'https://fcm.googleapis.com.attacker.test/fcm/send/0123456789abcdef',
  'https://test@fcm.googleapis.com/fcm/send/0123456789abcdef',
  'https://fcm.googleapis.com:514/fcm/send/0123456789abcdef',
  'https://fcm.googleapis.com/private',
  endpoint+'?redirect=http://127.0.0.1',
  'https://127.0.0.1/fcm/send/0123456789abcdef',
 ]) assert.equal(normalizeEndpoint(bad),null);
 const subscription={endpoint,keys:{p256dh:'B'+'x'.repeat(86),auth:'a'.repeat(22)}};
 assert.ok(subscriptionFrom({subscription,prefs:7}));
 assert.equal(subscriptionFrom({subscription,prefs:8}),null);
 assert.equal(subscriptionFrom({subscription:{...subscription,keys:{}},prefs:1}),null);
});

test('setting absent keeps dispatch inert before D1 or network access', async () => {
 await processPush({get DB(){throw Error('DB used with notifications disabled');}});
});

test('two racing sweeps claim one delivery; sign-out revokes future sends', async () => {
 const { DatabaseSync }=await import('node:sqlite');
 const { readFileSync }=await import('node:fs');
 const db=new DatabaseSync(':memory:');
 db.exec("PRAGMA foreign_keys=ON; CREATE TABLE players(id TEXT PRIMARY KEY,village TEXT NOT NULL,last_defense_id INTEGER); CREATE TABLE google_sessions(token_hash TEXT PRIMARY KEY,player_id TEXT NOT NULL REFERENCES players(id),expires_at INTEGER);");
 db.exec(readFileSync(new URL('../multiplayer/migrations/0027_web_push.sql',import.meta.url),'utf8'));
 const now=Date.now(), endpoint='https://fcm.googleapis.com/fcm/send/0123456789abcdef';
 db.prepare("INSERT INTO players VALUES('one','{}',NULL)").run();
 db.prepare("INSERT INTO google_sessions VALUES('token','one',?)").run(now+50000);
 db.prepare("INSERT INTO push_devices VALUES(?,'one','token','{}',7,?)").run(endpoint,now-3000);
 db.exec("UPDATE players SET last_defense_id=4 WHERE id='one'");
 const DB={
  prepare(sql){
   const s=db.prepare(sql);
   return { bind(...v){return {
    async all(){return {results:s.all(...v)}},async first(){return s.get(...v)},async run(){return s.run(...v)},
   }}};
  },
  async batch(stmts){for(const item of stmts)await item.run();}
 };
 const env={DB,PUSH_VAPID_PRIVATE_KEY:'placeholder',PUSH_VAPID_SUBJECT:'mailto:test@example.invalid',PUSH_VAPID_PUBLIC_KEY:'B'+'x'.repeat(86)};
 let sends=0;
 const mockSend=async(url,req)=>{
  assert.equal(url,endpoint);
  assert.equal(req.redirect,'error');
  sends+=1;return new Response(null,{status:201});
 };
 const mockEncode=async(message)=>{
  assert.deepEqual(message.data,{body:'Your base was attacked.',tag:'raid:4'});
  return {method:'POST'};
 };
 await Promise.all([processPush(env,now,mockSend,mockEncode),processPush(env,now,mockSend,mockEncode)]);
 assert.equal(sends,1);
 assert.deepEqual(db.prepare('SELECT attempts,delivered FROM push_deliveries').get().attempts,1);
 assert.deepEqual(db.prepare('SELECT delivered FROM push_deliveries').get().delivered,1);
 db.exec("DELETE FROM google_sessions WHERE token_hash='token'; UPDATE players SET last_defense_id=5 WHERE id='one'");
 await processPush(env,now,mockSend,mockEncode);
 assert.equal(sends,1);
});
