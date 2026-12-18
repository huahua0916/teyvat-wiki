import test from 'node:test';
import assert from 'node:assert/strict';
import { createWishSync } from '../server/lib/wish-sync.ts';
import { providerConfig } from '../server/lib/wish-provider.ts';

const env = { WISH_SYNC_CLIENT_ID: 'wiki-test', WISH_SYNC_ISSUER: 'https://adapter.example',
  WISH_SYNC_VERIFY_ORIGIN: 'https://consent.example', BETTER_AUTH_URL: 'https://wiki.example' };
const config = providerConfig(env)!;
const role = { uid: '123456789', nickname: '旅行者', server: '天空岛' };
const archive = { uid: role.uid, timezone: 8, list: [
  { id: '9007199254740992001', item_id: '10000037', time: '2026-12-12 20:20:10', gacha_type: '301' },
] };
const scan = { device_code: 'private-device', user_code: 'ABCD-1234', interval: 2, expires_in: 60,
  verification_uri_complete: 'https://consent.example/test?code=ABCD-1234' };
const grant = { access_token: 'private-token', token_type: 'Bearer', scope: 'wishes.read', expires_in: 120 };

function setup() {
  let time = 0;
  const calls: string[] = [];
  const results: (Response | Promise<Response>)[] = [];
  const handle = createWishSync(config, async (url, options) => {
    const path = new URL(String(url));
    assert.equal(path.origin, config.issuer);
    assert.equal(options?.redirect, 'error');
    assert.equal(new Headers(options?.headers).has('cookie'), false);
    calls.push(path.pathname);
    if (path.pathname.startsWith('/v1/'))
      assert.equal(new Headers(options?.headers).get('authorization'), 'Bearer private-token');
    if (path.pathname === '/oauth/device_authorization')
      assert.equal((options?.body as URLSearchParams).get('scope'), 'wishes.read');
    if (path.pathname === '/oauth/token')
      assert.equal((options?.body as URLSearchParams).get('device_code'), 'private-device');
    return results.shift()!;
  }, () => time);
  let cookie = '', flow = '';
  const post = async (body: object, cookies = cookie, origin = config.site) => {
    const res = await handle(new Request(config.site + '/api/wish-sync', {
      method: 'POST', headers: { origin, cookie: cookies, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }), '192.0.2.2');
    assert.match(res.headers.get('cache-control')!, /no-store/);
    const data = await res.json();
    assert.doesNotMatch(JSON.stringify(data), /private-|unexpected-field/);
    return { data, headers: res.headers, status: res.status };
  };
  const start = async () => {
    results.push(Response.json(scan));
    const { data, headers } = await post({ action: 'start' });
    assert.equal(data.state, 'scan');
    const setCookie = headers.get('set-cookie')!;
    assert.match(setCookie, /HttpOnly; SameSite=Strict; Secure/);
    cookie = setCookie.split(';')[0]!;
    flow = data.flow;
    return data;
  };
  const tick = (seconds: number) => { time += seconds * 1000; };
  const poll = (cookies?: string) => post({ action: 'poll', flow }, cookies);
  const read = (uid = role.uid) => post({ action: 'read', flow, uid });
  const cancel = () => post({ action: 'cancel', flow });
  const select = async () => {
    await start();
    tick(2);
    results.push(Response.json(grant), Response.json({ roles: [{ ...role, extra: 'unexpected-field' }] }));
    assert.deepEqual((await poll()).data, { state: 'select', roles: [role], lifetime: 120 });
  };
  return { tick, calls, results, post, start, poll, read, cancel, select };
}

test('scan stays disabled without a trusted HTTPS provider and has no default login service', async () => {
  assert.equal(providerConfig({}), undefined);
  assert.equal(providerConfig({ ...env, WISH_SYNC_ISSUER: 'http://adapter.example' }), undefined);
  assert.equal(providerConfig({ ...env, WISH_SYNC_VERIFY_ORIGIN: 'https://user@test.example/path' }), undefined);
  const disabled = createWishSync();
  const url = new Request(config.site + '/api/wish-sync');
  assert.deepEqual(await (await disabled(url, 'ip')).json(), { state: 'disabled' });
  assert.deepEqual(await (await createWishSync(config)(url, 'ip')).json(), { state: 'ready', host: 'consent.example' });
});

test('only the initiating browser can poll, the server enforces OAuth delays and returns one selected archive once', async () => {
  const s = setup();
  assert.equal((await s.start()).url, scan.verification_uri_complete);
  assert.equal((await s.poll('')).status, 410);
  assert.equal((await s.read()).status, 400);
  assert.equal((await s.poll()).data.wait, 2);
  assert.equal(s.calls.length, 1);
  s.results.push(Response.json({ error: 'authorization_pending' }, { status: 400 }),
    Response.json({ error: 'slow_down' }, { status: 400 }), Response.json(grant),
    Response.json({ roles: [role, { ...role, uid: '234567891' }] }));
  s.tick(2);
  assert.equal((await s.poll()).data.wait, 2);
  s.tick(2);
  assert.equal((await s.poll()).data.wait, 7);
  s.tick(1);
  assert.equal((await s.poll()).data.wait, 6);
  s.tick(6);
  assert.equal((await s.poll()).data.roles.length, 2);
  assert.equal((await s.read('345678912')).status, 400);
  s.results.push(Response.json({ hk4e: [{ ...archive, info: 'unexpected-field' }] }));
  assert.deepEqual((await s.read()).data, { state: 'preview', archive });
  assert.equal((await s.read()).status, 410);
  assert.equal(s.calls.at(-1), '/v1/roles/123456789/wishes');
});

test('cross-origin requests, unknown URL origins and client-provided login data are rejected', async () => {
  const s = setup();
  assert.equal((await s.post({ action: 'start' }, '', 'https://other.example')).status, 403);
  assert.equal((await s.post({ action: 'start', token: 'unexpected-field' })).status, 400);
  assert.equal((await s.post({ action: 'start', data: 'x'.repeat(520) })).status, 400);
  assert.equal(s.calls.length, 0);
  s.results.push(Response.json({ ...scan, verification_uri_complete: 'https://consent.example.other.example/' }));
  assert.equal((await s.post({ action: 'start' })).status, 422);
  for (let i = 0; i < 5; i++) { await s.start(); await s.cancel(); }
  assert.equal((await s.post({ action: 'start' })).status, 429);
});

test('expired, refused, and overly broad grants do not yield role data', async () => {
  const s = setup();
  await s.start();
  s.tick(61);
  assert.equal((await s.poll()).status, 410);
  for (const invalid of [{ error: 'access_denied' }, { ...grant, scope: 'wishes.read profile' },
    { ...grant, refresh_token: 'private-refresh' }]) {
    await s.start();
    s.tick(2);
    s.results.push(Response.json(invalid));
    assert.equal((await s.poll()).status, 422);
    assert.equal((await s.poll()).status, 410);
  }
  assert.ok(s.calls.every(path => !path.startsWith('/v1/')));
});

test('cancel during read discards late responses and duplicate submissions', async () => {
  const s = setup();
  await s.select();
  const pending = Promise.withResolvers<Response>();
  s.results.push(pending.promise);
  const request = s.read();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal((await s.read()).status, 409);
  assert.equal((await s.cancel()).data.state, 'cancelled');
  pending.resolve(Response.json({ hk4e: [archive] }));
  assert.equal((await request).status, 410);
  assert.equal((await s.poll()).status, 410);
});

test('wrong UIDs, unrelated accounts and invalid wish data are never previewed', async () => {
  const s = setup();
  for (const data of [[{ ...archive, uid: '888888888' }], [archive, archive], [{ ...archive, list: [] }]]) {
    await s.select();
    s.results.push(Response.json({ hk4e: data }));
    assert.equal((await s.read()).status, 422);
    assert.equal((await s.read()).status, 410);
  }
});
