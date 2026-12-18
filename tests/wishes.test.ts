import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { getMigrations } from 'better-auth/db/migration';
import { createAccountAuth } from '../server/lib/auth.ts';
import { createWishStore } from '../server/lib/wish-store.ts';
import { handleWishRequest } from '../server/lib/wish-request.ts';
import { analyzeWishes, changeWishes, exportWishes, mergeWishes, parseWishFile, readWishes, WishError, type Wish } from '../app/domain/wishes.ts';
import { exampleWishes } from '../app/domain/wish-example.ts';

const uid = '123456789';
const row = (id: string, item_id = '10000037', gacha_type: Wish['gacha_type'] = '301'): Wish =>
  ({ time: '2026-12-10 10:23:45', id, item_id, gacha_type });
const account = (list: Wish[]) => ({ uid, timezone: 8, list });

test('UIGF v4 multi-account import uses item IDs, preserves real pull order and strips unrelated game data', () => {
  const older = row('9007199254740992000');
  const newer = row('9007199254740992001', '11301', '400');
  const parsed = parseWishFile('\uFEFF' + JSON.stringify({
    info: { version: 'v4.2' }, hkrpg: [{ list: [] }],
    hk4e: [
      { ...account([newer, older, newer]), uid: 123456789 },
      { ...account([older]), uid: '1800000001' },
    ],
  }));
  const { library, changes } = mergeWishes([], parsed);
  assert.deepEqual(library[0]?.list, [older, newer]);
  assert.equal(library.length, 2);
  assert.deepEqual(changes.get(uid), { added: 2, duplicates: 1 });
  const backup = exportWishes(library);
  assert.equal(backup.info.version, 'v4.2');
  assert.equal(backup.hk4e[0]?.list[1]?.gacha_type, '400');
  assert.equal(backup.hk4e[0]?.list[1]?.uigf_gacha_type, '301');
  assert.equal(backup.hk4e[0]?.list[0]?.name, '甘雨');
  assert.deepEqual(readWishes(backup), library);
  assert.equal(mergeWishes(library, parsed).changes.get(uid)?.added, 0);
});

test('legacy simplified Chinese exports map names, convert timezone and deduplicate without rewriting history', () => {
  const old = readWishes({ info: { uid, uigf_version: 'v2.3' },
    list: [{ ...row('1'), item_id: '', name: '甘雨', ignored: 'anything' }] });
  assert.deepEqual(old, [account([row('1')])]);
  const utc = readWishes({ hk4e: [{ uid, timezone: 0, list: [
    { ...row('1'), time: '2026-12-10 02:23:45' }, { ...row('2'), time: '2026-12-10 23:30:30' },
  ] }] });
  const { library, changes } = mergeWishes(old, utc);
  assert.equal(library[0]?.list[1]?.time, '2026-12-11 07:30:30');
  assert.equal(changes.get(uid)?.duplicates, 1);
  assert.throws(() => mergeWishes(old, [account([row('1', '11301')])]), /不一致/);
  assert.equal(old[0]?.list.length, 1);
});

test('reject incomplete or malformed data, unsafe numeric IDs and links atomically', () => {
  for (const invalid of [
    { id: 1000000000000000000 }, { time: '2026-02-29 09:00:00' }, { id: '1e9' }, { uid: '998877665' },
    { item_id: '123456' }, { gacha_type: '999' }, { count: '2' }, { rank_type: '3' },
  ]) assert.throws(() => readWishes({ hk4e: [{ uid, timezone: 8, list: [row('1'), { ...row('2'), ...invalid }] }] }), WishError);
  for (const value of ['{}', 'https://example.com/', '{"hk4e":[]}', '{"list":[{}]}', 'null'])
    assert.throws(() => parseWishFile(value), WishError);
  assert.throws(() => readWishes({ hk4e: [exampleWishes()] }), /UID/);
});

test('import validates timezones and enforces limits across the entire archive', () => {
  const batch = account([row('1')]);
  for (const timezone of [false, [], '', 1.5, 15, -13]) {
    assert.throws(() => readWishes({ hk4e: [{ ...batch, timezone }] }), /时区/);
  }
  assert.throws(() => readWishes({ hk4e: [{ ...batch, list: Array(50001).fill(row('1')) }] }), /5 万抽/);
  const full = Array.from({ length: 20 }, (_, index) => ({ ...batch, uid: String(200000000 + index) }));
  assert.throws(() => mergeWishes(full, [batch]), /20 个 UID/);
  assert.equal(mergeWishes(full, [full[0]!]).library.length, 20);
});

