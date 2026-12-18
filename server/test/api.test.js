import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { buildApp } from '../src/app.js';

let app;
let base;

before(async () => {
  app = buildApp({ registrationCode: 'FAMILIE' });
  await app.listen({ port: 0, host: '127.0.0.1' });
  base = `http://127.0.0.1:${app.server.address().port}`;
});

after(() => app.close());

async function call(method, path, { token, body } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json() };
}

async function register(name) {
  const r = await call('POST', '/api/auth/register', {
    body: { name, email: `${name}@test.de`, password: 'geheim123', registrationCode: 'FAMILIE' },
  });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  return r.data;
}

test('registration needs the registration code', async () => {
  const r = await call('POST', '/api/auth/register', {
    body: { name: 'X', email: 'x@test.de', password: 'geheim123', registrationCode: 'falsch' },
  });
  assert.equal(r.status, 403);
});

test('login works and wrong password fails', async () => {
  await register('lena');
  const ok = await call('POST', '/api/auth/login', { body: { email: 'LENA@test.de', password: 'geheim123' } });
  assert.equal(ok.status, 200);
  const bad = await call('POST', '/api/auth/login', { body: { email: 'lena@test.de', password: 'falsch123' } });
  assert.equal(bad.status, 401);
});

test('shared list: invite, sync items over websocket, permissions', async () => {
  const anna = await register('anna');
  const ben = await register('ben');
  const carl = await register('carl');

  const created = await call('POST', '/api/lists', {
    token: anna.token,
    body: { name: 'Wocheneinkauf', location: { label: 'Zuhause', lat: 52.52, lng: 13.405 } },
  });
  assert.equal(created.status, 201);
  const listId = created.data.list.id;
  assert.deepEqual(created.data.list.location, { label: 'Zuhause', lat: 52.52, lng: 13.405 });

  // Carl is not a member and must not see it.
  assert.equal((await call('GET', `/api/lists/${listId}`, { token: carl.token })).status, 404);

  const invite = await call('POST', `/api/lists/${listId}/invites`, { token: anna.token });
  assert.match(invite.data.code, /^[A-Z0-9]{8}$/);
  const accepted = await call('POST', `/api/invites/${invite.data.code.toLowerCase()}/accept`, { token: ben.token });
  assert.equal(accepted.status, 200);

  // Ben listens for realtime updates.
  const ws = new WebSocket(`${base.replace('http', 'ws')}/api/ws?token=${ben.token}`);
  const messages = [];
  await new Promise((resolve) => ws.on('message', (m) => { messages.push(JSON.parse(m)); if (messages.length === 1) resolve(); }));
  assert.equal(messages[0].type, 'hello');

  const added = await call('POST', `/api/lists/${listId}/items`, { token: anna.token, body: { name: 'Milch', quantity: '2 l' } });
  assert.equal(added.status, 201);
  await new Promise((r) => setTimeout(r, 100));
  const pushed = messages.find((m) => m.type === 'item.upserted');
  assert.equal(pushed?.item.name, 'Milch');
  assert.equal(pushed.listId, listId);

  const checked = await call('PATCH', `/api/items/${added.data.item.id}`, { token: ben.token, body: { checked: true } });
  assert.equal(checked.data.item.checked, true);
  assert.equal(checked.data.item.checkedBy, ben.user.id);
  assert.ok(checked.data.item.checkedAt);
  await new Promise((r) => setTimeout(r, 100));
  const liveCheck = messages.filter((m) => m.type === 'item.upserted').at(-1);
  assert.equal(liveCheck.item.checked, true);
  assert.equal(liveCheck.item.checkedBy, ben.user.id);

  // Renaming keeps who checked it; unchecking clears it.
  const renamed = await call('PATCH', `/api/items/${added.data.item.id}`, { token: anna.token, body: { name: 'Hafermilch' } });
  assert.equal(renamed.data.item.checkedBy, ben.user.id);
  const unchecked = await call('PATCH', `/api/items/${added.data.item.id}`, { token: anna.token, body: { checked: false } });
  assert.equal(unchecked.data.item.checkedBy, null);
  assert.equal(unchecked.data.item.checkedAt, null);

  // Heartbeat: the app sends "ping" after waking up and expects a "pong".
  ws.send('ping');
  await new Promise((r) => setTimeout(r, 100));
  assert.ok(messages.some((m) => m.type === 'pong'));

  assert.equal((await call('PATCH', `/api/items/${added.data.item.id}`, { token: carl.token, body: { checked: false } })).status, 404);

  // Each list has exactly one location; changing it replaces it.
  const moved = await call('PATCH', `/api/lists/${listId}`, { token: ben.token, body: { location: { label: 'Büro', lat: 48.1, lng: 11.6 } } });
  assert.deepEqual(moved.data.list.location, { label: 'Büro', lat: 48.1, lng: 11.6 });

  const detail = await call('GET', `/api/lists/${listId}`, { token: ben.token });
  assert.equal(detail.data.members.length, 2);
  assert.equal(detail.data.items.length, 1);

  // Only the owner deletes.
  assert.equal((await call('DELETE', `/api/lists/${listId}`, { token: ben.token })).status, 403);
  assert.equal((await call('DELETE', `/api/lists/${listId}`, { token: anna.token })).status, 200);
  await new Promise((r) => setTimeout(r, 100));
  assert.ok(messages.some((m) => m.type === 'list.deleted' && m.listId === listId));
  ws.close();
});

test('websocket rejects missing token', async () => {
  const ws = new WebSocket(`${base.replace('http', 'ws')}/api/ws?token=nope`);
  const code = await new Promise((resolve) => ws.on('close', (c) => resolve(c)));
  assert.equal(code, 4401);
});

test('invite validity can be chosen', async () => {
  const owner = await register('olga');
  const guest = await register('gustav');
  const listId = (await call('POST', '/api/lists', { token: owner.token, body: { name: 'Party' } })).data.list.id;
  const hours = (iso) => (new Date(iso) - Date.now()) / 3600_000;

  const standard = await call('POST', `/api/lists/${listId}/invites`, { token: owner.token });
  assert.ok(Math.abs(hours(standard.data.expiresAt) - 7 * 24) < 1);

  const oneDay = await call('POST', `/api/lists/${listId}/invites`, { token: owner.token, body: { days: 1 } });
  assert.equal(oneDay.status, 200);
  assert.ok(Math.abs(hours(oneDay.data.expiresAt) - 24) < 1);

  const forever = await call('POST', `/api/lists/${listId}/invites`, { token: owner.token, body: { days: null } });
  assert.equal(forever.status, 200);
  assert.equal(forever.data.expiresAt, null);

  for (const days of [0, -3, 1.5, 366, 'sieben']) {
    const bad = await call('POST', `/api/lists/${listId}/invites`, { token: owner.token, body: { days } });
    assert.equal(bad.status, 400, `days=${days}`);
  }

  // An expired code is refused, a never-expiring one still works.
  app.db.prepare('UPDATE invites SET expires_at = ? WHERE code = ?').run('2000-01-01T00:00:00.000Z', oneDay.data.code);
  assert.equal((await call('POST', `/api/invites/${oneDay.data.code}/accept`, { token: guest.token })).status, 404);
  assert.equal((await call('POST', `/api/invites/${forever.data.code}/accept`, { token: guest.token })).status, 200);
});
