import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID, randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { getMigrations } from 'better-auth/db/migration';
import { createAccountAuth } from '../server/lib/auth.ts';
import { createCharacterStore } from '../server/lib/character-store.ts';
import { createArtifactStore } from '../server/lib/artifact-store.ts';
import { handleCharacterRequest } from '../server/lib/character-request.ts';
import { validateCharacter, validatePlan, planToCalculator, calculatorToPlan, parseCharacterBackup, prepareShowcaseRoster, GANYU_ID, PLAN_LIMIT, type CharacterPlan } from '../app/domain/my-characters.ts';
import { fullLevelMainValue } from '../app/domain/artifact-entry.ts';
import { mainStats, subStats } from '../app/domain/artifact-stats.ts';
import { calculate, defaultBuild, defaultEnemy } from '../app/calculator/engine.ts';
import { normalizeShowcase } from '../app/domain/normalize-showcase.ts';
import { readMissingNicknames } from '../app/services/public-showcase.ts';
import { showcaseAccounts, showcaseChanges, showcaseRosters } from '../app/domain/my-characters.ts';

test('showcase feedback reports new names and equipment or panel changes only', () => {
  const gear = {uid:'123456789', at:'first', level:90, ascension:6, con:0, weaponId:15502,
    weaponLevel:90, weaponAscension:6, refine:1, artifacts:Array(5).fill(null), panel:{atk:2000,hp:15000}};
  const [amber, ganyu] = showcaseRosters([
    {id:'10000021',plans:[],showcase:gear}, {id:GANYU_ID,plans:[],showcase:gear},
  ]).get(gear.uid)!;
  const before = [ganyu!, amber!];
  const moved = {...ganyu!,gear:{...gear,at:'later',nickname:'旅人',rosterPosition:1,panel:{hp:15000,atk:2000}}};
  const retained = {...amber!,gear:{...gear,offShowcase:true}};
  assert.deepEqual(showcaseChanges(before, [retained, moved]), {roles:[],updated:[]});
  assert.deepEqual(showcaseChanges([retained, moved], before), {roles:[],updated:[]});
  const equipment = {...ganyu!,gear:{...gear,weaponId:15507}};
  assert.deepEqual(showcaseChanges([ganyu!], [equipment, amber!]), {roles:['安柏'],updated:['甘雨']});
  const panel = {...amber!,gear:{...gear,panel:{...gear.panel,atk:2123}}};
  assert.deepEqual(showcaseChanges(before, [panel, ganyu!]), {roles:[],updated:['安柏']});
  assert.deepEqual(showcaseChanges([{...ganyu!,gear:{...gear,panel:undefined}}], [ganyu!]),
    {roles:[],updated:['甘雨']});
});