test('character pools share pity while weapon, standard, chronicled and beginner pools remain separate', () => {
  const archive = account([
    row('1', '11301'), row('2'), row('3', '11401', '400'), row('4', '11301'), row('5', '10000016', '400'),
    row('6', '11301', '302'), row('7', '11301', '400'), row('8', '11301', '500'), row('9', '11401', '100'), row('10', '15502', '200'),
  ]);
  const reports = analyzeWishes(archive);
  assert.deepEqual(reports.map(p => p.rows.length), [6, 1, 1, 1, 1]);
  assert.deepEqual(reports[0]!.gold.map(g => g.interval), [null, 3]);
  assert.equal(reports[0]!.average, 3);
  assert.equal(reports[0]!.four, 1);
  assert.equal(reports[0]!.since, 1);
  assert.equal(reports[1]!.average, null);
  assert.equal(reports[3]!.since, 0);
  const gap = analyzeWishes(account([row('1'), ...Array.from({ length: 90 }, (_, i) => row(String(i + 2), '11301')), row('92')]))[0]!;
  assert.equal(gap.gap, true);
  assert.equal(gap.average, null);
});

test('local changes isolate UIDs and reject writes from a stale preview', () => {
  const a = account([row('1')]);
  const b = { ...a, uid: '198654321' };
  const saved = changeWishes({ library: [], revision: '' }, '', { add: [a, b] });
  assert.throws(() => changeWishes(saved, '', { remove: uid }), /重新载入/);
  assert.deepEqual(changeWishes(saved, saved.revision, { remove: uid }).library, [b]);
});

test('account storage validates session, origin and owner, isolates accounts and protects concurrent imports', async t => {
  const path = await mkdtemp(join(tmpdir(), 'teyvat-wish-'));
  const baseURL = 'http://127.0.0.1:3100';
  const config = { baseURL, sqlitePath: join(path, 'account.sqlite'), secret: randomBytes(40).toString('hex') };
  const auth = await createAccountAuth(config);
  await (await getMigrations(auth.auth.options)).runMigrations();
  const store = await createWishStore(config);
  t.after(async () => { await store.close(); await auth.close(); await rm(path, { recursive: true, force: true }); });
  const create = async (name: string) => {
    const response = await auth.auth.api.signUpEmail({ body: {
      email: name + '@example.org', name, password: randomBytes(24).toString('hex'),
    }, asResponse: true });
    assert.equal(response.status, 200);
    return { owner: (await response.json()).user.id, cookie: response.headers.get('set-cookie')!.split(';')[0]! };
  };
  const alice = await create('alice'), bob = await create('bob');
  const request = (cookie: string, data?: object, origin = baseURL, method = data ? 'POST' : 'GET') =>
    handleWishRequest(auth.auth, store, new Request(baseURL + '/api/my-wishes', {
      method, headers: { cookie, origin, 'content-type': 'application/json' }, body: data ? JSON.stringify(data) : undefined,
    }));
  assert.equal((await request('')).status, 401);
  const change = { owner: alice.owner, revision: '', add: [account([row('1')])] };
  assert.equal((await request(bob.cookie, change)).status, 409);
  assert.equal((await request(alice.cookie, change, 'https://example.org')).status, 403);
  assert.equal((await request(alice.cookie, { ...change, add: [] })).status, 409);
  const results = await Promise.all([request(alice.cookie, change), request(alice.cookie, change)]);
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
  const response = await request(alice.cookie);
  assert.match(response.headers.get('Cache-Control')!, /no-store/);
  const saved = await response.json();
  assert.deepEqual(saved.library, change.add);
  assert.deepEqual((await (await request(bob.cookie)).json()).library, []);
  const del = await request(alice.cookie, { owner: alice.owner, revision: saved.revision, remove: uid }, baseURL, 'DELETE');
  assert.equal(del.status, 200);
  assert.deepEqual((await del.json()).library, []);
});
