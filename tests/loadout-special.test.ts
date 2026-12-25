import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadoutCharacters, loadoutLayers, loadoutPanel, loadoutProfile, newLoadout, pruneLoadoutConditions } from '../app/calculator/loadout.ts';
import { panelChanges, statComparison } from '../app/calculator/ganyu/panel-changes.js';
import type { PartyInput } from '../app/calculator/equipment-party.ts';

function setup(key: string, weaponId: number, set = '', constellation = 0) {
  const profile = loadoutProfile(key);
  assert.ok(profile.weaponById.has(weaponId));
  const build = { ...newLoadout(profile), weaponId, constellation };
  if (set) for (const piece of build.artifacts.slice(0, 4)) piece.set = set;
  const result = (party: PartyInput = {}) => loadoutPanel(profile, build, party);
  const bonus = (label: string, party?: PartyInput) => result(party).special.find(r => r.label === label);
  const amount = (label: string, party?: PartyInput) => bonus(label, party)?.value ?? 0;
  return { build, result, bonus, amount };
}
const close = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-7, actual + ' ≠ ' + expected);

test('Amos flight stacks change only the matching attacks, with permanent effects retained when off', () => {
  const { result, build, amount } = setup('10000037', 15502, 'wanderer');
  const idle = result();
  assert.equal(idle.passive.triggers[0]?.max, 5);
  build.weaponTriggers = { enabled: true, values: { layers: 5 } };
  assert.deepEqual(result().panel, idle.panel);
  assert.equal(amount('普通攻击伤害'), 52);
  assert.equal(amount('重击伤害'), 87);
  build.refinement = 5;
  assert.equal(amount('重击伤害'), 139);
  build.weaponTriggers.enabled = false;
  assert.equal(amount('重击伤害'), 59);
  build.weaponTriggers = { enabled: true, values: { layers: 6 } };
  assert.equal(amount('重击伤害'), 59);
});

test('Homa adds the low-HP conversion exactly once after weapon HP, artifacts and Hydro resonance', () => {
  const { result, build } = setup('10000046', 13501);
  build.artifacts[0]!.main.value = 4780;
  const party = { partyElements: ['水', '水', '火'] };
  const idle = result(party);
  build.weaponTriggers = { enabled: true, values: { low: 1 } };
  const active = result(party);
  close(active.panel.hp, idle.base.hp * 1.45 + 4780);
  close(active.panel.atk - idle.panel.atk, active.panel.hp * .01);
  assert.deepEqual(active.special, idle.special);
  build.weaponTriggers.enabled = false;
  assert.deepEqual(result(party).panel, idle.panel);
});

test('independent weapon conditions separate stat boosts, attack bonuses and movement effects', () => {
  const { build, result, amount } = setup('10000089', 11522);
  const idle = result();
  build.weaponTriggers = { enabled: true, values: { loyalty: 1, defiance: 1 } };
  close(result().panel.cd - idle.panel.cd, .56);
  assert.equal(amount('星扩散伤害'), 36);
  assert.deepEqual(result().other, {});
  const magic = setup('10000037', 15512).result({ partyElements: ['水'] });
  assert.equal(magic.other.移动速度, undefined);
  assert.equal(magic.additional[0]?.other.移动速度, 4);
  assert.ok(magic.effects.some(row => row.team && row.bonuses.atkPct));
});

test('turning an effect off differs from choosing a condition with a penalty', () => {
  const bow = setup('10000037', 15304);
  assert.equal(bow.amount('重击伤害'), 0);
  bow.build.weaponTriggers = { enabled: true, values: { close: 0 } };
  assert.equal(bow.amount('重击伤害'), -10);
  bow.build.weaponTriggers.values.close = 1;
  assert.equal(bow.amount('重击伤害'), 36);
  const sword = setup('10000089', 11410);
  assert.equal(sword.amount('所有伤害'), 0);
  sword.build.weaponTriggers = { enabled: true, values: { unhurt: 1 } };
  assert.equal(sword.amount('所有伤害'), 12);
});

