import assert from 'node:assert/strict';
import test from 'node:test';
import { calculate, defaultBuild, demoArtifacts, talentTableMax } from '../app/calculator/engine.ts';
import { fullBuffDamage, equipmentParty, restoreEnemy } from '../app/calculator/ganyu/combat.js';
import { showcaseLoadout } from '../app/calculator/ganyu/showcase-build.js';
import { normalizeShowcase } from '../app/domain/normalize-showcase.ts';
import { weaponRanking, variants } from '../app/calculator/ganyu/weapon-ranking.js';
import { manualRow, prepareBuild } from '../app/calculator/ganyu/precision.js';

test('effective burst and skill levels are used verbatim at C6 and level 100', () => {
  const build = {...defaultBuild(), talentMode:'effective', constellation:6, level:100, talents:{...talentTableMax}};
  const enemy = restoreEnemy();
  const first = calculate(build, enemy);
  const second = calculate({...build, constellation:0}, enemy);
  assert.deepEqual(first.errors, []);
  for (const id of ['skillCast','burst']) {
    const row = first.rows.find(row => row.id===id);
    assert.ok(row.ratio>0);
    assert.equal(row.ratio, second.rows.find(row => row.id===id).ratio);
  }
});

test('teammate elements change an equipped passive and both builds use the same enemy', () => {
  const build = {...defaultBuild(), talentMode:'effective'};
  const enemy = restoreEnemy({level:105, cryoRes:50});
  const solo = equipmentParty({});
  const party = equipmentParty({partyElements:['冰','冰','火']});
  const arrow = (loadout, team) => fullBuffDamage(loadout, enemy, build, team).rows.find(r=>r.id==='arrow').crit;
  assert.equal(arrow(build,solo),arrow(build,party));
  const magic = {...build,weaponId:15512};
  assert.ok(arrow(magic,party)>arrow(magic,solo));
});

test('showcase resolves raw rolls, preserves empty slots and imports effective talent levels', () => {
  const uid = '123456789';
  const record = {uid, playerInfo:{showAvatarInfoList:[{avatarId:10000037}]}, avatarInfoList:[{
    avatarId:10000037, propMap:{4001:{ival:'90'},1002:{ival:'6'}},
    talentIdList:[1,2,3], skillLevelMap:{10371:9,10372:8,10373:8}, proudSkillExtraLevelMap:{3739:3},
    fightPropMap:{2001:1200}, equipList:[
      {itemId:15502,weapon:{level:90,promoteLevel:6},flat:{}},
      {reliquary:{level:21,appendPropIdList:[501204]},flat:{setId:15003,rankLevel:5,equipType:'EQUIP_BRACER',
        reliquaryMainstat:{mainPropId:'FIGHT_PROP_HP',statValue:4780},
        reliquarySubstats:[{appendPropId:'FIGHT_PROP_CRITICAL',statValue:3.9}]}},
    ],
  }]};
  const imported = normalizeShowcase(record,uid).people[0];
  assert.deepEqual(imported.talents,[9,8,11]);
  assert.deepEqual(imported.artifacts[0].subs[0],{stat:'cr',shown:3.9,value:3.89,precision:'uid',upgrades:0});
  assert.deepEqual(imported.artifacts.slice(1),[null,null,null,null]);
  assert.deepEqual(manualRow(imported.artifacts[0],'cr',3.9),{stat:'cr',input:3.9,value:3.89,precision:'resolved'});
  assert.equal(normalizeShowcase({...record,avatarInfoList:[]},uid).public,false);
  const mastery = structuredClone(record);
  const flower = mastery.avatarInfoList[0].equipList[1];
  flower.reliquary.appendPropIdList.push(501244,501244);
  flower.flat.reliquarySubstats.push({appendPropId:'FIGHT_PROP_ELEMENT_MASTERY',statValue:47});
  assert.deepEqual(normalizeShowcase(mastery,uid).members[0].gear.artifacts[0].subs,[
    {stat:'cr',shown:3.9,value:3.89,precision:'uid',upgrades:0},
    {stat:'em',shown:47,value:46.62,precision:'uid',upgrades:1},
  ]);
  const avatar=record.avatarInfoList[0];
  const other={...avatar,avatarId:10000021, skillLevelMap:{10041:2,10032:3,10017:4},proudSkillExtraLevelMap:{2132:3},equipList:[{itemId:15401,weapon:{level:1},flat:{}}]};
  const withIcon=structuredClone(avatar);
  withIcon.equipList[1].flat.icon='UI_RelicIcon_15003_4';
  delete withIcon.equipList[1].flat.setId;
  const roster=normalizeShowcase({...record,playerInfo:{showAvatarInfoList:[other,avatar,{avatarId:10000007}]},avatarInfoList:[other,withIcon,{...other,avatarId:10000098,equipList:[]}]},uid);
  assert.deepEqual(roster.members.map(m=>m.id),['10000021','10000037','10000007','10000098']);
  assert.deepEqual(roster.members[0].gear.talents,[2,6,4]);
  assert.deepEqual(roster.members[0].gear.panel,{atk:1200});
  const loadout=showcaseLoadout(roster.members[1].gear);
  assert.equal(loadout.snapshot.a.artifacts[0].subs[0].value,3.89);
  assert.equal(loadout.snapshot.a.artifacts[1].set,'none');
  assert.deepEqual(roster.members.slice(2).map(m=>m.gear),[null,null]);
  assert.equal(roster.people.length,1);
});


test('weapon ranking matches individual hits at every supported refinement', () => {
  const a = prepareBuild({ ...defaultBuild(), artifacts: demoArtifacts() });
  const reference = { a, enemy: restoreEnemy({ aura: 'pyro' }), partyElements: ['冰', '火'] };
  const { rows } = weaponRanking(reference, variants.keys(), 'bloom', 'current');
  assert.equal(rows.length, variants.size);
  for (const result of rows) {
    const build = { ...a, weaponId: result.weapon.id, refinement: result.refinement };
    const direct = fullBuffDamage(build, reference.enemy, build, equipmentParty(reference)).rows.find(hit => hit.id === 'bloom');
    assert.equal(result.expected, direct.expected - direct.reactionDamage, result.key);
    assert.equal(result.critical, direct.crit - direct.reactionDamage, result.key);
  }
});

test('ideal ranking exchanges ten points of hit crit rate for twenty points of crit damage', () => {
  const a = prepareBuild({ ...defaultBuild(), artifacts: demoArtifacts() });
  const reference = { a, enemy: restoreEnemy() };
  const original = structuredClone(reference);
  const keys = ['15502:1', '15512:1', '15501:1'];
  const withRate = targetCritBand => weaponRanking(reference, keys, 'bloom', 'equal-rate', { targetCritBand }).rows;
  const forty = withRate(400), fifty = withRate(500);
  assert.equal(forty.length, keys.length);
  for (const [i, row] of forty.entries()) {
    assert.ok(Math.abs(row.rate - 0.4) < 1e-9);
    assert.ok(Math.abs(fifty[i].rate - 0.5) < 1e-9);
    assert.ok(Math.abs(row.critDamage - fifty[i].critDamage - 0.2) < 1e-9);
    assert.ok(Math.abs(row.critical / (1 + row.critDamage) - fifty[i].critical / (1 + fifty[i].critDamage)) < 1e-7);
  }
  assert.deepEqual(reference, original);
});
