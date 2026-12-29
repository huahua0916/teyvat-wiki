import assert from 'node:assert/strict';
import test from 'node:test';
import { effectScope } from 'vue';
import { calculate, defaultBuild, demoArtifacts, talentTableMax, weapons } from '../app/calculator/engine.ts';
import { activeArtifactSets, buffValues, equipmentBuffControls, fullBuffDamage, equipmentParty, migrateBowConditions, restoreEnemy } from '../app/calculator/ganyu/combat.js';
import { trialActor, trialRolls } from '../app/calculator/ganyu/damage-trial.ts';
import { passiveLayout, readStacks, weaponCounts } from '../app/calculator/ganyu/damage-weapon.js';
import { passiveBreakdown } from '../app/calculator/ganyu/passive-tables.js';
import { applyBundle } from '../app/calculator/ganyu/artifact-edit.js';
import { showcaseLoadout } from '../app/calculator/ganyu/showcase-build.js';
import { normalizeShowcase } from '../app/domain/normalize-showcase.ts';
import { weaponRanking, variants } from '../app/calculator/ganyu/weapon-ranking.js';
import { manualRow, prepareBuild } from '../app/calculator/ganyu/precision.js';
import { damageBuild, damageGroups, damageSetup, relativeDamage } from '../app/calculator/ganyu/damage-report.ts';
import { useSingleSession } from '../app/calculator/ganyu/use-single-session.js';
import { damageDetails, appliedList } from '../app/calculator/ganyu/damage-details.js';

function singleSession(t) {
  const scope = effectScope();
  t.after(() => scope.stop());
  const build = damageBuild({ ...defaultBuild(), artifacts:demoArtifacts(), constellation:1 });
  const setup = damageSetup({ a:build });
  const original = structuredClone({ build, setup });
  t.after(() => assert.deepEqual({ build, setup }, original));
  return scope.run(() => useSingleSession({ build, setup }, () => {}));
}

test('single report compares gear under one live environment and restores only the gear', t => {
  const s = singleSession(t);
  s.adjust('enemy', 'aura', 'pyro');
  s.adjust('partyElements', 0, '火');
  s.adjust('shared', 'weakspot', 1);
  assert.equal(s.comparing.value, false);
  assert.equal(s.dirty.value.environment, true);
  assert.equal(s.selected.value.expected, s.selected.value.previous.expected);
  assert.ok(damageDetails(s.selected.value, false, false).keys.includes('reaction'));
  s.adjust('equipment', 'amos', 2);
  assert.equal(s.comparing.value, true);
  s.capture();
  assert.equal(s.custom.value, true);
  assert.equal(s.comparing.value, false);
  s.adjust('enemy', 'aura', 'electro');
  s.adjust('bow', 'id', 15512);
  s.adjust('stacks', 'magicHand', 3);
  assert.deepEqual(s.now.value.partyElements, ['火','','']);
  assert.equal(s.baseline.value.ev.amos, 2);
  assert.equal(s.baseline.value.r.rows.find(r=>r.id==='arrow').reaction, 'superconduct');
  s.restore();
  assert.equal(s.now.value.enemy.aura, 'electro');
  assert.equal(s.result.value.ev.amos, 2);
  assert.equal(s.comparing.value, false);
  s.resetReference();
  assert.equal(s.comparing.value, true);
  s.resetAll();
  assert.equal(s.canReset.value, false);
});

test('simulation compares with current gear and measures the next roll on the simulated panel', t => {
  const s = singleSession(t);
  s.adjust('equipment', 'amos', 1);
  const current = s.selected.value.expected;
  assert.notEqual(s.selected.value.previous.expected, current);
  s.switchMode(true);
  assert.equal(s.comparing.value, false);
  const first = s.gains.value[0];
  assert.ok(first.delta > 0);
  s.editRoll(s.simRows.value[0], 1);
  assert.equal(s.selected.value.expected, first.after);
  assert.equal(s.selected.value.previous.expected, current);
  const second = s.gains.value[0];
  assert.ok(second.delta < first.delta);
  s.editRoll(s.simRows.value[0], 2);
  assert.equal(s.selected.value.expected, second.after);
  s.chooseHit(s.hits.value[1], 'crit');
  assert.equal(s.gains.value[0], '仅影响期望');
  s.switchMode(false);
  s.capture();
  assert.equal(s.hits.value[0].expected, current);
  s.switchMode(true);
  assert.equal(s.selected.value.id, 'bloom');
  assert.equal(s.net.value, 2);
  s.clearRolls();
  assert.equal(s.comparing.value, false);
});