test('merge only matching attacks and retain the source of each contribution', () => {
  const { amount, bonus, result, build } = setup('10000037', 15502, 'wanderer');
  assert.equal(amount('普通攻击伤害'), 12);
  assert.equal(amount('重击伤害'), 47);
  assert.deepEqual(bonus('重击伤害')!.sources, [
    { name: '阿莫斯之弓', value: 12 }, { name: '流浪大地的乐团 4件', value: 35 },
  ]);
  build.weaponConditions = { layers: 5 };
  build.refinement = 5;
  assert.equal(amount('重击伤害'), 59);
  assert.equal(result().panel.cryo, 0);
  build.artifacts[3]!.set = 'none';
  assert.equal(amount('重击伤害'), 24);
  assert.equal(result().panel.em, 80);
  assert.equal(setup('10000037', 15405, 'wanderer').amount('重击伤害'), 25);
});

test('set thresholds, weapon restrictions and conditional parts are independent', () => {
  assert.equal(setup('10000037', 15401, 'gladiator').amount('普通攻击伤害'), 0);
  assert.equal(setup('10000034', 12401, 'gladiator').amount('普通攻击伤害'), 35);
  assert.equal(setup('10000034', 12401, 'wanderer').amount('重击伤害'), 0);
  const furina = setup('10000089', 11514, '15032');
  furina.build.weaponConditions = { geo: 1, backstage: 1 };
  assert.equal(furina.amount('元素战技伤害'), 69);
  assert.equal(furina.amount('普通攻击伤害'), 16);
  assert.deepEqual(furina.bonus('元素战技伤害')!.sources.map(r => r.value), [24, 20, 25]);
  assert.equal(setup('10000037', 15401, '15030').amount('元素爆发伤害'), 10);
  assert.equal(setup('10000037', 15401, '15031').amount('重击伤害'), 15);
  for (const set of ['blizzard', '15026', '15037', '15041', '15042']) {
    const { result } = setup('10000037', 15508, set);
    assert.deepEqual(result({ partyElements: ['火','水','冰'], partyTraits: { moon: 2 } }).special, []);
  }
});

test('ER conversion uses final sheet, caps the set only and keeps burst crit out of global crit', () => {
  const { amount, build, result } = setup('10000052', 13415, 'emblem', 2);
  const { base, panel } = result();
  close(amount('元素爆发伤害'), 16 + panel.er * 25);
  close(amount('元素爆发暴击率'), 6);
  close(panel.cr, base.cr);
  close(amount('梦想一刀与梦想一心无视防御'), 60);
  build.refinement = 5;
  for (const a of build.artifacts) a.subs[0] = { stat: 'er', value: 30 };
  close(amount('元素爆发伤害'), 75 + 32);
});

test('mastery conversions and gated crit bonuses stack with the correct attack only', () => {
  const { amount, build, result } = setup('10000069', 15502, 'wanderer', 1);
  close(amount('重击伤害'), 51.8);
  close(amount('元素爆发伤害'), 4.8);
  close(amount('重击暴击率'), 15);
  close(result().panel.cr, result().base.cr);
  build.ascension = 3;
  build.level = 60;
  close(amount('重击伤害'), 47);
  close(amount('元素爆发伤害'), 0);
  build.constellation = 0;
  close(amount('重击暴击率'), 0);
  const nahida = setup('10000073', 14511);
  for (const a of nahida.build.artifacts.slice(2)) a.main = { stat: 'em', value: 187 };
  const team = { partyElements: ['草','草','草'] };
  close(nahida.amount('灭净三业伤害', team), 80);
  close(nahida.amount('灭净三业暴击率', team), 24);
  close(nahida.result(team).panel.cr, .05);
});

