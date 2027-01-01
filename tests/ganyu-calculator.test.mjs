import assert from 'node:assert/strict';
import test from 'node:test';
import { effectScope, nextTick } from 'vue';
import { calculate, defaultBuild, demoArtifacts, sets, talentTableMax, weapons } from '../app/calculator/engine.ts';
import { activeArtifactSets, buffValues, comparisonBuffControls, equipmentBuffControls, fullBuffDamage, equipmentParty, migrateBowConditions, restoreEnemy, sharedBuffControls } from '../app/calculator/ganyu/combat.js';
import { partyRequirementsFor } from '../app/calculator/ganyu/talent-groups.js';
import { trialActor, trialRolls } from '../app/calculator/ganyu/damage-trial.ts';
import { energyOptions, passiveLayout, readStacks, weaponCounts } from '../app/calculator/ganyu/damage-weapon.js';
import { artifactPassiveTables, passiveBreakdown } from '../app/calculator/ganyu/passive-tables.js';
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
  for (const id of ['skillCast', 'skillBloom', 'burst']) {
    const hit = rows.find(row => row.id === id);
    assert.equal(hit.reactionTag, '');
    assert.equal(hit.reactionLabel, '超导');
    assert.equal(hit.reaction, reaction.expected);
    for (const metric of ['expected', 'crit', 'nonCrit']) {
      assert.equal(hit[metric], hit.raw[metric] - hit.reaction, id + ' ' + metric);
    }
  }
  const proc = damageDetails(reaction, false, false);
  assert.equal(proc.sides[0].formula.length, 1);
  assert.ok(!proc.keys.includes('crit') && !proc.keys.includes('def'));
  assert.ok(appliedList(reaction, proc.sides[0], true).length);
  const direct = damageDetails(arrow, false, false);
  assert.deepEqual(direct.sides[0].formula.map(([title]) => title), ['期望伤害', '暴击伤害']);
  assert.doesNotMatch(JSON.stringify(direct.sides[0].formula), /非暴击/);
  assert.equal(direct.sides[0].expected, arrow.expected);
  s.switchMode(true);
  s.chooseHit(reaction);
  assert.equal(s.gains.value[0], '不适用');
  assert.ok(s.gains.value[3].delta > 0);
});

test('Ganyu single and comparison rows show independent arrows, blooms and reactions', () => {
  const a = defaultBuild();
  const saved = structuredClone(a);
  const build = damageBuild(a);
  assert.deepEqual(a, saved);
  assert.equal(damageBuild({...a, weaponId:0}), undefined);
  for (const [aura, bloomElectro] of [['none',0],['pyro',0],['electro',0],['electro',1]]) for (const arrowHits of [0,1]) {
    const current = {...build, sharedBuffs:{arrowHits,bloomElectro}};
    const result = fullBuffDamage(current, restoreEnemy({aura}), current, equipmentParty({partyElements:[]}));
    const groups = damageGroups(result, !!arrowHits);
    const rows = groups.flatMap(g => g.rows);
    assert.ok(!('totals' in result));
    assert.deepEqual(groups[0].rows.map(r => r.id), ['arrow','bloom']);
    assert.deepEqual(groups.filter(g => g.secondary).map(g => g.rows.length), [6,2,3]);
    const [arrow, bloom] = groups[0].rows;
    assert.equal(arrow.missed, !arrowHits);
    assert.equal(bloom.kind, '冰伤');
    assert.equal(rows.find(r => r.id === 'normal1').kind, '物伤');
    assert.equal(bloom.reactionTag, aura === 'pyro' ? '融化' : '');
    assert.equal(arrow.reactionTag, aura === 'pyro' && arrowHits ? '融化' : '');
    if (aura === 'electro') {
      assert.ok(arrow.reaction > 0);
      assert.equal(bloom.reaction > 0, !arrowHits || !!bloomElectro);
    }
    for (const hit of [arrow, bloom]) {
      const raw = result.rows.find(r => r.id === hit.id);
      for (const key of ['expected','crit','nonCrit']) {
        assert.equal(hit[key], raw[key] - raw.reactionDamage, aura + ' ' + key);
      }
    }
  }
  assert.equal(relativeDamage(90,100), '-10.0%');
  assert.equal(relativeDamage(100,90), '+11.1%');
  assert.equal(relativeDamage(100,0), '—');
});