test('even a net-zero draft survives buff edits and is cleared by confirmed loadout changes', t => {
  const s = singleSession(t);
  function draft() {
    s.switchMode(true);
    s.editRoll(s.simRows.value[0], 1);
    s.editRoll(s.simRows.value[1], -1);
    assert.equal(s.net.value, 0);
    assert.equal(s.comparing.value, true);
    s.switchMode(false);
  }
  draft();
  s.adjust('shared', 'a4', 0);
  s.adjust('equipment', 'amos', 3);
  s.adjust('partyElements', 0, '水');
  s.adjust('enemy', 'level', 100);
  s.adjust('enemy', 'aura', 'electro');
  s.adjust('actor', 'rank', s.now.value.actor.rank);
  s.adjust('relics', null, structuredClone(s.now.value.relics));
  assert.ok(s.hasDraft.value);
  s.capture();
  assert.ok(s.hasDraft.value);
  const pieces = structuredClone(s.now.value.relics);
  pieces[0].set = 'gladiator';
  for (const edit of [
    ['actor','rank','95/95'], ['actor','rank','100/100'], ['actor','constellation',3],
    ['actor','normal',11], ['actor','burst',13], ['actor','skill',12],
    ['bow','rank','80/90'], ['bow','refinement',3], ['bow','id',15512], ['relics',null,pieces],
  ]) {
    s.adjust(...edit);
    assert.equal(s.hasDraft.value, false, edit[1]);
    assert.equal(s.result.value.r.errors.length, 0);
    draft();
  }
  s.restore();
  assert.equal(s.hasDraft.value, false);
  draft();
  s.resetAll();
  assert.equal(s.hasDraft.value, false);
});

test('single report separates transformative reactions and traces actual direct hits', t => {
  const s = singleSession(t);
  s.adjust('enemy','aura','electro');
  const rows = s.hits.value;
  assert.ok(!rows.some(row => row.total));
  const arrow = rows.find(row => row.id === 'arrow');
  const reactions = rows.filter(row => row.independent);
  assert.equal(reactions.length, 1);
  const reaction = reactions[0];
  assert.equal(arrow.expected + reaction.expected, arrow.raw.expected);
  const proc = damageDetails(reaction, false, false);
  assert.equal(proc.sides[0].formula.length, 1);
  assert.ok(!proc.keys.includes('crit') && !proc.keys.includes('def'));
  assert.ok(appliedList(reaction, proc.sides[0], true).length);
  const direct = damageDetails(arrow, false, false);
  assert.equal(direct.sides[0].formula.length, 3);
  assert.equal(direct.sides[0].expected, arrow.expected);
  s.switchMode(true);
  s.chooseHit(reaction);
  assert.equal(s.gains.value[0], '不适用');
  assert.ok(s.gains.value[3].delta > 0);
});

test('damage reports share unrounded charged hits and never total unrelated actions', () => {
  const a = defaultBuild();
  const saved = structuredClone(a);
  const build = damageBuild(a);
  assert.deepEqual(a, saved);
  assert.equal(damageBuild({...a, weaponId:0}), undefined);
  for (const aura of ['none','pyro','electro']) for (const arrowHits of [0,1]) {
    const current = {...build, sharedBuffs:{arrowHits}};
    const result = fullBuffDamage(current, restoreEnemy({aura}), current, equipmentParty({partyElements:[]}));
    const groups = damageGroups(result, !!arrowHits);
    const rows = groups.flatMap(g => g.rows);
    assert.deepEqual(rows.filter(r => r.total).map(r => r.id), ['chargedTotal']);
    assert.deepEqual(groups.filter(g => g.secondary).map(g => g.rows.length), [6,2,3]);
    const [total, arrow, bloom] = groups[0].rows;
    assert.equal(arrow.missed, !arrowHits);
    assert.equal(bloom.kind, '冰伤');
    assert.equal(rows.find(r => r.id === 'normal1').kind, '物伤');
    for (const key of ['expected','crit','nonCrit']) {
      const sum = (arrowHits ? arrow[key] + arrow.reaction : 0) + bloom[key] + bloom.reaction;
      assert.ok(Math.abs(total[key] - sum) < 1e-7, aura + ' ' + key);
    }
  }
  assert.equal(relativeDamage(90,100), '-10.0%');
  assert.equal(relativeDamage(100,90), '+11.1%');
  assert.equal(relativeDamage(100,0), '—');
});