test('flat skill damage uses finalized HP or DEF and remains separate from damage bonus', () => {
  const { result, amount, bonus } = setup('10000079', 12510, '15030', 6);
  const { panel } = result();
  assert.equal(bonus('普通攻击伤害值')!.unit, '点');
  close(amount('普通攻击伤害值'), panel.def * .4);
  close(amount('元素爆发伤害值'), panel.hp * .06);
  close(amount('元素爆发伤害'), 10);
  close(amount('元素爆发暴击率'), 10);
  close(amount('元素爆发暴击伤害'), 0);
  const zhongli = setup('10000030', 13501);
  close(zhongli.amount('元素爆发伤害值'), zhongli.result().panel.hp * .33);
});

test('team bonuses account for occupied slots, fixed wearer energy and Moon Sign', () => {
  const bow = setup('10000037', 15416);
  close(bow.amount('元素爆发伤害', { partyTraits: { energy: 240 } }), 7.2);
  close(bow.amount('元素爆发伤害', { partyElements: ['水','火'], partyTraits: { energy: 160 } }), 26.4);
  const plumage = setup('10000037', 15514);
  close(plumage.amount('重击伤害', { partyElements: ['冰','火'] }), 20);
  close(plumage.amount('重击伤害', { partyElements: ['冰','火','火'] }), 48);
  const flins = setup('10000120', 13433, '15005', 6);
  const team = { partyElements: ['水'], partyTraits: { moon: 2 } };
  close(flins.amount('月感电伤害'), 32);
  close(flins.amount('月感电伤害', team), 64);
  close(flins.amount('月感电伤害擢升', team), 45);
  close(flins.amount('月感电伤害擢升', { partyTraits: team.partyTraits }), 35);
  const goddess = setup('10000125', 14401, '', 6);
  close(goddess.amount('月曜反应伤害擢升'), 20);
});

test('all character variants have finite, traceable values with talents and constellations unlocked', () => {
  for (const actor of loadoutCharacters) {
    const profile = loadoutProfile(actor.key);
    const build = { ...newLoadout(profile), constellation: 6 };
    const { special } = loadoutPanel(profile, build, { partyElements: ['火', '水', '草'], partyTraits: { witch: 1, witchAlly: 1, moon: 2 } });
    assert.equal(special.length, new Set(special.map(r => r.label)).size);
    for (const { label, sources, value } of special) {
      assert.ok(Number.isFinite(value) && sources.length && label, actor.name);
      close(value, sources.reduce((sum, s) => sum + s.value, 0));
    }
  }
});

test('solo baseline excludes party counts, keeps charged damage, and ignores a paused team', () => {
  const profile = loadoutProfile('10000037');
  const { build } = setup(profile.character.key, 15512, 'wanderer');
  const party = { partyElements: ['冰', '冰', '风'] };
  const { solo, team, current, enabled } = loadoutLayers(profile, build, party);
  assert.equal(enabled, true);
  assert.equal(team, current);
  assert.equal(solo.special.find(row => row.label === '重击伤害')?.value, 51);
  close(solo.panel.atk, solo.base.atk);
  close(team.panel.atk - solo.panel.atk, solo.base.atk * .48);
  const paused = loadoutLayers(profile, build, { ...party, teamEnabled: false });
  assert.deepEqual(paused.current, solo);
  const self = loadoutLayers(profile, build, { teamEnabled: true });
  close(self.team.panel.atk - solo.panel.atk, solo.base.atk * .16);
  const yelan = loadoutProfile('10000060');
  const layers = loadoutLayers(yelan, { ...newLoadout(yelan), weaponId: 15502 }, { teamEnabled: true });
  close(layers.team.panel.hp - layers.solo.panel.hp, layers.solo.base.hp * .06);
});

