// Starts the server on a spare port and checks the production basics: health, headers, gzip, host guard, rate limit, config.
const {spawn} = require('child_process'), assert = require('assert'), path = require('path');
const PORT = 5999, base = `http://127.0.0.1:${PORT}`;
const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {env: {...process.env, PORT, HOST: '127.0.0.1', SUPABASE_URL: 'https://x.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'k'}, stdio: 'ignore'});
(async () => {
  for (let i = 0; i < 40; i++) { try { await fetch(base + '/healthz'); break } catch (e) { await new Promise(r => setTimeout(r, 100)) } }
  const h = await fetch(base + '/healthz'); assert.equal(h.status, 200);
  const idx = await fetch(base + '/'); assert.equal(idx.status, 200);
  assert(/script-src 'self'/.test(idx.headers.get('content-security-policy')), 'CSP missing');
  assert.equal(idx.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(idx.headers.get('content-encoding'), 'gzip');
  assert.equal((await fetch(base + '/', {headers: {'if-none-match': idx.headers.get('etag')}})).status, 304);
  assert.equal((await fetch(base + '/.env')).status, 404);
  assert.equal((await fetch(base + '/server.js')).status, 404);
  assert.equal((await fetch(base + '/test/layout.test.js')).status, 404);
  assert.equal((await fetch(base + '/src/player.js')).status, 200);
  const cfg = await (await fetch(base + '/api/config')).json(); assert.equal(cfg.supabase.url, 'https://x.supabase.co');
  const evil = await new Promise(ok => require('http').get({host: '127.0.0.1', port: PORT, path: '/api/config', headers: {host: 'evil.example'}}, r => { r.resume(); ok(r.statusCode) }));
  assert.equal(evil, 403);
  let n = 0; for (let i = 0; i < 25; i++) if ((await fetch(base + '/api/llm', {method: 'POST', headers: {'content-type': 'application/json'}, body: '{}'})).status === 429) n++;
  assert(n > 0, 'rate limit never tripped');
  const post = (p, b) => fetch(base + p, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(b)});
  assert.equal((await post('/api/decide', {})).status, 400);                                   // bad body (or Jev not configured): never a 500
  assert.equal((await post('/api/decide', {state: 'x', questions: [{type: 'choice', options: []}]})).status, 400);
  assert.equal((await post('/api/decisionlog', {x: 1})).status, 200);                           // dev only; removes nothing
  const cfg2 = await (await fetch(base + '/api/config')).json(); assert.equal(typeof cfg2.jev, 'boolean'); assert.equal(typeof cfg2.dev, 'boolean');
  console.log('smoke ok'); srv.kill();
})().catch(e => { console.error('smoke FAILED:', e.message); srv.kill(); process.exit(1) });