test('UID lists share one saved order, nickname and roster per UID across different characters', () => {
  const gear = { uid:'123456789', uidAddedAt:2, at:'2026-12-22', level:90, ascension:6, con:0,
    weaponId:15502, weaponLevel:90, weaponAscension:6, refine:1, artifacts:Array(5).fill(null) };
  const other = { ...gear, uid:'987654321', nickname:'清心', uidAddedAt:1, weaponId:15507 };
  const groups = showcaseRosters([
    { id:GANYU_ID, plans:[], showcase:{ ...gear, rosterPosition:0, offShowcase:true }, otherShowcases:[other] },
    { id:'10000021', plans:[], showcase:{ ...gear, rosterPosition:2, nickname:'远行' } },
    { id:'10000022', plans:[] },
  ]);
  assert.deepEqual(showcaseAccounts(groups).map(a => [a.uid, a.nickname]), [[other.uid, '清心'],[gear.uid,'远行']]);
  assert.deepEqual(groups.get(gear.uid)?.map(m => m.character.id), ['10000021', GANYU_ID]);
  assert.equal(groups.get(other.uid)?.[0]?.gear.weaponId, 15507);
});
const plan = (name='融化配装',rarity=5): CharacterPlan => ({id:randomUUID(),name,artifacts:mainStats.map((stats,slot)=>({id:randomUUID(),set:'wanderer',slot,rarity,level:rarity===5?20:16,main:{stat:stats[0]!,value:fullLevelMainValue(rarity,slot,stats[0]!)},subs:subStats.filter(s=>s!==stats[0]).slice(0,4).map(stat=>({stat,value:5})),note:'',locked:false}))});
test('character plans validate identity, all five slots, names and limits',()=>{
  const p=plan();
  assert.deepEqual(validateCharacter({id:GANYU_ID,plans:[p]}),{id:GANYU_ID,plans:[p]});
  assert.deepEqual(validateCharacter({id:GANYU_ID,plans:[]}),{id:GANYU_ID,plans:[]});
  assert.throws(()=>validateCharacter({id:'11401',plans:[]}),/角色/);
  assert.throws(()=>validatePlan({...p,artifacts:p.artifacts.slice(0,4)}),/五个/);
  assert.throws(()=>validatePlan({...p,artifacts:[p.artifacts[1],p.artifacts[0],...p.artifacts.slice(2)]}),/部位/);
  assert.throws(()=>validatePlan({...p,name:'   '}),/名称/);
  assert.throws(()=>validatePlan({...p,name:'长'.repeat(31)}),/名称/);
  assert.throws(()=>validateCharacter({id:GANYU_ID,plans:[p,p]}),/编号/);
  assert.throws(()=>validateCharacter({id:GANYU_ID,plans:[p,{...p,id:randomUUID(),name:' 融化配装 '}]}),/名称/);
  assert.throws(()=>validateCharacter({id:GANYU_ID,plans:Array.from({length:PLAN_LIMIT+1},(_,i)=>plan('方案'+i))}),/20/);
  const clean=validatePlan(p);clean.artifacts[0]!.subs[0]!.value=100;
  assert.equal(p.artifacts[0]!.subs[0]!.value,5);
});
test('calculator accepts known characters, detached snapshots, four/five star round trips and rejects incomplete drafts',()=>{
  for(const rarity of [4,5]){
    const p=plan('配装',rarity);const a=planToCalculator(GANYU_ID,p);
    const b=defaultBuild();b.artifacts=a;
    assert.equal(calculate(b,defaultEnemy()).errors.length,0);
    const saved=calculatorToPlan('再保存',a,randomUUID());
    assert.deepEqual(saved.artifacts.map(x=>[x.rarity,x.level,x.main,x.subs]),p.artifacts.map(x=>[x.rarity,x.level,x.main,x.subs]));
    a[0]!.main.value=1;assert.equal(p.artifacts[0]!.main.value,rarity===5?4780:3571);
    assert.throws(()=>calculatorToPlan('无效',a,randomUUID()),/主词条/);
  }
  const other = plan();
  assert.deepEqual(planToCalculator('10000089',other),planToCalculator(GANYU_ID,other));
  assert.throws(()=>planToCalculator('missing',other),/无法识别/);
  assert.throws(()=>calculatorToPlan('空白',defaultBuild().artifacts,randomUUID()),/具体套装/);
});
test('backup keeps all character plans and rejects duplicates/malformed data',()=>{
  const items=[{id:GANYU_ID,plans:[plan('融化'),plan('冻结')]}];
  assert.deepEqual(parseCharacterBackup(JSON.stringify({format:'teyvat-my-characters',version:1,items})),items);
  assert.throws(()=>parseCharacterBackup('{}'),/格式/);
  assert.throws(()=>parseCharacterBackup(JSON.stringify({format:'teyvat-my-characters',version:1,items:[...items,...items]})),/重复/);
});
test('showcase preserves player names and import order across refreshes and old backups', () => {
  const uid = '1280347562';
  const nickname = '想和甘雨一起在璃月港看海灯节的烟花';
  const {members} = normalizeShowcase({
    uid, playerInfo:{nickname:' '+nickname+' '}, avatarInfoList:[{
      avatarId: Number(GANYU_ID), propMap:{4001:{ival:'90'}}, skillLevelMap:{}, fightPropMap:{},
      equipList:[{itemId:15502,weapon:{level:90,promoteLevel:6},flat:{equipType:'EQUIP_WEAPON',rankLevel:5}}],
    }],
  }, uid);
  const gear = members[0]!.gear!;
  assert.equal(gear.nickname, nickname);
  const first = {id:GANYU_ID,plans:[],showcase:gear};
  const old = validateCharacter({...first,showcase:{...gear,nickname:undefined,uidAddedAt:42}});
  const updated = prepareShowcaseRoster([old], [first], uid);
  assert.equal(updated[0]!.showcase?.uidAddedAt,42);
  assert.equal(updated[0]!.showcase?.nickname,nickname);
  const saved = parseCharacterBackup(JSON.stringify({format:'teyvat-my-characters',version:1,items:updated}));
  const next = prepareShowcaseRoster(saved, [{...old,id:'10000021'}], uid);
  assert.deepEqual(next.map(item=>item.showcase?.nickname),[nickname,nickname]);
  assert.equal(next[1]!.showcase?.offShowcase,true);
  const renamed = prepareShowcaseRoster(next, [{...first,id:'10000021',showcase:{...gear,nickname:'清心'}}],uid);
  assert.deepEqual(renamed.map(item=>item.showcase?.nickname),['清心','清心']);
  assert.ok(renamed.every(item=>item.showcase?.uidAddedAt===42));
});
test('old showcases can recover a public nickname even when character details are hidden', () => {
  const uid = '123456789';
  const profile = (nickname: string) => normalizeShowcase({uid, playerInfo:{nickname}}, uid);
  assert.equal(profile(' 清心 ').nickname, '清心');
  assert.equal(profile('旅行者').nickname, '旅行者');
  assert.equal(profile('  ').nickname, undefined);
  assert.equal(profile('雨'.repeat(129)).nickname, undefined);
  assert.deepEqual(profile('清心').members, []);
});