test('Hamayumi with Finale uses the same energy state for the two charged hits and their total', () => {
  const build = {...defaultBuild(), weaponId:15414,
    artifacts: demoArtifacts().map(piece => ({...piece, set:'15040'})),
    equipmentBuffs: {fullEnergy:1, finaleZero:1}};
  const result = fullBuffDamage(build, restoreEnemy(), build, equipmentParty({partyElements:[]}));
  const [total, arrow, bloom] = damageGroups(result, true)[0].rows;
  for (const metric of ['expected','crit','nonCrit']) assert.equal(total[metric], arrow[metric]+bloom[metric]);
});

test('artifact details only include the thresholds reached by each set', () => {
  function active(...ids) {
    const b = defaultBuild();
    b.artifacts.forEach((piece, index) => { piece.set = ids[index] ?? 'none'; });
    return Object.fromEntries(activeArtifactSets(b).map(({set, effects}) => {
      for (const effect of effects) assert.ok(effect.description);
      return [set.id, effects.map(effect => effect.pieces)];
    }));
  }
  assert.deepEqual(active('wanderer', 'emblem'), {});
  assert.deepEqual(active('wanderer', 'emblem', 'emblem', 'wanderer', '15009'),
    { wanderer: [2], emblem: [2], '15009': [1] });
  assert.deepEqual(active('wanderer', 'wanderer', 'wanderer'), { wanderer: [2] });
  assert.deepEqual(active('wanderer', 'wanderer', 'wanderer', 'wanderer', 'wanderer'), { wanderer: [2, 4] });
});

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

test('legacy loadout bow layers transfer to combat once and respect calculator overrides', () => {
  const saved = { ...defaultBuild(), weaponId: 15507, weaponConditions: { layers: 2 } };
  const build = structuredClone(saved);
  migrateBowConditions(build);
  assert.deepEqual(build.equipmentBuffs, { polar: 2 });
  assert.equal(build.weaponConditions, undefined);
  assert.equal(saved.weaponConditions.layers, 2);
  const party = equipmentParty({});
  const damage = b => fullBuffDamage(b, restoreEnemy(), b, party).rows.find(hit => hit.id === 'arrow').crit;
  assert.ok(damage(build) < damage(saved));
  const newer = { ...saved, equipmentBuffs: { polar: 0 } };
  migrateBowConditions(newer);
  assert.equal(newer.equipmentBuffs.polar, 0);
  assert.ok(damage(newer) < damage(build));
});

test('single-set trials preserve effective talents and all ascension boundaries', () => {
  const base = {...defaultBuild(), constellation:6};
  assert.equal(trialActor(base).burst, 13);
  for (const level of [90,95,100]) {
    const build = {...base, level, talentMode:'effective'};
    const actor = trialActor(build);
    assert.equal(actor.rank, level+'/'+level);
    assert.equal(actor.burst, 10);
    assert.equal(actor.skill, 10);
    assert.equal(calculate(build, restoreEnemy()).errors.length, 0);
  }
  assert.equal(trialActor({...base, level:80, ascension:5}).rank, '80/80');
  assert.equal(trialActor({...base, level:80, ascension:6}).rank, '80/90');
});

