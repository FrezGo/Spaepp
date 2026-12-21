import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import WebSocket from 'ws';
import { buildApp, redactUrl } from '../src/app.js';
import { hashToken } from '../src/auth.js';

const dirs = [];
after(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

async function start(opts = {}) {
  const app = buildApp({ registrationCode: 'FAMILIE', ...opts });
  await app.listen({ port: 0, host: '127.0.0.1' });
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const call = async (method, path, { token, body, headers = {} } = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: {
        ...(body ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, data: await res.json() };
  };
  const register = async (name) =>
    (await call('POST', '/api/auth/register', { body: { name, email: `${name}@test.de`, password: 'geheim123', registrationCode: 'FAMILIE' } })).data;
  return { app, base, call, register };
}

test('login is blocked after too many wrong passwords, per e-mail', async () => {
  const { app, call, register } = await start({ limits: { loginPerEmail: { max: 3, windowMs: 60_000 } } });
  await register('anna');
  for (let i = 0; i < 3; i++) {
    assert.equal((await call('POST', '/api/auth/login', { body: { email: 'anna@test.de', password: 'falsch!!' } })).status, 401);
  }
  const blocked = await call('POST', '/api/auth/login', { body: { email: 'anna@test.de', password: 'geheim123' } });
  assert.equal(blocked.status, 429);
  assert.match(blocked.data.error, /Zu viele Fehlversuche/);
  // Andere Konten sind nicht betroffen
  await register('ben');
  assert.equal((await call('POST', '/api/auth/login', { body: { email: 'ben@test.de', password: 'geheim123' } })).status, 200);
  await app.close();
});

test('login is blocked per IP across e-mails (Cloudflare IP header)', async () => {
  const { app, call } = await start({ limits: { loginPerIp: { max: 2, windowMs: 60_000 } } });
  const h = { 'cf-connecting-ip': '203.0.113.5' };
  assert.equal((await call('POST', '/api/auth/login', { headers: h, body: { email: 'a@x.de', password: 'x' } })).status, 401);
  assert.equal((await call('POST', '/api/auth/login', { headers: h, body: { email: 'b@x.de', password: 'x' } })).status, 401);
  assert.equal((await call('POST', '/api/auth/login', { headers: h, body: { email: 'c@x.de', password: 'x' } })).status, 429);
  assert.equal((await call('POST', '/api/auth/login', { headers: { 'cf-connecting-ip': '203.0.113.6' }, body: { email: 'c@x.de', password: 'x' } })).status, 401);
  await app.close();
});

test('wrong registration codes are limited', async () => {
  const { app, call } = await start({ limits: { registerPerIp: { max: 2, windowMs: 60_000 } } });
  const body = { name: 'X', email: 'x@test.de', password: 'geheim123', registrationCode: 'nein' };
  assert.equal((await call('POST', '/api/auth/register', { body })).status, 403);
  assert.equal((await call('POST', '/api/auth/register', { body })).status, 403);
  assert.equal((await call('POST', '/api/auth/register', { body: { ...body, registrationCode: 'FAMILIE' } })).status, 429);
  await app.close();
});

test('wrong invite codes are limited per user', async () => {
  const { app, call, register } = await start({ limits: { invitePerUser: { max: 2, windowMs: 60_000 } } });
  const { token } = await register('carl');
  assert.equal((await call('POST', '/api/invites/AAAAAAAA/accept', { token })).status, 404);
  assert.equal((await call('POST', '/api/invites/BBBBBBBB/accept', { token })).status, 404);
  assert.equal((await call('POST', '/api/invites/CCCCCCCC/accept', { token })).status, 429);
  await app.close();
});

test('tokens are stored hashed, old plain tokens keep working, logout-all ends every session', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'spaepp-sec-'));
  dirs.push(dir);
  const dbPath = join(dir, 'spaepp.db');
  let s = await start({ dbPath });
  const { token, user } = await s.register('dora');
  await s.app.close();

  let raw = new DatabaseSync(dbPath);
  assert.equal(raw.prepare('SELECT token FROM sessions').get().token, hashToken(token));
  // Alte Datenbank simulieren: Token im Klartext
  raw.prepare('INSERT INTO sessions (token, user_id, last_used_at) VALUES (?, ?, datetime(\'now\'))').run('altes-token-im-klartext-43-zeichen-lang-xyz', user.id);
  raw.close();

  s = await start({ dbPath });
  assert.equal((await s.call('GET', '/api/me', { token: 'altes-token-im-klartext-43-zeichen-lang-xyz' })).status, 200);
  assert.equal((await s.call('GET', '/api/me', { token })).status, 200);
  assert.equal((await s.call('POST', '/api/auth/logout-all', { token })).status, 200);
  assert.equal((await s.call('GET', '/api/me', { token })).status, 401);
  assert.equal((await s.call('GET', '/api/me', { token: 'altes-token-im-klartext-43-zeichen-lang-xyz' })).status, 401);
  await s.app.close();
});

test('sessions unused for over 180 days expire', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'spaepp-sec-'));
  dirs.push(dir);
  const dbPath = join(dir, 'spaepp.db');
  const s = await start({ dbPath });
  const { token } = await s.register('emil');
  s.app.db.prepare("UPDATE sessions SET last_used_at = datetime('now', '-181 days')").run();
  assert.equal((await s.call('GET', '/api/me', { token })).status, 401);
  await s.app.close();
});

test('websocket: token as first message, legacy query token still works, bad auth is rejected', async () => {
  const { app, base, register } = await start();
  const { token, user } = await register('fritz');
  const wsBase = `${base.replace('http', 'ws')}/api/ws`;

  const viaMessage = new WebSocket(wsBase);
  viaMessage.on('open', () => viaMessage.send(JSON.stringify({ type: 'auth', token })));
  const hello = await new Promise((resolve) => viaMessage.on('message', (m) => resolve(JSON.parse(m))));
  assert.deepEqual(hello, { type: 'hello', userId: user.id });
  viaMessage.send('ping');
  const pong = await new Promise((resolve) => viaMessage.once('message', (m) => resolve(JSON.parse(m))));
  assert.equal(pong.type, 'pong');
  viaMessage.close();

  const legacy = new WebSocket(`${wsBase}?token=${token}`);
  const legacyHello = await new Promise((resolve) => legacy.on('message', (m) => resolve(JSON.parse(m))));
  assert.equal(legacyHello.type, 'hello');
  legacy.close();

  const bad = new WebSocket(wsBase);
  bad.on('open', () => bad.send(JSON.stringify({ type: 'auth', token: 'falsch' })));
  assert.equal(await new Promise((resolve) => bad.on('close', (c) => resolve(c))), 4401);
  await app.close();
});

test('tokens are removed from logged URLs', () => {
  assert.equal(redactUrl('/api/ws?token=abc123'), '/api/ws?token=***');
  assert.equal(redactUrl('/api/ws?x=1&token=abc&y=2'), '/api/ws?x=1&token=***&y=2');
  assert.equal(redactUrl('/api/lists'), '/api/lists');
});