test('background nickname lookups check the UID, tolerate missing data and stop on rate limits', async t => {
  const ids = ['123456789','123456780','123456781','123456782','123456783','123456784'];
  const responses = [
    Response.json({uid:ids[0],nickname:' 清心 '}),
    Response.json({uid:ids[0],nickname:'不匹配'}),
    Response.json({uid:ids[2],nickname:'  '}),
    Response.json({}, {status:502}),
    Response.json({}, {status:429}),
  ];
  const fetch = t.mock.method(globalThis, 'fetch', async () => responses.shift()!);
  const names = await readMissingNicknames('/api/showcase', ids, new AbortController().signal);
  assert.deepEqual([...names], [[ids[0],'清心']]);
  assert.equal(fetch.mock.callCount(), 5);
  await readMissingNicknames('/api/showcase', ids, AbortSignal.abort());
  assert.equal(fetch.mock.callCount(), 5);
});

test('account plans persist through restart, isolate owners, prevent CSRF and concurrent overwrite, and import without replacing',async(t)=>{
  const dir=await mkdtemp(join(tmpdir(),'teyvat-characters-'));
  const config={baseURL:'http://127.0.0.1:3100',secret:randomBytes(48).toString('hex'),sqlitePath:join(dir,'test.sqlite')};
  const instance=await createAccountAuth(config);await(await getMigrations(instance.auth.options)).runMigrations();
  let [store, artifacts]=await Promise.all([createCharacterStore(config),createArtifactStore(config)]);
  t.after(async()=>{await store.close();await artifacts.close();await instance.close();await rm(dir,{recursive:true,force:true});});
  async function signup(name:string){const r=await instance.auth.handler(new Request(config.baseURL+'/api/auth/sign-up/email',{method:'POST',headers:{origin:config.baseURL,'content-type':'application/json'},body:JSON.stringify({name,email:name+'@example.test',password:'Characters-test-017!'})}));assert.equal(r.status,200);return r.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');}
  const first=await signup('First'),second=await signup('Second');
  const call=(method:string,cookie='',body?:unknown,origin=config.baseURL)=>handleCharacterRequest(instance.auth,store,new Request(config.baseURL+'/api/my-characters',{method,headers:{cookie,origin,'content-type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)}));
  const c={id:GANYU_ID,plans:[plan('融化'),plan('冻结')]};
  assert.equal((await call('GET')).status,401);
  assert.equal((await call('POST',first,{items:[c]},'https://evil.test')).status,403);
  assert.equal((await call('POST',first,{items:[{...c,id:'fake'}]})).status,400);
  assert.equal((await call('POST',first,{items:[{...c,plans:[{...plan(),artifacts:[]}]}]})).status,400);
  assert.deepEqual(await(await call('POST',first,{items:[c],userId:'another'})).json(),{added:1,skipped:0});
  assert.deepEqual(await(await call('POST',first,{items:[{...c,plans:[]}]})).json(),{added:0,skipped:1});
  assert.equal((await(await call('GET',first)).json()).items[0].plans.length,2);
  assert.equal((await(await call('GET',second)).json()).items.length,0);
  assert.equal((await call('PUT',second,{item:c,version:1})).status,409);
  assert.equal((await call('DELETE',second,{id:c.id,version:1})).status,409);
  assert.equal((await call('POST',second,{items:[{...c,plans:[]}]})).status,200);
  await store.close();store=await createCharacterStore(config);
  assert.deepEqual((await(await call('GET',first)).json()).items[0].plans,c.plans);
  const writes=await Promise.all([call('PUT',first,{item:{...c,plans:[c.plans[0]]},version:1}),call('PUT',first,{item:{...c,plans:[c.plans[1]]},version:1})]);
  assert.deepEqual(writes.map(r=>r.status).sort(),[200,409]);
  assert.equal((await call('DELETE',first,{id:c.id,version:1})).status,409);
  assert.equal((await call('DELETE',first,{id:c.id,version:2})).status,200);
  assert.equal((await(await call('GET',first)).json()).items.length,0);
  assert.equal((await(await call('GET',second)).json()).items.length,1);
  assert.match((await call('GET',second)).headers.get('cache-control')||'',/no-store/);
  const userId=(await instance.auth.api.getSession({headers:new Headers({cookie:first})}))!.user.id;
  const concurrent=await Promise.all([call('POST',first,{items:[c]}),artifacts.add(userId,c.plans[0]!.artifacts)]);
  assert.equal(concurrent[0].status,200);assert.equal(concurrent[1].added,5);
  const lists=await Promise.all([store.list(userId),artifacts.list(userId)]);
  assert.equal(lists[0].length,1);assert.equal(lists[1].length,5);
  // A stored plan remains usable after its inventory original is removed.
  const piece=lists[1][0]!;await artifacts.remove(userId,piece.id,piece.version);
  assert.equal((await store.list(userId))[0]!.plans[0]!.artifacts.length,5);

  // A UID refresh is an atomic merge of the showcase, including for existing members.
  const gear={uid:'123456789',at:'read 1',level:90,ascension:6,con:0,weaponId:15502,weaponLevel:90,weaponAscension:6,refine:1,artifacts:[null,null,null,null,null],talents:[9,9,9]};
  const merge=(showcase:typeof gear, extra:unknown[]=[]) => call('POST',first,{mode:'showcase',items:[{id:GANYU_ID,plans:[],showcase},...extra]});
  assert.equal((await merge(gear,[{id:'bad',plans:[],showcase:gear}])).status,400);
  assert.equal((await store.list(userId))[0]!.showcase,undefined);
  assert.deepEqual(await (await merge(gear)).json(),{added:0,updated:1,skipped:0});
  const imported=(await store.list(userId))[0]!;
  assert.deepEqual(imported.plans,c.plans);
  assert.equal(imported.showcase?.uid,gear.uid);
  assert.deepEqual(await (await merge({...gear,at:'read 2'})).json(),{added:0,updated:0,skipped:1});
  assert.equal((await store.list(userId))[0]!.version,imported.version);
  assert.equal((await call('PUT',first,{item:c,version:imported.version})).status,200);
  assert.deepEqual((await store.list(userId))[0]!.showcase,imported.showcase);
  assert.deepEqual(await (await merge({...gear,con:2})).json(),{added:0,updated:1,skipped:0});
  const secondUid = {...gear, uid:'987654321', con:4};
  await merge(secondUid);
  await merge({...gear,con:3});
  const refreshed = (await store.list(userId))[0]!;
  assert.equal(refreshed.showcase?.con,3);
  assert.deepEqual(refreshed.loadoutHistory?.map(s => [s.uid,s.con]),[[gear.uid,0],[gear.uid,2]]);
  assert.deepEqual(refreshed.otherShowcases?.map(s => [s.uid,s.con]),[[secondUid.uid,4]]);
  assert.equal((await (await call('GET',second)).json()).items[0].showcase,undefined);

  // Full rosters are scoped by UID. Missing members retain their last equipment.
  const full = (uid:string, entries: {id:string; plans:never[]; showcase:typeof gear}[]) =>
    call('POST',first,{mode:'showcase',uid,items:entries});
  const amber = {id:'10000021',plans:[] as never[],showcase:gear};
  const ganyu = {...amber,id:GANYU_ID};
  assert.equal((await full(secondUid.uid,[amber])).status,400);
  assert.equal((await full(gear.uid,[ganyu,amber])).status,200);
  assert.equal((await full(gear.uid,[amber])).status,200);
  let g = (await store.list(userId)).find(row => row.id===GANYU_ID)!;
  assert.equal(g.showcase?.offShowcase,true);
  assert.equal(g.otherShowcases?.[0]?.con,4);
  await full(gear.uid,[amber,ganyu]);
  g = (await store.list(userId)).find(row => row.id===GANYU_ID)!;
  assert.equal(g.showcase?.offShowcase,undefined);
  assert.equal(g.showcase?.rosterPosition,1);
  const patch = {owner:userId, nicknames:{[gear.uid]:' 星星 ', [secondUid.uid]:'清心'}};
  assert.equal((await call('PATCH', first, patch, 'https://evil.test')).status,403);
  assert.equal((await call('PATCH', second, patch)).status,409);
  assert.equal((await call('PATCH', first, {owner:userId,nicknames:{bad:'晴'}})).status,400);
  assert.equal((await call('PATCH', first, {owner:userId,nicknames:{[gear.uid]:' '}})).status,400);
  assert.equal((await call('PATCH', first, patch)).status,200);
  const repaired = (await store.list(userId)).find(row => row.id===GANYU_ID)!;
  assert.deepEqual(repaired.showcase,{...g.showcase,nickname:'星星'});
  assert.deepEqual(repaired.otherShowcases,[{...g.otherShowcases![0],nickname:'清心'}]);
  assert.deepEqual(repaired.plans,g.plans);
  assert.deepEqual(repaired.loadoutHistory,g.loadoutHistory);
  assert.equal(repaired.version,g.version+1);
  assert.equal((await call('PATCH', first, {owner:userId,nicknames:{[gear.uid]:'过期昵称'}})).status,200);
  assert.deepEqual((await store.list(userId)).find(row => row.id===GANYU_ID),repaired);
  assert.equal((await call('DELETE',first,{uids:['invalid']})).status,400);
  await call('DELETE',second,{uids:[gear.uid]});
  assert.equal((await store.list(userId)).find(row => row.id===GANYU_ID)?.showcase?.uid,gear.uid);
  assert.equal((await call('DELETE',first,{uids:[gear.uid]})).status,200);
  assert.equal((await call('PATCH',first,patch)).status,200);
  g = (await store.list(userId)).find(row => row.id===GANYU_ID)!;
  assert.equal(g.showcase?.uid,secondUid.uid);
  assert.equal(g.showcase?.nickname,'清心');
  assert.equal(g.otherShowcases,undefined);
  assert.equal(g.loadoutHistory,undefined);
  await call('DELETE',first,{uids:[gear.uid,secondUid.uid]});
  g = (await store.list(userId)).find(row => row.id===GANYU_ID)!;
  assert.equal(g.showcase,undefined);
  assert.deepEqual(g.plans,c.plans);

});
