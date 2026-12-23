import { readFile, readdir } from 'node:fs/promises';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { createWorker } from '../multiplayer/worker.mjs';

export async function localWorker(database, { createWorker: factory = createWorker } = {}) {
  const origin = 'https://frontier.test', clientId = 'test.apps.googleusercontent.com';
  const { privateKey, publicKey } = await generateKeyPair('RS256');
  const key = await exportJWK(publicKey), kid = 'test-google-key';
  const worker = factory(createLocalJWKSet({ keys: [{ ...key, kid, alg: 'RS256' }] }));
  const cloud = new Miniflare(convertV4MiniflareOptions({
    modules: true,
    script: 'export default { fetch() { return new Response("local D1"); } }',
    compatibilityDate: '2026-12-10',
    d1Databases: { DB: database },
  }));
  const DB = await cloud.getD1Database('DB');
  const migrations = new URL('../multiplayer/migrations/', import.meta.url);
  for (const filename of (await readdir(migrations)).filter(name => name.endsWith('.sql')).sort()) {
    const sql = await readFile(new URL(filename, migrations), 'utf8');
    // Keep CREATE TRIGGER bodies intact when making prepared D1 statements.
    // Their internal semicolons don't end the surrounding migration statement.
    const statements=[];
    let remaining=sql.replace(/^[ \t]*--.*$/gm,'').trim();
    while(remaining){
      const trigger=/^CREATE\s+TRIGGER\b/i.test(remaining);
      const end=trigger?/^END[ \t]*;/im.exec(remaining):null;
      if(trigger&&!end)throw new Error('Malformed trigger in '+filename);
      const semicolon=trigger?end.index+end[0].length-1:remaining.indexOf(';');
      if(semicolon===-1){statements.push(remaining);break;}
      if(remaining.slice(0,semicolon).trim())statements.push(remaining.slice(0,semicolon));
      remaining=remaining.slice(semicolon+1).trim();
    }
    if(statements.length)await DB.batch(statements.map(statement => DB.prepare(statement)));
  }
  const env = { DB, GOOGLE_CLIENT_ID: clientId };
  const fetch = (url, options, config = env) => worker.fetch(new Request(url, options), config);
  const credential = (subject, nonce, audience = clientId, expires = '5m') =>
    new SignJWT({ nonce }).setProtectedHeader({ alg: 'RS256', kid })
      .setIssuer('https://accounts.google.com').setAudience(audience).setSubject(subject)
      .setIssuedAt().setExpirationTime(expires).sign(privateKey);
  return { origin, clientId, DB, env, fetch, credential, dispose: () => cloud.dispose() };
}
