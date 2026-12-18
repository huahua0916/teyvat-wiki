import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID, randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { getMigrations } from 'better-auth/db/migration';
import { createAccountAuth } from '../server/lib/auth.ts';
import { createArtifactStore } from '../server/lib/artifact-store.ts';
import { handleArtifactRequest } from '../server/lib/artifact-request.ts';
import { validateArtifact, toCalculatorArtifact, parseArtifactBackup, type ArtifactInput } from '../app/domain/my-artifacts.ts';
import { calculate, defaultBuild, defaultEnemy } from '../app/calculator/engine.ts';
import { fullLevelMainValue, prepareFullLevelArtifact } from '../app/domain/artifact-entry.ts';
import { mainStats } from '../app/domain/artifact-stats.ts';
import type { CharacterShowcase, CharacterShowcaseResult } from '../app/domain/character-showcase.ts';
import { artifactMainValue, planRolls, possibleUpgrades, resolveRoll } from '../app/domain/artifact-rolls.ts';
import { emptyFilters, formatAffix, matches, orderArtifacts, primaryStats, showcaseArtifacts, sortStats, upgradeMarkers } from '../app/domain/artifact-warehouse.ts';
const artifact = (): ArtifactInput => ({ id: randomUUID(), set: 'wanderer', slot: 0, rarity: 5, level: 20, main: { stat: 'hp', value: 4780 }, subs: [{ stat: 'cr', value: 10.5 }, { stat: 'cd', value: 21 }, { stat: 'atkPct', value: 5.8 }], note: '测试', locked: false });
test('warehouse uses the main stat for each level and preserves precise substat values', () => {
    for (const rank of [4,5]) for (let level = 0; level <= 4 * rank; level++)
        for (const stat of primaryStats) assert.ok(artifactMainValue(rank,level,stat) > 0);
    assert.equal(primaryStats.length,18);
    assert.equal(sortStats.length,19);
    assert.equal(artifactMainValue(5,16,'cd'),51.6);
    assert.equal(formatAffix({stat:'em',value:artifactMainValue(5,20,'em')}),'187');
    assert.equal(resolveRoll(5,0,'cr',7.8),undefined);
    assert.equal(resolveRoll(5,20,'cr',99.9),undefined);
    const crit = resolveRoll(5,20,'cr',7.8)!;
    assert.deepEqual(crit.counts,[1]);
    assert.equal(crit.affix.value,7.78);
    assert.deepEqual(resolveRoll(5,20,'cr',7.78),crit);
    assert.equal(formatAffix(crit.affix),'7.8%');
    assert.equal(resolveRoll(5,20,'em',47)?.affix.value,46.62);
    assert.equal(resolveRoll(5,20,'cd',21.8)?.affix.precision,'display');
    const clean = validateArtifact({...artifact(),subs:[{...crit.affix,upgrades:1}]});
    assert.deepEqual(toCalculatorArtifact(clean).subs[0],{...crit.affix,upgrades:1});
});
test('whole piece validation handles 3 or 4 starting stats and ambiguous upgrade counts', () => {
    assert.deepEqual(possibleUpgrades(4,0,2),[0]);
    assert.deepEqual(possibleUpgrades(4,16,4),[2,3]);
    assert.deepEqual(possibleUpgrades(5,0,3),[0]);
    assert.deepEqual(possibleUpgrades(5,4,3),[]);
    assert.deepEqual(possibleUpgrades(5,20,4),[4,5]);
    assert.equal(planRolls(5,20,[[1],[1],[1],[0]]).valid,false);
    assert.equal(planRolls(5,20,[[2],[2],[2],[0]]).valid,false);
    assert.equal(planRolls(5,20,[[1],[2],[1],[0]]).valid,true);
    const item = artifact();
    item.subs = [{stat:'cr',value:7.8},{stat:'cd',value:21.8},{stat:'atkPct',value:9.9},{stat:'er',value:5.2}];
    assert.deepEqual(upgradeMarkers(item),[1,undefined,1,0]);
    item.subs[0]!.value = 10.5;
    assert.deepEqual(upgradeMarkers(item),[2,2,1,0]);
});
test('UID import skips private or absent equipment, retains identical copies and deduplicates retries', async () => {
    const uid = '123456789';
    const gear:CharacterShowcase = {
        uid,at:'today',level:90,ascension:6,con:0,weaponId:15502,weaponLevel:90,weaponAscension:6,refine:1,
        artifacts:[{set:'blizzard',rarity:5,level:20,main:{stat:'hp',value:4780},
            subs:[{stat:'cr',value:7.78,shown:7.8,precision:'uid',upgrades:1}]},null,null,null,null],
    };
    const result:CharacterShowcaseResult = {uid,public:true,members:[
        {id:'1',name:'A',gear}, {id:'2',name:'B',gear:null}, {id:'3',name:'C',gear:structuredClone(gear)},
        {id:'4',name:'D',gear:{...gear,offShowcase:true}},
    ]};
    const batch = await showcaseArtifacts(result);
    assert.deepEqual(batch.map(x=>x.importIndex),[0,1]);
    assert.notEqual(batch[0]!.id,batch[1]!.id);
    assert.deepEqual(batch[0]!.subs,gear.artifacts[0]!.subs);
    gear.at = 'later';
    result.members.reverse();
    assert.deepEqual(await showcaseArtifacts(result),batch);
    assert.deepEqual(parseArtifactBackup(JSON.stringify({format:'teyvat-my-artifacts',version:1,items:batch})),batch);
    await assert.rejects(showcaseArtifacts({...result,members:[]}),/显示角色详情/);
});
test('filters and priority sorting respect full matches before individual values and preserve import order', () => {
    const base = {...artifact(),version:1,createdAt:'2026-01-01',updatedAt:'2026-01-01'};
    const a = {...base,importIndex:1,subs:base.subs.slice(0,2)};
    const b = {...base,importIndex:2,subs:base.subs.map(s=>s.stat==='cr'?{...s,value:3.9}:s)};
    const c = {...base,importIndex:0,subs:base.subs.slice(1)};
    const items = [a,b,c];
    assert.deepEqual(orderArtifacts(items,[]),[c,a,b]);
    assert.deepEqual(orderArtifacts(items,['cr','cd','atkPct']),[b,a,c]);
    assert.deepEqual(orderArtifacts(items,['atkPct','cr','cd']),[b,c,a]);
    assert.deepEqual(orderArtifacts(items,['cr']),[a,b,c]);
    const filters = emptyFilters();
    filters.subs = ['cr','atkPct'];
    assert.deepEqual(items.filter(x=>matches(x,filters)),[b]);
    filters.mode = 'any';
    assert.deepEqual(items.filter(x=>matches(x,filters)),items);
    filters.mains = ['atk'];
    assert.equal(matches(b,filters),false);
    filters.mains = ['hp'];
    filters.sets = ['blizzard'];
    assert.equal(matches(b,filters),false);
    assert.equal(matches(b,filters,true),true);
});
test('full-level entry covers every legal main stat at both supported rarities', () => {
    for (const rarity of [4, 5]) for (const [slot, stats] of mainStats.entries()) for (const stat of stats) {
        assert.ok(Number.isFinite(fullLevelMainValue(rarity, slot, stat)));
        assert.ok(fullLevelMainValue(rarity, slot, stat) > 0);
    }
    assert.equal(fullLevelMainValue(4, 0, 'hp'), 3571);
    assert.equal(fullLevelMainValue(5, 1, 'atk'), 311);
    assert.equal(fullLevelMainValue(4, 2, 'er'), 38.7);
    assert.equal(fullLevelMainValue(5, 2, 'er'), 51.8);
    assert.equal(fullLevelMainValue(4, 3, 'physical'), 43.5);
    assert.equal(fullLevelMainValue(5, 3, 'physical'), 58.3);
    assert.equal(fullLevelMainValue(4, 4, 'cr'), 23.2);
    assert.equal(fullLevelMainValue(5, 4, 'cr'), 31.1);
    assert.equal(fullLevelMainValue(4, 2, 'em'), 139);
    assert.equal(fullLevelMainValue(5, 2, 'em'), 187);
    assert.throws(() => fullLevelMainValue(3, 0, 'hp'), /四星/);
    assert.throws(() => fullLevelMainValue(5, 0, 'atk'), /主词条/);
});
test('entry derives level and main value without mutating a calculator draft, and requires four valid substats', () => {
    const input = artifact();
    input.level = 0;
    input.main.value = 100;
    input.subs.push({ stat: 'er', value: 5.8 });
    for (const rarity of [4, 5]) {
        const result = prepareFullLevelArtifact({ ...input, rarity });
        assert.equal(result.level, rarity === 5 ? 20 : 16);
        assert.equal(result.main.value, rarity === 5 ? 4780 : 3571);
    }
    assert.equal(input.level, 0);
    assert.equal(input.main.value, 100);
    assert.throws(() => prepareFullLevelArtifact(artifact()), /四条/);
    assert.throws(() => prepareFullLevelArtifact({ ...input, subs: [...input.subs.slice(0, 3), { stat: 'cr', value: 5 }] }), /重复/);
});
test('inventory validates slots, rarity, level, affixes and backup format', () => {
    const a = artifact();
    assert.deepEqual(validateArtifact(a), a);
    assert.throws(() => validateArtifact({ ...a, slot: 1 }), /主词条/);
    assert.throws(() => validateArtifact({ ...a, rarity: 3 }), /星级/);
    assert.throws(() => validateArtifact({ ...a, level: 21 }), /等级/);
    assert.throws(() => validateArtifact({ ...a, subs: [{ stat: 'hp', value: 100 }] }), /重复|相同/);
    assert.throws(() => validateArtifact({ ...a, subs: [{ stat: 'cr', value: 4 }, { stat: 'cr', value: 3 }] }), /重复/);
    assert.throws(() => validateArtifact({ ...a, main: { stat: 'hp', value: NaN } }), /主词条/);
    assert.throws(() => validateArtifact({ ...a, subs: [{ stat: 'cryo', value: 10 }] }), /副词条/);
    assert.deepEqual(parseArtifactBackup(JSON.stringify({ format: 'teyvat-my-artifacts', version: 1, items: [a] })), [a]);
    assert.throws(() => parseArtifactBackup(JSON.stringify({ format: 'teyvat-my-artifacts', version: 1, items: [a, a] })), /重复/);
    assert.throws(() => parseArtifactBackup('{'), /JSON/);
});
test('backup import accepts the two special two-star pieces only in their own slots', () => {
    for (const [set, allowedSlot] of [['10005', 1], ['10012', 2]] as const) {
        for (const [slot, stats] of mainStats.entries()) {
            const item = { ...artifact(), set, slot, rarity: 2, level: 0, main: { stat: stats[0]!, value: 1 }, subs: [] };
            const backup = JSON.stringify({ format: 'teyvat-my-artifacts', version: 1, items: [item] });
            if (slot === allowedSlot) assert.deepEqual(parseArtifactBackup(backup), [item]);
            else assert.throws(() => parseArtifactBackup(backup), /星级/);
        }
    }
});
test('calculator uses detached copies, supports fewer than four substats and changes damage', () => {
    const a = artifact();
    const copy = toCalculatorArtifact(a);
    assert.equal(copy.subs.length, 4);
    assert.equal(copy.subs[3]?.value, 0);
    const b = defaultBuild('test');
    const before = calculate(b, defaultEnemy());
    b.artifacts[0] = copy;
    const after = calculate(b, defaultEnemy());
    assert.equal(after.errors.length, 0);
    assert.notDeepEqual(after.rows, before.rows);
    copy.main.value = 100;
    copy.subs[0]!.value = 0;
    assert.equal(a.main.value, 4780);
    assert.equal(a.subs[0]!.value, 10.5);
});
test('authenticated inventory persists, isolates users, rejects CSRF and conflicts, imports idempotently', async (t) => {
    const dir = await mkdtemp(join(tmpdir(), 'teyvat-inventory-'));
    const config = { baseURL: 'http://127.0.0.1:3100', secret: randomBytes(48).toString('hex'), sqlitePath: join(dir, 'test.sqlite') };
    const instance = await createAccountAuth(config);
    await (await getMigrations(instance.auth.options)).runMigrations();
    let store = await createArtifactStore(config);
    t.after(async () => { await store.close(); await instance.close(); await rm(dir, { recursive: true, force: true }); });
    async function signup(name: string) { const res = await instance.auth.handler(new Request(config.baseURL + '/api/auth/sign-up/email', { method: 'POST', headers: { origin: config.baseURL, 'content-type': 'application/json' }, body: JSON.stringify({ email: name + '@example.test', password: 'Inventory-test-017!', name }) })); assert.equal(res.status, 200); return res.headers.getSetCookie().map(x => x.split(';')[0]).join('; '); }
    const first = await signup('First');
    const second = await signup('Second');
    const call = (method: string, cookie = '', body?: unknown, origin = config.baseURL) => handleArtifactRequest(instance.auth, store, new Request(config.baseURL + '/api/my-artifacts', { method, headers: { cookie, origin, 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }));
    assert.equal((await call('GET')).status, 401);
    const a = artifact();
    assert.equal((await call('POST', first, { items: [a] }, 'https://evil.example')).status, 403);
    assert.equal((await call('POST', first, { items: [{ ...a, level: 21 }] })).status, 400);
    assert.deepEqual(await (await call('POST', first, { items: [a] })).json(), { added: 1, skipped: 0 });
    assert.deepEqual(await (await call('POST', first, { items: [a] })).json(), { added: 0, skipped: 1 });
    assert.equal((await (await call('GET', second)).json()).items.length, 0);
    assert.equal((await call('PUT', second, { item: a, version: 1 })).status, 409);
    assert.equal((await call('DELETE', second, { id: a.id, version: 1 })).status, 409);
    let rows = (await (await call('GET', first)).json()).items;
    assert.equal(rows.length, 1);
    assert.equal(rows[0].version, 1);
    assert.equal((await call('PUT', first, { item: { ...a, locked: true }, version: 1 })).status, 200);
    assert.equal((await call('PUT', first, { item: a, version: 1 })).status, 409);
    assert.equal((await call('DELETE', first, { id: a.id, version: 2 })).status, 400);
    // Same record id in another account never grants access or overwrites the first user's copy.
    assert.equal((await call('POST', second, { items: [{ ...a, note: 'Other account' }] })).status, 200);
    assert.equal((await (await call('GET', first)).json()).items[0].note, '测试');
    const identical = { ...a, id: randomUUID() };
    assert.equal((await call('POST', first, { items: [identical] })).status, 200);
    await store.close();
    store = await createArtifactStore(config);
    rows = (await (await call('GET', first)).json()).items;
    assert.equal(rows.length, 2);
    const writes = await Promise.all([call('PUT', first, { item: { ...a, note: 'A' }, version: 2 }), call('PUT', first, { item: { ...a, note: 'B' }, version: 2 })]);
    assert.deepEqual(writes.map(x => x.status).sort(), [200, 409]);
    assert.equal((await call('DELETE', first, { id: a.id, version: 3 })).status, 200);
    assert.equal((await (await call('GET', second)).json()).items.length, 1);
    assert.match((await call('GET', first)).headers.get('cache-control') || '', /no-store/);
});