test('Hu Tao shares one HP condition with Homa after team HP and ATK conversions', () => {
  const profile = loadoutProfile('10000046');
  const { build } = setup(profile.character.key, 13501, 'shimenawa');
  build.weaponTriggers = { enabled: true, values: { low: 1 } };
  build.panelConditions = { shimenawa: 1 };
  const party = { teamEnabled: true, partyElements: ['水', '水', '火'] };
  const { solo, team, current } = loadoutLayers(profile, build, party);
  close(team.panel.hp - solo.panel.hp, solo.base.hp * .25);
  close(team.panel.atk - solo.panel.atk, solo.base.atk * .25 + solo.base.hp * .25 * .008);
  close(current.panel.atk - team.panel.atk, team.panel.hp * .01);
  close(current.panel.pyro - team.panel.pyro, .33);
  assert.equal(current.conditions.find(c => c.key === 'low')?.linked, true);
  assert.equal(team.special.length, 0);
  assert.deepEqual(current.special.map(row => row.value), [50, 50, 50]);
  build.ascension = 3;
  build.level = 60;
  const low = loadoutLayers(profile, build, party);
  close(low.current.panel.pyro, 0);
  close(low.current.panel.atk - low.team.panel.atk, low.team.panel.hp * .01);
});

test('Polar Star stacks remain separate from persistent skill, burst and charged bonuses', () => {
  const profile = loadoutProfile('10000037');
  const { build } = setup(profile.character.key, 15507, 'wanderer');
  build.weaponTriggers = { enabled: true, values: { layers: 4 } };
  build.panelConditions = { field: 1 };
  const { solo, current } = loadoutLayers(profile, build);
  assert.deepEqual(current.special, solo.special);
  assert.deepEqual(solo.special.map(row => row.value), [12, 12, 35]);
  close(current.panel.atk - solo.panel.atk, solo.base.atk * .48);
  close(current.panel.cryo - solo.panel.cryo, .2);
  const changes = panelChanges(solo, current, [['atk', '攻击力'], ['cryo', '冰伤加成']]);
  assert.deepEqual(changes.map((r: {change: string}) => r.change), ['+453', '+20.0%']);
});

test('Raiden skill and Emblem use the final ER after Engulfing Lightning triggers', () => {
  const profile = loadoutProfile('10000052');
  const { build } = setup(profile.character.key, 13509, 'emblem');
  build.weaponTriggers = { enabled: true, values: { burst: 1 } };
  build.panelConditions = { eye: 1 };
  const { solo, current } = loadoutLayers(profile, build);
  close(current.panel.er - solo.panel.er, .30);
  close(current.panel.electro - solo.panel.electro, .12);
  const burst = current.special.find(r => r.label === '元素爆发伤害')!;
  close(burst.value, current.panel.er * 25 + 27);
  assert.equal(burst.sources.length, 2);
  build.talents.skill = 1;
  close(loadoutPanel(profile, build).special[0]!.value, current.panel.er * 25 + 19.8);
});

test('changing sets drops obsolete triggers, and target crit never changes global crit', () => {
  const profile = loadoutProfile('10000089');
  const { build } = setup(profile.character.key, 11513, '15032');
  build.panelConditions = { '15032': 1 };
  const { solo, current } = loadoutLayers(profile, build);
  assert.equal(solo.special.find(r => r.label === '元素战技伤害')?.value, 45);
  assert.equal(current.special.find(r => r.label === '元素战技伤害')?.value, 70);
  for (const piece of build.artifacts) piece.set = 'blizzard';
  pruneLoadoutConditions(profile, build, {});
  assert.equal(build.panelConditions, undefined);
  assert.equal(loadoutLayers(profile, build).combat, false);
  build.panelConditions = { blizzard: 2 };
  const frozen = loadoutLayers(profile, build);
  assert.equal(frozen.current.panel.cr, frozen.solo.panel.cr);
  assert.equal(frozen.current.special.find(r => r.label === '对目标暴击率')?.value, 40);
});

test('comparison uses displayed rounding, omits missing originals, and keeps negative differences', () => {
  const result = statComparison('atk', 942.92, 1395.53);
  assert.equal(result.change, '+453');
  assert.equal(statComparison('cr', .3123, .3124).change, '—');
  assert.equal(statComparison('cr', .3123, .31).change, '−0.2%');
  assert.equal(statComparison('er', undefined, 1).change, '—');
  assert.equal(statComparison('er', undefined, 1).before, '—');
});
