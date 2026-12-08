const test = require('node:test');
const assert = require('node:assert');
const { openDb } = require('../db');
const { createApp } = require('../server');

let server, base;
test.before(async () => {
  server = createApp(openDb(':memory:')).listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => server.close());

async function login(email) {
  const res = await fetch(`${base}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) });
  return res.headers.get('set-cookie').split(';')[0];
}
const call = (cookie, path, method = 'GET', body) => fetch(base + path, {
  method, headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body),
});
const upload = (cookie, name, content) => {
  const fd = new FormData(); fd.append('file', new Blob([content]), name);
  return fetch(`${base}/api/import`, { method: 'POST', headers: { Cookie: cookie }, body: fd });
};

test('sharing flow: private until shared, then visible, editable and distinguishable', async () => {
  const alice = await login('alice@ajaia.test');
  const bob = await login('bob@ajaia.test');
  const { id } = await (await call(alice, '/api/docs', 'POST', { title: 'Plan' })).json();

  assert.strictEqual((await call(bob, `/api/docs/${id}`)).status, 404, 'unshared doc is hidden');
  assert.strictEqual((await call(bob, `/api/docs/${id}/share`, 'POST', { email: 'carol@ajaia.test' })).status, 404);

  const shared = await call(alice, `/api/docs/${id}/share`, 'POST', { email: 'bob@ajaia.test', role: 'viewer' });
  assert.strictEqual(shared.status, 200);

  const list = await (await call(bob, '/api/docs')).json();
  assert.strictEqual(list.owned.length, 0);
  assert.strictEqual(list.shared[0].title, 'Plan');
  assert.strictEqual(list.shared[0].owner_name, 'Alice Rao');

  assert.strictEqual((await call(bob, `/api/docs/${id}`, 'PATCH', { content: '<p>x</p>' })).status, 403, 'viewer cannot edit');
  await call(alice, `/api/docs/${id}/share`, 'POST', { email: 'bob@ajaia.test', role: 'editor' });
  assert.strictEqual((await call(bob, `/api/docs/${id}`, 'PATCH', { content: '<p>from bob</p>' })).status, 200);
  assert.match((await (await call(alice, `/api/docs/${id}`)).json()).content, /from bob/);
  assert.strictEqual((await call(bob, `/api/docs/${id}`, 'DELETE')).status, 403, 'editor cannot delete');
});

test('validation: empty title, unauthenticated access, content is sanitized', async () => {
  const alice = await login('alice@ajaia.test');
  const { id } = await (await call(alice, '/api/docs', 'POST', {})).json();
  assert.strictEqual((await call(alice, `/api/docs/${id}`, 'PATCH', { title: '   ' })).status, 400);
  assert.strictEqual((await fetch(`${base}/api/docs`)).status, 401);
  await call(alice, `/api/docs/${id}`, 'PATCH', { content: '<p>hi<script>alert(1)</script></p><img src=x onerror=alert(1)>' });
  const saved = (await (await call(alice, `/api/docs/${id}`)).json()).content;
  assert.ok(!/script|onerror|<img/i.test(saved));
});

test('import: markdown becomes formatted doc, bad types and empty uploads are rejected', async () => {
  const alice = await login('alice@ajaia.test');
  const ok = await upload(alice, 'notes.md', '# Heading\n\n- one\n- two\n');
  assert.strictEqual(ok.status, 201);
  const doc = await (await call(alice, `/api/docs/${(await ok.json()).id}`)).json();
  assert.strictEqual(doc.title, 'notes');
  assert.match(doc.content, /<h1>Heading<\/h1>/);
  assert.match(doc.content, /<li>one<\/li>/);

  const txt = await upload(alice, 'a.txt', 'line one\n\nline <b>two</b>');
  assert.match((await (await call(alice, `/api/docs/${(await txt.json()).id}`)).json()).content, /&lt;b&gt;/);

  assert.strictEqual((await upload(alice, 'virus.exe', 'x')).status, 400);
  assert.strictEqual((await upload(alice, 'broken.docx', 'not a zip')).status, 400);
});