test('Hamayumi with Finale evaluates both charged hits in the same full energy state', () => {
  const build = {...defaultBuild(), weaponId:15414,
    artifacts: demoArtifacts().map(piece => ({...piece, set:'15040'})),
    equipmentBuffs: {fullEnergy:1, finaleZero:1}};
  const result = fullBuffDamage(build, restoreEnemy(), build, equipmentParty({partyElements:[]}));
  const full = { ...build, equipmentBuffs: { fullEnergy:1, finaleZero:0 } };
  const ref = fullBuffDamage(full, restoreEnemy(), full, equipmentParty({partyElements:[]}));
  assert.ok(!('totals' in result));
  assert.deepEqual(damageGroups(result, true)[0].rows, damageGroups(ref, true)[0].rows);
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

test('team settings never supply weapon conditions in comparison at any refinement', () => {
  const enemy = restoreEnemy({ level: 105, cryoRes: 50 });
  const solo = equipmentParty({});
  // Mixed teammates trigger all six party-sensitive bows without a resonance.
  const party = equipmentParty({ partyElements: ['冰', '火'], partyTraits: { moon: 2, energy: 200, natlan: 1 } });
  for (const w of weapons) for (let refinement = 1; refinement <= w.maxRefinement; refinement++) {
    const b = { ...defaultBuild(), weaponId: w.id, refinement, weaponAscension: w.maxAscension,
      weaponLevel: w.maxAscension === 6 ? 90 : 70 };
    const first = fullBuffDamage(b, enemy, b, solo);
    const other = fullBuffDamage(b, enemy, b, party);
    assert.deepEqual(first.errors, [], w.name);
    assert.deepEqual(other.panel, first.panel, w.name);
    assert.deepEqual(other.rows, first.rows, w.name);
    assert.deepEqual(comparisonBuffControls(b, solo), comparisonBuffControls(b, party), w.name);
    assert.deepEqual(partyRequirementsFor([b]), { elements: true, moon: false });
  }
});

test('甘雨全部套装的试算条件与增益独立于队友元素及月兆', () => {
  const solo = equipmentParty({});
  // Leave one slot empty so that no party resonance modifies the damage.
  const party = equipmentParty({ partyElements: ['冰', '火'], partyTraits: { moon: 2, witch: 1 } });
  const enemy = restoreEnemy({ aura: 'pyro' });
  for (const set of sets.filter(s => s.id !== 'none')) {
    const b = defaultBuild();
    for (const slot of set.slots) b.artifacts[slot].set = set.id;
    for (const equipmentBuffs of [{}, { ptGildedSame: 1, ptGildedOther: 2, ptMoonCritLevel: 1, ptMoonEMLevel: 1, ptTroupe: 1, ptHusk: 4 }]) {
      const build = { ...b, equipmentBuffs };
      const first = fullBuffDamage(build, enemy, build, solo);
      const other = fullBuffDamage(build, enemy, build, party);
      assert.deepEqual(first.errors, [], set.name);
      assert.deepEqual(other.panel, first.panel, set.name);
      assert.deepEqual(other.rows, first.rows, set.name);
      assert.deepEqual(comparisonBuffControls(build, solo), comparisonBuffControls(build, party), set.name);
    }
  }
});

test('party bows share the same manual inputs in Ganyu detail and comparison', async t => {
  const scope = effectScope();
  t.after(() => scope.stop());
  const build = defaultBuild();
  const setup = damageSetup({ a: build });
  let latest;
  const session = scope.run(() => useSingleSession({ build, setup }, (_, value) => { latest = value }));
  const solo = equipmentParty({});
  const party = equipmentParty({ partyElements: ['冰', '水'] });
  for (const [weaponId, settings] of [
    [15512, { magicHand: 3 }], [15514, { vulture: 2 }], [15431, { chain: 3 }],
    [15435, { stoneSame: 2, stoneOther: 1 }], [15416, { totalEnergy: 315 }], [15433, { netMoon: 2 }],
  ]) {
    session.adjust('bow', 'id', weaponId);
    for (const [key, value] of Object.entries(settings)) session.adjust('stacks', key, value);
    await nextTick();
    const b = { ...session.build.value, equipmentBuffs: latest.equipment };
    const [weapon] = comparisonBuffControls(b, party);
    const values = buffValues([weapon], b.equipmentBuffs);
    for (const [key, value] of Object.entries(settings)) assert.equal(values[key], value, key);
    assert.equal(weapon.note, session.result.value.gear.note);
    const comparison = fullBuffDamage(b, latest.enemy, b, party);
    const minimum = { ...b, equipmentBuffs: {} };
    const unbuffed = fullBuffDamage(minimum, latest.enemy, minimum, solo);
    assert.notDeepEqual(comparison.rows, unbuffed.rows, String(weaponId));
    assert.deepEqual(comparison.rows, fullBuffDamage(b, latest.enemy, b, solo).rows);
    assert.deepEqual(comparison.rows, session.result.value.r.rows.map(({ trace, ...row }) => row));
  }
  assert.deepEqual(setup.equipment, {}, 'trial changes must not modify the initial settings');
});

test('manual bow limits are enforced independently of artifact counts, moon sign and resonance', () => {
  const base = defaultBuild();
  const enemy = restoreEnemy();
  const solo = equipmentParty({});
  const control = (weaponId, key, equipmentBuffs = {}) => {
    const [weapon] = comparisonBuffControls({ ...base, weaponId, equipmentBuffs }, solo);
    return weapon.items.find(c => c.key === key);
  };
  assert.equal(control(15512, 'magicHand').min, 1);
  assert.equal(control(15416, 'totalEnergy').min, 60);
  assert.equal(control(15435, 'stoneOther', { stoneSame: 2 }).max, 1);
  assert.equal(control(15435, 'stoneSame', { stoneOther: 3 }).max, 0);
  const set = id => base.artifacts.map(a => ({ ...a, set: id }));
  const snare = { ...base, weaponId: 15433, artifacts: set('15042'), equipmentBuffs: { snare: 1, netMoon: 0 } };
  assert.equal(partyRequirementsFor([snare]).moon, false);
  const moon = equipmentParty({ partyElements: ['冰', '火'], partyTraits: { moon: 2 } });
  const em = (b, p) => fullBuffDamage(b, enemy, b, p).panel.em;
  assert.equal(em(snare, moon), em(snare, solo));
  const noSetMoon = { ...snare, equipmentBuffs: { ...snare.equipmentBuffs, ptMoonEMLevel: 0 } };
  assert.equal(em(snare, solo) - em(noSetMoon, moon), 120);
  const full = { ...snare, equipmentBuffs: { ...snare.equipmentBuffs, netMoon: 2 } };
  assert.equal(em(full, moon) - em(snare, moon), 60);
  assert.equal(em(full, solo) - em(snare, solo), 60);
  const magic = { ...base, weaponId: 15512, artifacts: set('15026'), equipmentBuffs: { magicHand: 3 } };
  const pyro = equipmentParty({ partyElements: ['火', '火', '冰'] });
  const atkRate = p => {
    const { atk, baseAtk } = fullBuffDamage(magic, enemy, magic, p).panel;
    return atk / baseAtk;
  };
  assert.ok(Math.abs(atkRate(pyro) - atkRate(solo) - 0.25) < 1e-8, 'only Pyro resonance changes attack');
  assert.equal(em(magic, pyro), em(magic, solo));
});

test('甘雨饰金之梦人数上限、触发开关、档位提示和实际增益一致', () => {
  const b = defaultBuild();
  b.weaponId = 15435;
  for (const piece of b.artifacts.slice(0, 4)) piece.set = '15026';
  const enemy = restoreEnemy({ aura: 'pyro' }), solo = equipmentParty({});
  function run(picks) {
    const build = { ...b, equipmentBuffs: { stoneSame: 2, stoneOther: 1, ...picks } };
    const controls = comparisonBuffControls(build, solo);
    const values = buffValues(controls, build.equipmentBuffs);
    const suit = controls.find(g => g.set?.id === '15026');
    const tables = artifactPassiveTables(suit.set, values, solo, enemy);
    const panel = fullBuffDamage(build, enemy, build, solo).panel;
    return { panel, tables, values, items: suit.items };
  }
  const initial = run({});
  assert.equal(initial.values.ptGilded, 1);
  assert.deepEqual(initial.tables.map(t => t.current), [0, 0]);
  for (let first = 0; first <= 3; first++) for (let second = 0; second <= 3; second++) {
    const picks = { ptGildedSame: first, ptGildedOther: second };
    const { panel, tables, values, items } = run(picks);
    const other = Math.min(second, 3 - first);
    assert.deepEqual(tables.map(t => t.current), [first, other]);
    assert.deepEqual([values.stoneSame, values.stoneOther], [2, 1]);
    assert.deepEqual([values.ptGildedSame, values.ptGildedOther], [first, other]);
    const [sameField, otherField] = items.filter(c => c.choices);
    assert.deepEqual([sameField.limit, otherField.limit], [3 - other, 3 - first]);
    assert.ok(sameField.hint.endsWith('当前 +' + first * 14 + '%'));
    assert.ok(otherField.hint.endsWith('当前 +' + other * 50));
    assert.ok(Math.abs(panel.atk - initial.panel.atk - first * .14 * panel.baseAtk) < 1e-8);
    assert.equal(panel.em - initial.panel.em, other * 50);
    const off = run({ ...picks, ptGilded: 0 });
    assert.deepEqual(off.panel, initial.panel);
    assert.deepEqual(off.tables.map(t => t.current), [null, null]);
    assert.deepEqual([off.values.ptGildedSame, off.values.ptGildedOther], [first, other]);
  }
  assert.deepEqual(run({ ptGildedSame: -1, ptGildedOther: 9 }).tables.map(t => t.current), [0, 3]);
  b.artifacts[0].set = 'none';
  assert.ok(!comparisonBuffControls(b, solo).some(g => g.items.some(c => c.key.startsWith('ptGilded'))));
});

test('甘雨饰金沿用旧触发开关，单套还原、词条模拟和对比不串用悬黎千钧的队友人数', async t => {
  const scope = effectScope();
  t.after(() => scope.stop());
  const build = { ...defaultBuild(), weaponId: 15435, equipmentBuffs: { ptGilded: 0 } };
  for (const piece of build.artifacts.slice(0, 4)) piece.set = '15026';
  const setup = damageSetup({ a: build, partyElements: ['冰','火'], enemy: { aura: 'pyro' } });
  let latest;
  const s = scope.run(() => useSingleSession({ build, setup }, (_, value) => { latest = value }));
  const panel = () => s.result.value.r.panel;
  const base = panel();
  assert.equal(s.result.value.ev.ptGilded, 0);
  assert.equal(s.result.value.ev.ptGildedSame, 0);
  s.adjust('equipment', 'ptGildedSame', 1);
  s.adjust('equipment', 'ptGildedOther', 2);
  assert.deepEqual(panel(), base);
  s.adjust('equipment', 'ptGilded', 1);
  assert.equal(panel().em, base.em + 100);
  assert.ok(s.dirty.value.artifact && !s.dirty.value.weapon && !s.dirty.value.party);
  s.capture();
  s.adjust('stacks', 'stoneSame', 3);
  s.adjust('partyElements', 0, '草');
  s.adjust('equipment', 'ptGildedOther', 1);
  s.resetSection('party');
  assert.equal(panel().em, base.em + 3 * 64 + 50);
  s.resetSection('artifact');
  assert.equal(panel().em, base.em + 3 * 64 + 100);
  s.switchMode(true);
  s.editRoll(s.simRows.value.find(row => row.k === 'em'), 1);
  assert.equal(s.baseline.value.r.panel.em, base.em + 3 * 64 + 100);
  assert.ok(panel().em > s.baseline.value.r.panel.em);
  await nextTick();
  const comparison = { ...build, equipmentBuffs: latest.equipment };
  assert.deepEqual(fullBuffDamage(comparison, latest.enemy, comparison, equipmentParty(latest)).panel, s.baseline.value.r.panel);
  s.resetAll();
  assert.deepEqual(panel(), base);
  assert.deepEqual(build.equipmentBuffs, { ptGilded: 0 });
});

test('Ganyu four-piece trials own separate Moonsign levels and trigger switches with or without allies', () => {
  const enemy = restoreEnemy();
  for (const [id, trigger, stat, gain] of [['15041', 'ptMoonCrit', 'cr', .15], ['15042', 'ptMoonEM', 'em', 60]]) {
    const b = defaultBuild();
    for (const piece of b.artifacts.slice(0,4)) piece.set = id;
    const key = trigger + 'Level';
    for (const p of [equipmentParty({}), equipmentParty({partyElements:['火','水'], partyTraits:{moon:1}})]) {
      const run = equipmentBuffs => fullBuffDamage({...b, equipmentBuffs}, enemy, b, p).panel[stat];
      const base = run({[trigger]: 0});
      assert.ok(Math.abs(run({}) - base - 2 * gain) < 1e-8);
      for (const level of [0,1,2]) {
        const picks = {[key]: level};
        assert.ok(Math.abs(run(picks) - base - level * gain) < 1e-8);
        assert.equal(run({...picks, [trigger]:0}), base);
        const block = comparisonBuffControls({...b, equipmentBuffs:picks}, p).find(g => g.set?.id === id);
        const values = buffValues([block], picks);
        assert.equal(values[key], level);
        assert.equal(values[trigger], level ? 1 : undefined);
        assert.equal(artifactPassiveTables(block.set, values, p, enemy)[0].current, level);
      }
    }
    b.artifacts[0].set = 'none';
    assert.equal(comparisonBuffControls(b,equipmentParty({})).some(g=>g.items.some(c=>c.key===key)), false);
  }
});

test('Ganyu artifact Moonsign is captured as gear and survives party resets and roll simulations', async t => {
  const scope = effectScope();
  t.after(() => scope.stop());
  const build = defaultBuild();
  build.weaponId = 15433;
  for (const p of build.artifacts.slice(0,4)) p.set = '15042';
  const setup = damageSetup({ a:build, enemy: { aura:'pyro' }, partyTraits:{moon:0} });
  let latest;
  const s = scope.run(() => useSingleSession({ build, setup }, (_, value) => { latest = value }));
  const em = () => s.result.value.r.panel.em;
  const shown = () => s.stats.value.find(row => row.key === 'em');
  const full = em();
  assert.equal(shown().value, String(Math.round(full)));
  s.adjust('equipment', 'ptMoonEMLevel', 1);
  assert.equal(em(), full - 60);
  assert.equal(shown().diff, '−60');
  assert.equal(shown().prior, String(Math.round(full)));
  assert.equal(s.dirty.value.artifact, true);
  assert.equal(s.dirty.value.party, false);
  assert.equal(s.baseline.value.r.panel.em, full);
  s.capture();
  s.adjust('partyElements', 0, '水');
  s.adjust('equipment', 'ptMoonEMLevel', 0);
  s.resetSection('party');
  assert.equal(em(), full - 120);
  s.adjust('stacks','netMoon',2);
  assert.equal(em(), full - 60);
  s.resetSection('artifact');
  assert.equal(em(), full);
  assert.equal(s.result.value.ev.ptMoonEMLevel, 1);
  assert.equal(s.now.value.stacks.netMoon, 2);
  s.switchMode(true);
  s.editRoll(s.simRows.value.find(row=>row.k==='em'), 1);
  assert.equal(s.baseline.value.r.panel.em, full);
  assert.ok(em() > full);
  await nextTick();
  assert.equal(latest.equipment.ptMoonEMLevel, 1);
  assert.equal(latest.equipment.netMoon, 2);
  s.resetAll();
  assert.equal(s.result.value.ev.ptMoonEMLevel, 2);
  assert.equal(s.now.value.stacks.netMoon, 0);
});

test('energy options include the exact weapon range and custom amount once', () => {
  assert.deepEqual(energyOptions(135, 215, 193), [
    { n:135, text:'135 点' }, { n:160, text:'160 点' }, { n:180, text:'180 点' },
    { n:193, text:'193 点' }, { n:200, text:'200 点' }, { n:215, text:'215 点' },
    { n:'custom', text:'自定义…' },
  ]);
  assert.deepEqual(energyOptions(180, 200, 180).map(o => o.n), [180, 200, 'custom']);
  const [energy] = bowLayout(15416, 1, {}, { totalEnergy: 315 }).fields;
  assert.ok(energy.energy);
  assert.deepEqual([energy.min, energy.max], [60, 360]);
  assert.deepEqual(energy.options, energyOptions(60, 360, 315));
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

test('a legacy per-bow ranking preset changes only the weapon, never party resonance', () => {
  const reference = { a: defaultBuild(), enemy: restoreEnemy(), partyElements: [] };
  const key = '15514:1';
  const rank = prefs => weaponRanking(reference, [key], 'bloom', 'current', prefs).rows[0].expected;
  const old = rank({ weaponParties: { 15514: { partyElements: ['火', '火', '冰'] } } });
  assert.equal(old, rank({ buffs: { [key]: { vulture: 2 } } }));
  assert.ok(old > rank());
  assert.deepEqual(reference.partyElements, []);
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

function bowLayout(weaponId, refinement, equipmentBuffs = {}, stackValues = {}) {
  const w = weapons.find(w => w.id === weaponId);
  const b = { ...defaultBuild(), weaponId, refinement, equipmentBuffs };
  const party = equipmentParty({});
  const gear = equipmentBuffControls(b, party).find(g => g.weapon);
  const ev = buffValues([gear], equipmentBuffs);
  const stacks = readStacks(stackValues);
  const layers = passiveBreakdown(w, refinement, ev, weaponCounts(weaponId, stacks) ?? party, 100, true);
  return passiveLayout(w, refinement, stacks, { gear, ev, layers });
}

test('Ganyu controls explain attack, reaction, weapon and set conditions in both views', () => {
  const build = { ...defaultBuild(), constellation: 6 };
  const party = equipmentParty({ partyElements: ['冰', '火', '水'], partyTraits: { moon: 2 } });
  const hints = new Map();
  function check(items) {
    for (const { key, hint, label, locked } of items) {
      assert.ok(hint?.trim() && hint !== label, key);
      if (locked) assert.match(hint, /治疗/);
      else hints.set(key, hint);
    }
  }
  for (const aura of ['pyro', 'electro']) {
    sharedBuffControls(build, restoreEnemy({ aura })).forEach(g => check(g.items));
  }
  for (const { id } of sets) {
    const artifacts = build.artifacts.map(a => ({ ...a, set: id }));
    for (const weaponId of [15303, 15502]) {
      equipmentBuffControls({ ...build, artifacts, weaponId }, party).forEach(g => check(g.items));
    }
  }
  const healing = build.artifacts.map(a => ({ ...a, set: '10010' }));
  for (const { id } of weapons) {
    check(bowLayout(id, 1).fields);
    const gear = equipmentBuffControls({ ...build, weaponId: id, artifacts: healing }, party);
    check(gear.find(g => g.weapon).items);
  }
  assert.match(hints.get('c1'), /绽发/);
  assert.match(hints.get('c4'), /3 秒/);
  assert.match(hints.get('bloomPyro'), /融化/);
  assert.match(hints.get('bloomElectro'), /超导/);
  assert.match(hints.get('heartGrace'), /4 秒/);
  assert.match(hints.get('finaleNormal'), /爆发/);
  assert.match(hints.get('finaleBurst'), /普攻/);
});

test('every bow separates unconditional effects from controls at every refinement', () => {
  for (const w of weapons) for (let r = 1; r <= w.maxRefinement; r++) {
    const scale = 1 + (r - 1) / 4;
    const pct = n => '+' + n * scale + '%';
    const expected = {
      15402: [pct(24)], 15405: [pct(40), '−10%'], 15414: [pct(16), pct(12)],
      15437: [pct(20)], 15501: [pct(20)], 15502: [pct(12)], 15503: ['+' + 60 * scale],
      15507: [pct(12)], 15508: [pct(16)], 15509: [pct(20)], 15511: [pct(12)],
      15512: [pct(16)], 15516: [pct(16)],
    };
    const layout = bowLayout(w.id, r);
    assert.deepEqual(layout.fixed.map(([, value]) => value), expected[w.id] ?? [], w.name);
    for (const entry of layout.fields) {
      assert.ok(entry.options.some(o => o.n === entry.value), w.name + ' ' + entry.key);
      const other = entry.options.find(o => !o.disabled && o.n !== entry.value && o.n !== 'custom');
      if (!other) continue;
      const change = { [entry.key]: other.n };
      const updated = entry.source === 'stacks' ? bowLayout(w.id, r, {}, change) : bowLayout(w.id, r, change);
      assert.deepEqual(updated.fixed, layout.fixed, w.name + ' ' + entry.key);
      assert.doesNotMatch(JSON.stringify(updated), /NaN|undefined/, w.name);
    }
    assert.doesNotMatch(JSON.stringify(layout), /NaN|undefined/, w.name);
  }
});

test('Amos, Hamayumi and Aqua only show incremental damage below fixed passives', () => {
  for (let r = 1; r <= 5; r++) {
    const scale = 1 + (r - 1) / 4;
    for (let amos = 0; amos <= 5; amos++) {
      const layout = bowLayout(15502, r, { amos });
      assert.deepEqual(layout.fixed, [['普攻与重击伤害', '+' + 12 * scale + '%']]);
      assert.deepEqual(layout.totals.map(([, value]) => value), [
        '+' + amos * 8 * scale + '%', '+' + Math.min(5, amos + 3) * 8 * scale + '%',
      ]);
      assert.deepEqual(layout.fields[0].benefits, []);
    }
    for (const active of [0, 1]) {
      const hamayumi = bowLayout(15414, r, { fullEnergy: active });
      assert.deepEqual(hamayumi.totals.map(([, value]) => value), [
        '+' + active * 16 * scale + '%', '+' + active * 12 * scale + '%',
      ]);
      const aqua = bowLayout(15508, r, { aqua: active });
      assert.deepEqual(aqua.fixed, [['生命值上限', '+' + 16 * scale + '%']]);
      assert.deepEqual(aqua.fields[0].benefits, [['伤害加成', '+' + active * 20 * scale + '%']]);
      assert.deepEqual(aqua.totals, []);
    }
  }
});