test('trial rolls apply once to base stats and damage, clamped to the equipped secondary stats', () => {
  const a = defaultBuild();
  a.artifacts[0].main.value = 4780;
  a.artifacts[0].subs[0] = {stat:'cr', value:6.61, precision:'uid'};
  const saved = structuredClone(a);
  const rows = trialRolls(a.artifacts, {hp:-1,cr:-7,atkPct:2});
  const substats = Object.fromEntries(rows.map(row => [row.k,row.value]));
  assert.equal(rows.find(r => r.k==='cr').n, -2);
  assert.equal(Math.abs(substats.hp), 0);
  assert.equal(substats.atkPct, 9.91);
  const enemy=restoreEnemy(), party=equipmentParty({});
  const result=fullBuffDamage(a,enemy,a,party,undefined,{substats});
  const base=calculate(a,enemy,undefined,{substats});
  assert.ok(Math.abs(base.panel.cr - .05) < 1e-8);
  assert.equal(result.panel.atk, base.panel.atk);
  assert.ok(result.panel.atk>calculate(a,enemy).panel.atk);
  assert.deepEqual(a,saved);
});

test('two-piece pair changes only the four requested slots and preserves UID precision', () => {
  const b = {...defaultBuild(),artifacts:demoArtifacts().map(p=>({...p,rarity:5,level:20,set:'wanderer'}))};
  const cup = structuredClone(b.artifacts[3]);
  const affix = {stat:'cr',value:7.001,precision:'uid',shown:7};
  b.artifacts[0].subs[0] = affix;
  applyBundle(b,'gladiator','10000037','cryo',[0,1]);
  applyBundle(b,'blizzard','10000037','cryo',[2,4]);
  assert.deepEqual(b.artifacts[3],cup);
  assert.deepEqual(b.artifacts[0].subs[0],affix);
  assert.deepEqual(activeArtifactSets(b).map(g=>g.count),[2,2]);
  assert.deepEqual(calculate(b,restoreEnemy()).errors,[]);
});

test('manual bow stacks never create a teammate, consume resonance or change artifact counts', () => {
  function damage(weaponId,stacks,partyElements=[]) {
    const b = {...defaultBuild(),weaponId,equipmentBuffs:{snare:1}};
    const trial = {weaponParty:weaponCounts(weaponId,readStacks(stacks))};
    return fullBuffDamage(b,restoreEnemy(),b,equipmentParty({partyElements}),undefined,trial);
  }
  const solo=damage(15512,{magicHand:3});
  const pyro=damage(15512,{magicHand:3},['火','火','水']);
  const atk=solo.panel.baseAtk;
  assert.ok(Math.abs(solo.panel.atk/atk-1.48)<1e-8);
  assert.ok(Math.abs(pyro.panel.atk/atk-1.73)<1e-8);
  assert.equal(damage(15512,{magicHand:1},['冰','冰','冰']).panel.atk,damage(15512,{magicHand:1}).panel.atk);
  for (const [id,options] of [[15431,{chain:3}],[15435,{stoneSame:2,stoneOther:1}],
    [15433,{netMoon:2}],[15416,{totalEnergy:300}],[15514,{vulture:2}]]) {
    const low=damage(id,{});
    const high=damage(id,options);
    assert.ok(high.panel.em>low.panel.em || high.rows.find(r=>r.id==='burst').expected>low.rows.find(r=>r.id==='burst').expected, String(id));
  }
});

test('every bow renders valid passive controls and benefits for each refinement', () => {
  const party=equipmentParty({});
  for(const w of weapons) for(let r=1;r<=w.maxRefinement;r++){
    const b={...defaultBuild(),weaponId:w.id,refinement:r};
    const gear=equipmentBuffControls(b,party).find(g=>g.weapon);
    const ev=buffValues([gear],{});
    const stacks=readStacks();
    const layers=passiveBreakdown(w,r,ev,weaponCounts(w.id,stacks)??party,100,true);
    const layout=passiveLayout(w,r,stacks,{gear,ev,layers});
    for(const entry of layout.fields){
      assert.ok(entry.options.some(o=>o.n===entry.value), w.name+' '+entry.key);
    }
    assert.doesNotMatch(JSON.stringify(layout),/NaN|undefined/, w.name);
  }
});
