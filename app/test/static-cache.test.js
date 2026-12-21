import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startServer } from './helpers.js';

let server;
before(async () => {
  server = await startServer(13400);
});
after(() => server?.stop());

test('arquivos do site levam ETag e, sem mudança, voltam 304 sem corpo', async () => {
  for (const p of ['/static/room.js', '/vendor/livekit-client.esm.mjs', '/']) {
    const first = await fetch(server.url + p);
    assert.equal(first.status, 200, p);
    assert.equal(first.headers.get('cache-control'), 'no-cache', p);
    const etag = first.headers.get('etag');
    assert.match(etag ?? '', /^"[\w-]{22}"$/, p);
    const body = await first.arrayBuffer();
    assert.ok(body.byteLength > 0, p);

    const again = await fetch(server.url + p, { headers: { 'If-None-Match': etag } });
    assert.equal(again.status, 304, p);
    assert.equal(again.headers.get('etag'), etag, p);
    assert.equal((await again.arrayBuffer()).byteLength, 0, p);
  }
});

test('ETag fraco (W/, de proxies que comprimem) e lista também valem; ETag velho recebe o arquivo', async () => {
  const etag = (await fetch(`${server.url}/static/room.js`)).headers.get('etag');
  const weak = await fetch(`${server.url}/static/room.js`, { headers: { 'If-None-Match': `"velho", W/${etag}` } });
  assert.equal(weak.status, 304);
  const stale = await fetch(`${server.url}/static/room.js`, { headers: { 'If-None-Match': '"velho"' } });
  assert.equal(stale.status, 200);
  assert.ok((await stale.arrayBuffer()).byteLength > 0);
});

test('arquivo que não existe continua 404', async () => {
  const res = await fetch(`${server.url}/static/nao-existe.js`);
  assert.equal(res.status, 404);
});
