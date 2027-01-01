import assert from 'node:assert/strict';
import { test } from 'node:test';
import catalog from '../app/data/catalog.json' with { type: 'json' };
import { GANYU_ID } from '../app/domain/my-characters.ts';
import { ascensionRanges, calculate, defaultBuild, defaultEnemy, isStoredBuild, validateBuild } from '../app/calculator/engine.ts';
import { loadoutCharacters, loadoutPanel, loadoutProfile, loadoutWeaponStats, newLoadout } from '../app/calculator/loadout.ts';
import { equipmentParty } from '../app/calculator/equipment-party.ts';
import { weaponPassive } from '../app/calculator/weapon-passive.ts';
import { showcaseLoadout } from '../app/calculator/ganyu/showcase-build.js';
import { loadoutUid, updateLoadouts, type SavedLoadout } from '../app/calculator/ganyu/loadout-store.js';

test('a UID owns its saved builds even when another showcase is imported', () => {
  const first = '123456789', second = '987654321';
  const profile = loadoutProfile(GANYU_ID);
  const snapshot = { a: newLoadout(profile), enemy: defaultEnemy() };
  const imported = { a: { ...snapshot.a, showcase: { uid: first } }, enemy: defaultEnemy() };
  const records: SavedLoadout[] = [{ id: 1, version: 1, name: '日常', snapshot: imported }];
  assert.equal(loadoutUid(records[0]!), first);
  const saved = updateLoadouts(records, [{ name: '日常', snapshot: imported }], 'ganyu', second);
  assert.deepEqual(saved.map(item => item.id), [2]);
  assert.equal(loadoutUid(saved[0]!), second);
  const [edited] = updateLoadouts(records, [{ ...saved[0]!, snapshot }], 'ganyu', second);
  assert.equal(edited!.version, 2);
  assert.equal(loadoutUid(edited!), second);
  assert.deepEqual(updateLoadouts(records, [], 'ganyu', first).map(item => item.id), [1]);
  assert.throws(() => updateLoadouts(records, [edited!], 'ganyu', first), /其他页面/);
  assert.throws(() => updateLoadouts(records, [{ name: '日常', snapshot }], 'ganyu', first), /名称/);
  assert.throws(() => updateLoadouts(records, [saved[0]!], 'ganyu', second), /其他页面/);
});

test('older sets without a UID stay separate until assigned, then appear only under that UID', () => {
  const snapshot = { a: newLoadout(loadoutProfile('10000007-冰')), enemy: defaultEnemy() };
  const old = { id: 6, version: 2, name: '冰旅行者', snapshot };
  const records = [old];
  const assign = { id: 6, version: 2, assign: true } as const;
  assert.equal(loadoutUid(old), '');
  assert.deepEqual(updateLoadouts(records, [], '10000007-冰', '123456789'), []);
  assert.throws(() => updateLoadouts(records, [assign], '10000007-风', '123456789'), /角色/);
  const [assigned] = updateLoadouts(records, [assign], '10000007-冰', '123456789');
  assert.deepEqual(assigned, { ...old, version: 3, uid: '123456789' });
  assert.throws(() => updateLoadouts(records, [assign], '10000007-冰', '987654321'), /已关联/);
  assert.deepEqual(updateLoadouts(records, [], '10000007-冰', '987654321'), []);
});

test('every visible character and traveler element has its own working loadout', () => {
  const visible = catalog.entries.filter(e => e.kind === 'characters' && !e.hidden);
  const keys = new Set<string>();
  for (const c of visible) {
    for (const element of c.variantElements ?? [undefined]) {
      const profile = loadoutProfile(element ? c.id + '-' + element : c.id);
      assert.equal(profile.character.id, c.id);
      assert.equal(profile.character.variantElement, element);
      assert.equal(profile.damage, false);
      assert.ok(!keys.has(profile.avatarKey));
      keys.add(profile.avatarKey);
      const build = newLoadout(profile);
      assert.equal(build.weaponId, 0, c.name);
      assert.ok(build.artifacts.every(piece => piece.set === 'none'));
      assert.deepEqual(loadoutWeaponStats(build), { attack: 0, secondary: null });
      assert.equal(loadoutPanel(profile, build).passive.name, '');
      assert.ok(isStoredBuild(build, profile), c.name);
      assert.ok(profile.weapons.every(w => w.weaponType === c.weaponType));
      for (const [level, ascension] of [[1, 0], [20, 0], [20, 1], [90, 6], [95, 6], [100, 6]] as const) {
        const { panel } = loadoutPanel(profile, { ...build, level, ascension });
        assert.ok(Object.values(panel).every(Number.isFinite), c.name);
        assert.ok(panel.hp > 0 && panel.atk > 0 && panel.def > 0 && panel.er >= 1, c.name);
      }
    }
  }
  assert.equal(keys.size, loadoutCharacters.length);
});

test('weapon stats distinguish ascension at the same level and flat, percentage or absent secondary stats', () => {
  const read = (weaponId: number, weaponLevel: number, weaponAscension: number) =>
    loadoutWeaponStats({ weaponId, weaponLevel, weaponAscension });
  const before = read(15502, 20, 0);
  const after = read(15502, 20, 1);
  assert.equal(Math.round(before.attack), 122);
  assert.equal(Math.round(after.attack), 153);
  assert.deepEqual(before.secondary, after.secondary);
  assert.equal(after.secondary?.stat, 'atkPct');
  assert.equal((after.secondary!.value * 100).toFixed(1), '19.1');
  const mastery = read(11503, 90, 6).secondary!;
  assert.equal(mastery.stat, 'em');
  assert.equal(Math.round(mastery.value), 198);
  assert.equal(read(15101, 70, 4).secondary, null);
  // The broken quest variant of 「一心传」名刀 retains its secondary stat at zero.
  assert.deepEqual(read(11420, 90, 6).secondary, { stat: 'atkPct', value: 0 });
});

test('all catalog weapons have working growth curves, correct type and upgrade limits', () => {
  const seen = new Set<number>();
  for (const c of loadoutCharacters) {
    const profile = loadoutProfile(c.key);
    for (const w of profile.weapons) {
      if (seen.has(w.id)) continue;
      seen.add(w.id);
      const build = newLoadout(profile);
      build.weaponId = w.id;
      build.weaponAscension = w.maxAscension;
      build.weaponLevel = ascensionRanges[w.maxAscension]![1]!;
      build.refinement = w.maxRefinement;
      const { attack, secondary } = loadoutWeaponStats(build);
      assert.ok(attack > 0, w.name);
      assert.equal(!!secondary, w.rarity >= 3, w.name);
      if (secondary) assert.ok(Number.isFinite(secondary.value), w.name);
      assert.deepEqual(validateBuild(build, profile), [], w.name);
      assert.ok(Object.values(loadoutPanel(profile, build).panel).every(Number.isFinite), w.name);
      assert.ok(validateBuild({ ...build, refinement: w.maxRefinement + 1 }, profile).length > 0);
    }
  }
  assert.deepEqual(seen, new Set(catalog.entries.filter(e => e.kind === 'weapons' && !e.hidden).map(e => Number(e.id))));
  const sword = loadoutProfile('10000089');
  assert.ok(!isStoredBuild({ ...newLoadout(sword), weaponId: 15502 }, sword));
  assert.ok(!isStoredBuild({ ...newLoadout(sword), weaponId: 11101 }, sword));
});

test('calculator profiles accept only their own sets and keep legacy Ganyu gear compatible', () => {
  const profile = loadoutProfile(GANYU_ID);
  const calculator = loadoutProfile(GANYU_ID, 'calculator');
  assert.equal(calculator.damage, true);
  assert.equal(calculator.avatarKey, 'ganyu');
  assert.ok(isStoredBuild(defaultBuild(), profile));
  assert.ok(!isStoredBuild(newLoadout(profile), calculator));
  assert.ok(isStoredBuild(newLoadout(calculator), calculator));
  assert.ok(isStoredBuild({ ...newLoadout(profile), weaponId: 15502 }, calculator));
  const amber = loadoutProfile('10000021', 'calculator');
  const build = newLoadout(amber);
  assert.equal(amber.damage, true);
  assert.ok(isStoredBuild(build, amber));
  assert.ok(!isStoredBuild({ ...build, weaponId: 0 }, amber));
  assert.ok(!isStoredBuild(build, profile));
  assert.ok(!isStoredBuild(defaultBuild(), amber));
  assert.ok(calculate(build, defaultEnemy()).errors.length > 0);
});

test('static panel combines ascension, weapon, flat and percentage affixes and two-piece bonuses', () => {
  const furina = loadoutProfile('10000089');
  const build = newLoadout(furina);
  build.weaponId = 11513;
  build.artifacts[0]!.set = build.artifacts[1]!.set = '15017';
  build.artifacts[0]!.main.value = 4780;
  build.artifacts[0]!.subs[0] = { stat: 'hpPct', value: 5.8 };
  const { base, panel } = loadoutPanel(furina, build);
  assert.equal(Math.round(base.hp), 15307);
  assert.equal(Math.round(panel.hp), Math.round(base.hp * 1.258 + 4780));
  assert.equal(panel.cr, 0.242);
  assert.equal(panel.cd.toFixed(3), '1.382');
  const raiden = loadoutProfile('10000052');
  assert.equal(loadoutPanel(raiden, newLoadout(raiden)).base.er, 1.32);
});

test('showcase builds check weapon type and traveler element', () => {
  const gear = {
    uid: '123456789', at: 'test', level: 90, ascension: 6, con: 3, talents: [8, 9, 10],
    weaponId: 11513, weaponLevel: 90, weaponAscension: 6, refine: 1, artifacts: Array(5).fill(null),
  };
  const traveler = loadoutProfile('10000007-冰');
  const saved = showcaseLoadout({ ...gear, travelerElement: '冰' }, traveler);
  assert.ok(isStoredBuild(saved?.snapshot.a, traveler));
  assert.equal(saved?.snapshot.a.talents.skill, 9);
  assert.equal(showcaseLoadout({ ...gear, travelerElement: '雷' }, traveler), null);
  assert.equal(showcaseLoadout(gear, loadoutProfile(GANYU_ID)), null);
});

const close = (actual: number, expected: number) => {
  assert.ok(Math.abs(actual - expected) < 1e-6, actual + ' ≠ ' + expected);
};
function equippedPanel(id: string, weaponId: number, weaponConditions: Record<string, number> = {},
    partyElements: string[] = [], refinement = 1, partyTraits: Record<string, number> = {}) {
  const profile = loadoutProfile(id);
  assert.ok(profile.weaponById.has(weaponId));
  const build = { ...newLoadout(profile), weaponId, weaponConditions, refinement };
  return loadoutPanel(profile, build, { partyElements, partyTraits });
}

function combatWeapon(id: string, weaponId: number, weaponConditions = {}, refinement = 1) {
  const profile = loadoutProfile(id);
  const build = { ...newLoadout(profile), weaponId, weaponConditions, refinement };
  const { base } = loadoutPanel(profile, build);
  return weaponPassive(profile.character, build, {}, base, base, 'combat');
}

test('蝶变 keeps overlapping buffs independent of instant energy restoration at every refinement', () => {
  const ranks = [[56, 36, 5], [72, 45, 5.5], [88, 54, 6], [104, 63, 6.5], [120, 72, 7]] as const;
  for (const [index, [crit, swirl, energy]] of ranks.entries()) {
    const equip = (conditions: Record<string, number>) => combatWeapon('10000089', 11522, conditions, index + 1);
    for (const loyalty of [0, 1]) for (const defiance of [0, 1]) for (const harvest of [0, 1]) {
      const passive = equip({ loyalty, defiance, harvest });
      close(passive.bonuses.cd ?? 0, loyalty * crit / 100);
      assert.equal(passive.bonuses.er, undefined);
      close(passive.other['星扩散伤害'] ?? 0, defiance * swirl);
      assert.equal(passive.notes.some(n => n.includes('恢复 ' + energy + ' 点')), Boolean(harvest));
      assert.deepEqual(passive.controls.map(c => c.value), [loyalty, defiance, harvest]);
    }
  }
});

test('蝶变 preserves the single selection in previously saved sets', () => {
  for (const [wind, key] of [[1, 'loyalty'], [2, 'defiance'], [3, 'harvest']] as const) {
    const old = combatWeapon('10000089', 11522, { wind });
    assert.deepEqual(old, combatWeapon('10000089', 11522, { [key]: 1 }));
  }
});

test('every weapon has a defined passive policy at every rank, with bounded controls and finite totals', () => {
  const seen = new Set<number>();
  for (const character of loadoutCharacters) {
    const profile = loadoutProfile(character.key);
    for (const weapon of profile.weapons) {
      if (seen.has(weapon.id)) continue;
      seen.add(weapon.id);
      for (let refinement = 1; refinement <= weapon.maxRefinement; refinement++) {
        const build = { ...newLoadout(profile), weaponId: weapon.id, refinement, weaponConditions: {} as Record<string, number>,
          weaponAscension: weapon.maxAscension, weaponLevel: ascensionRanges[weapon.maxAscension]![1]! };
        const party = { partyElements: [character.element, '火', '雷'], partyTraits: { moon: 2, energy: 240, natlan: 1 } };
        const idle = loadoutPanel(profile, build, party);
        assert.equal(weapon.passiveName, idle.passive.name, weapon.name);
        assert.equal(weapon.refinements[refinement - 1] ?? '', idle.passive.description, weapon.name + ' R' + refinement);
        assert.ok(idle.passive.controls.every(control => ['support', 'platform'].includes(control.key)));
        const weaponTriggers = { enabled: true, values: {} as Record<string, number> };
        // Re-evaluate controls that appear only when an earlier condition is enabled.
        for (let pass = 0; pass < 3; pass++) {
          const active = loadoutPanel(profile, { ...build, weaponTriggers }, party);
          assert.ok(Object.values(active.panel).every(Number.isFinite), weapon.name);
          assert.ok(active.special.every(row => Number.isFinite(row.value)), weapon.name);
          for (const control of active.passive.triggers) weaponTriggers.values[control.key] = control.max;
          const { base, panel, special } = loadoutPanel(profile, build, party);
          const passive = weaponPassive(character, build, party, base, base, 'combat');
          assert.deepEqual(panel, idle.panel, weapon.name + ' must ignore saved combat options');
          assert.deepEqual(special, idle.special, weapon.name + ' must not retain a combat multiplier');
          assert.ok(special.every(row => Number.isFinite(row.value)), weapon.name);
          assert.equal(!!passive.description, weapon.rarity >= 3, weapon.name);
          assert.equal(!!passive.name, weapon.rarity >= 3, weapon.name);
          assert.equal(new Set(passive.controls.map(c => c.key)).size, passive.controls.length);
          for (const values of [panel, passive.bonuses, passive.other]) {
            assert.ok(Object.values(values).every(Number.isFinite), weapon.name + ' R' + refinement);
          }
          for (const control of passive.controls) {
            assert.ok(control.max >= 1);
            assert.ok(control.value >= 0 && control.value <= control.max);
            if (!['support', 'platform'].includes(control.key)) build.weaponConditions[control.key] = control.max;
          }
        }
        weaponTriggers.enabled = false;
        const disabled = loadoutPanel(profile, { ...build, weaponTriggers }, party);
        assert.deepEqual(disabled.panel, idle.panel, weapon.name);
        assert.deepEqual(disabled.special, idle.special, weapon.name);
        assert.deepEqual(disabled.additional, idle.additional, weapon.name);
      }
    }
  }
  assert.equal(seen.size, catalog.entries.filter(e => e.kind === 'weapons' && !e.hidden).length);
});

test('permanent stats scale with refinement but hit-specific effects never inflate common stats', () => {
  close(equippedPanel(GANYU_ID, 15501).panel.cd, 1.084);
  close(equippedPanel(GANYU_ID, 15501, {}, [], 5).panel.cd, 1.284);
  const aqua = equippedPanel(GANYU_ID, 15508, { aqua: 1 });
  close(aqua.panel.hp, aqua.base.hp * 1.16);
  close(aqua.panel.cryo, 0);
  close(combatWeapon(GANYU_ID, 15508, { aqua: 1 }).other['伤害加成']!, 20);
  const amos = equippedPanel(GANYU_ID, 15502, { layers: 5 });
  close(amos.panel.cryo, 0);
  close(combatWeapon(GANYU_ID, 15502, { layers: 5 }).other['普攻与重击伤害']!, 52);
  const peak = equippedPanel(GANYU_ID, 15507, { layers: 4 }, [], 2);
  close(peak.panel.atk, peak.base.atk);
  close(combatWeapon(GANYU_ID, 15507, { layers: 4 }, 2).bonuses.atkPct!, .6);
  close(equippedPanel(GANYU_ID, 15507, { layers: 9 }).panel.atk, peak.base.atk);
  const furina = equippedPanel('10000089', 11513, { self: 3, teammates: 2 });
  close(furina.panel.hp, furina.base.hp);
  const active = combatWeapon('10000089', 11513, { self: 3, teammates: 2 });
  close(active.bonuses.hpPct!, .28);
  close(active.other['战技伤害']!, 24);
  close(furina.panel.hydro, 0);
});

test('the First Great Magic always counts its wearer, caps at three and agrees with the Ganyu calculator', () => {
  const team = ['火', '火', '冰'];
  const solo = equippedPanel('10000084', 15512);
  close(solo.panel.atk, solo.base.atk * 1.16);
  const lyney = equippedPanel('10000084', 15512, {}, team);
  close(lyney.panel.atk, lyney.base.atk * 1.73);
  close(lyney.passive.other['移动速度']!, 4);
  close(equippedPanel('10000084', 15512, {}, ['火','火','火'], 5).panel.atk, lyney.base.atk * 2.21);
  const ganyu = equippedPanel(GANYU_ID, 15512, {}, team);
  close(ganyu.panel.atk, ganyu.base.atk * 1.57);
  close(ganyu.passive.other['移动速度']!, 7);
  const build = { ...defaultBuild(), weaponId: 15512,
    equipmentParty: equipmentParty({ partyElements: team }) };
  close(ganyu.panel.atk, calculate(build, defaultEnemy()).panel!.atk);
  const ignored = equippedPanel(GANYU_ID, 15512, {}, ['', '无', '岩', '冰']);
  close(ignored.panel.atk, ignored.base.atk * 1.16);
  close(ignored.passive.other['移动速度']!, 4);
});

test('party passives respect region, distinct elements, matching teammates and character-specific effects', () => {
  const lamp = equippedPanel('10000073', 14511, {}, ['草','火','水'], 5);
  close(lamp.panel.em, equippedPanel('10000073', 14511).panel.em + 64 + 50);
  close(lamp.panel.dendro, .52);
  close(lamp.panel.hydro, 0);
  const chain = equippedPanel('10000104', 15431, {}, ['风','雷','火'], 1, { natlan: 1 });
  close(chain.passive.bonuses.atkPct!, .192);
  close(chain.panel.em, chain.base.em + 24);
  const liyue = equippedPanel('10000030', 13406, {}, ['风','水','冰'], 1, { liyue: 3 });
  close(liyue.panel.cr, liyue.base.cr + .12);
  const fjord = equippedPanel('10000046', 13424, {}, ['水','水','水']);
  close(fjord.panel.em, fjord.base.em);
  close(equippedPanel('10000046', 13424, {}, ['水','冰']).panel.em, fjord.base.em + 120);
  const traveler = equippedPanel('10000007-冰', 11521, { hit: 1 }, [], 2, { visited风: 1, visited岩: 1, visited雷: 1, visited水: 1 });
  close(traveler.passive.bonuses.cd!, .3);
  assert.deepEqual(equippedPanel('10000089', 11521, { resonance: 5, hit: 1 }, [], 2).passive.bonuses, {});
  close(combatWeapon('10000007-冰', 11434).other['爆发伤害']!, 36);
  close(combatWeapon('10000007-草', 11434).other['爆发伤害']!, 20);
});

test('conversions use the final source stat before adding the converted bonus exactly once', () => {
  const hu = loadoutProfile('10000046');
  const build = { ...newLoadout(hu), weaponId: 13501, weaponConditions: { low: 1 } };
  build.artifacts[0]!.main.value = 4780;
  build.artifacts[2]!.main = { stat: 'atkPct', value: 46.6 };
  const homa = loadoutPanel(hu, build);
  close(homa.panel.hp, homa.base.hp * 1.2 + 4780);
  close(homa.panel.atk, homa.base.atk * 1.466 + homa.panel.hp * .008);
  const grass = equippedPanel('10000052', 13509, { burst: 1 });
  close(grass.panel.er, grass.base.er + .55128);
  close(grass.panel.atk, grass.base.atk * (1 + (grass.panel.er - 1) * .28));
  const sword = equippedPanel('10000089', 11511, { layers: 3 });
  close(sword.panel.em, 0);
  const key = combatWeapon('10000089', 11511, { layers: 3 });
  close(key.bonuses.em!, sword.base.hp * (1 + key.bonuses.hpPct!) * .0056);
  const xiphos = equippedPanel('10000047', 11418);
  close(xiphos.panel.er, 1 + xiphos.panel.em * .00036);
  const shielded = equippedPanel('10000106', 12504, { layers: 5, shield: 1 });
  assert.equal(shielded.passive.bonuses.atkPct, undefined);
  close(shielded.other['护盾强效']!, 20);
  close(combatWeapon('10000106', 12504, { layers: 5, shield: 1 }).bonuses.atkPct!, .4);
});

test('resonance needs four members, supports two pairs, and never stacks a pair twice', () => {
  const team = (...partyElements: string[]) => equipmentParty({ partyElements }).resonance.effects;
  assert.deepEqual(team('火', '', '火'), []);
  assert.deepEqual(team('水', '雷', '草').map(e => e.name), ['交织之护']);
  assert.equal(team('水', '雷', '草')[0]!.other?.物理抗性, 15);
  assert.equal(team('风', '风', '风')[0]!.other?.移动速度, 10);
  assert.equal(team('岩', '岩', '岩')[0]!.other?.护盾强效, 15);
  assert.equal(team('冰', '冰', '冰').length, 1);
  assert.equal(team('火', '火', '火')[0]!.bonuses?.atkPct, .25);
  assert.deepEqual(team('雷', '雷', '冰').map(e => e.name), ['强能之雷', '粉碎之冰']);
  assert.equal(team('草', '水', '草')[0]!.bonuses?.em, 50);
  const water = equippedPanel(GANYU_ID, 15508, {}, ['水','冰','水']);
  close(water.panel.hp, water.base.hp * 1.41);
  close(water.panel.cr, water.base.cr);
  for (const aura of ['none', 'cryo', 'frozen', 'pyro'] as const) {
    const enemy = { ...defaultEnemy(), aura };
    const withTeam = calculate({ ...defaultBuild(), equipmentParty: water.party }, enemy);
    const solo = calculate(defaultBuild(), enemy);
    close(withTeam.panel!.cr, solo.panel!.cr);
    const arrow = (r: typeof solo) => r.rows.find(h => h.id === 'arrow')!.cr;
    close(arrow(withTeam) - arrow(solo), ['cryo', 'frozen'].includes(aura) ? .15 : 0);
  }
});

test('only persistent weapon attributes enter a loadout, including previously saved combat states', () => {
  const old = equippedPanel('10000089', 11522, { wind: 1, loyalty: 1, defiance: 1, harvest: 1 });
  assert.deepEqual(old.panel, equippedPanel('10000089', 11522).panel);
  assert.deepEqual(old.passive.controls, []);
  assert.deepEqual(old.passive.other, {});
  assert.deepEqual(equippedPanel('10000046', 13405, { enemies: 1 }).passive.bonuses, {});
  assert.deepEqual(equippedPanel('10000079', 12435, { song: 1, repeat: 1 }).passive.bonuses, {});
  assert.deepEqual(equippedPanel('10000088', 14430, { skill: 1 }, ['水']).passive.bonuses, {});
  close(equippedPanel('10000079', 12426, { support: 100 }).passive.bonuses.atkPct!, .24);
  close(equippedPanel('10000062', 15415, { platform: 1 }).passive.bonuses.atk!, 66);
  assert.deepEqual(equippedPanel(GANYU_ID, 15415, { platform: 1 }).passive.controls, []);
});

function sheet(id: string, weaponId: number, constellation = 0, partyElements: string[] = [], ascension = 6) {
  const profile = loadoutProfile(id);
  assert.ok(profile.weaponById.has(weaponId));
  const build = { ...newLoadout(profile), weaponId, constellation, ascension, level: ascensionRanges[ascension]![1]! };
  return loadoutPanel(profile, build, { partyElements });
}

test('ascension gates and passive conversions use the correct source stat', () => {
  const kokomi = sheet('10000054', 14401, 0, [], 0);
  close(kokomi.panel.cr, -.95);
  close(kokomi.panel.healing, .25);
  close(sheet('10000025', 11401, 0, [], 3).panel.hydro, 0);
  close(sheet('10000025', 11401, 0, [], 4).panel.hydro, .20);
  const mona = sheet('10000041', 14401);
  close(mona.panel.hydro, .20 * mona.panel.er);
  const raiden = sheet('10000052', 13509);
  close(raiden.panel.electro, .4 * (raiden.panel.er - 1));
  const linnea = sheet('10000130', 15516);
  close(linnea.panel.em, .05 * linnea.panel.def);
  const sandrone = sheet('10000133', 12401);
  close(sandrone.panel.em - sandrone.base.em, Math.min(160, .08 * sandrone.panel.atk));
  const arle = sheet('10000096', 13513, 0, ['火','岩','岩']);
  close(arle.other.物理抗性!, Math.min(20, (arle.panel.atk - 1000) / 100));
  close(arle.panel.pyro, 0);
});

test('constellations apply only at the unlock level, including enhanced and capped conversions', () => {
  for (const [id, weapon, rank, stat, delta] of [
    ['10000079', 12401, 1, 'hpPct', .20], ['10000107', 14401, 2, 'em', 125],
    ['10000039', 15401, 6, 'hpPct', .25], ['10000007-风', 11401, 2, 'er', .16],
  ] as const) {
    close(sheet(id, weapon, rank).panel[stat] - sheet(id, weapon, rank - 1).panel[stat], delta);
  }
  const flins = sheet('10000120', 13401, 4);
  const before = sheet('10000120', 13401, 3);
  close(flins.panel.atk - before.panel.atk, flins.base.atk * .20);
  close(flins.panel.em - before.panel.em, flins.panel.atk * .10 - before.panel.atk * .08);
  const nilou = sheet('10000070', 11505, 6, ['水','冰','冰']);
  const base = sheet('10000070', 11505, 5, ['水','冰','冰']);
  close(nilou.panel.cr, base.panel.cr + Math.min(.30, nilou.panel.hp * .000006));
  close(nilou.panel.cd, base.panel.cd + Math.min(.60, nilou.panel.hp * .000012));
  const profile = loadoutProfile('10000109');
  const build = { ...newLoadout(profile), weaponId: 14511, constellation: 6 };
  for (const em of [0, 300, 800]) {
    build.artifacts[2]!.main = { stat: 'em', value: em };
    const { base, panel } = loadoutPanel(profile, build);
    const points = Math.max(0, Math.min(500, panel.em - 500));
    close(panel.cr, base.cr + .0004 * points);
    close(panel.cd, base.cd + .0016 * points);
  }
});

test('team talents count the right members even before resonance activates', () => {
  const yelan = (team: string[], ascension = 6) => sheet('10000060', 15401, 0, team, ascension).panel.hpPct;
  close(yelan([], 0), 0);
  close(yelan([]), .06);
  close(yelan(['火','火']), .12);
  close(yelan(['水','冰','火']), .18 + .25);
  close(yelan(['雷','火','草']), .30);
  close(sheet('10000091', 12401, 0, ['水','水','冰']).panel.atkPct, .40);
  const zibai = sheet('10000126', 11401, 0, ['岩','水','水']);
  close(zibai.panel.defPct, .15);
  close(zibai.panel.em, zibai.base.em + 120);
  const varka = sheet('10000128', 12401, 0, ['水', '冰', '火']);
  close(varka.panel.pyro, Math.min(.25, varka.panel.atk / 10000));
  close(varka.panel.anemo, varka.panel.pyro);
  close(varka.panel.hydro, 0);
  const charlotte = equippedPanel('10000088', 14401, {}, ['水','冰','火'], 1, { fontaine: 2 });
  close(charlotte.panel.healing, .10);
  close(charlotte.panel.cryo, .05);
  const liyue = equippedPanel('10000030', 13406, {}, ['岩'], 1, { liyue: 3 });
  close(liyue.passive.bonuses.cr!, .06);
  const traveler = equippedPanel('10000007-冰', 11521, {}, [], 2, { travelerUnlocked: 1, visited风: 1, visited草: 1 });
  close(traveler.panel.cr, equippedPanel('10000007-冰', 11521).panel.cr + .10);
  close(traveler.panel.cd, traveler.base.cd + .2 + .18);
  close(traveler.panel.em, 60 + .08 * traveler.panel.atk);
});

test('weapon attribute conversions never feed back into an attack to mastery passive', () => {
  const profile = loadoutProfile('10000120');
  const build = { ...newLoadout(profile), weaponId: 13511 };
  build.artifacts[2]!.main = { stat: 'em', value: 187 };
  const { panel, base } = loadoutPanel(profile, build);
  close(panel.atk, base.atk + 187 * .52);
  close(panel.em, 187 + .08 * base.atk);
});

test('roster keeps first-seen loadouts but the showcase only exposes the latest equipment and panel', async () => {
  const { loadoutAdditions, loadoutMembers, loadoutRoster, loadoutShowcases } = await import('../app/calculator/loadout-roster.ts');
  const { mergeCharacterShowcase, prepareShowcaseRoster, showcaseRosters, validateCharacter, withoutShowcaseUids } = await import('../app/domain/my-characters.ts');
  const uid = '123456789';
  const gear = { uid, at:'first', level:90, ascension:6, con:0, talents:[9,9,9], weaponId:15502,
    weaponLevel:90, weaponAscension:6, refine:1, artifacts:Array(5).fill(null), panel:{atk:2100} };
  const initial = validateCharacter({id:GANYU_ID, plans:[], showcase:gear});
  const latest = {...gear, weaponId:15507, at:'second', panel:{atk:2300}};
  const changed = mergeCharacterShowcase(initial, {...initial, showcase:latest})!;
  assert.deepEqual(changed.showcase, latest);
  assert.equal(changed.loadoutHistory?.length, 1);
  assert.equal(changed.loadoutHistory![0]!.panel, undefined);
  const read = (item: typeof initial, id = uid) => loadoutMembers(showcaseRosters([item]).get(id)!, [item]);
  const editions = (item: typeof initial, id = uid) => loadoutShowcases(read(item, id)).get(GANYU_ID)!;
  const counts = new Map([['ganyu',1]]);
  const before = loadoutRoster(read(initial), counts);
  const after = loadoutRoster(read(changed), counts);
  assert.equal(after[0]!.count, 3);
  assert.deepEqual(loadoutAdditions(before, after), {roles:[],sets:['甘雨']});
  assert.deepEqual(editions(validateCharacter(changed)).map(r => [r.edition, r.snapshot.a.weaponId]), [[2,15507],[1,15502]]);
  const panelOnly = {...latest, panel:{atk:2450}, nickname:'新昵称', rosterPosition:3};
  const updated = mergeCharacterShowcase(changed, {...initial, showcase:panelOnly})!;
  assert.deepEqual(showcaseRosters([updated]).get(uid)?.map(m => m.gear), [panelOnly]);
  assert.deepEqual(loadoutAdditions(after, loadoutRoster(read(updated), counts)), {roles:[],sets:[]});
  const restored = mergeCharacterShowcase(updated, initial)!;
  assert.deepEqual(editions(restored).map(r => [r.edition,r.snapshot.a.weaponId]), [[1,15502],[2,15507]]);
  const absent = prepareShowcaseRoster([restored], [{...initial,id:'10000021'}], uid);
  const retained = mergeCharacterShowcase(restored, absent.find(m => m.id === GANYU_ID)!)!;
  assert.equal(retained.showcase?.offShowcase,true);
  assert.equal(retained.showcase?.panel?.atk,2100);
  assert.equal(editions(retained).length,2);
  const withNew = [retained,absent[0]!];
  const roster = loadoutRoster(loadoutMembers(showcaseRosters(withNew).get(uid)!,withNew), counts);
  assert.deepEqual(loadoutAdditions(after,roster),{roles:['安柏'],sets:[]});
  const other = '987654321';
  const shared = mergeCharacterShowcase(retained, {...initial,showcase:{...latest,uid:other}})!;
  assert.equal(editions(shared,other).length,1);
  assert.equal(editions(shared).length,2);
  assert.equal(withoutShowcaseUids(shared,new Set([uid]))?.loadoutHistory,undefined);
});

test('picker and owned cards keep the archive order, with separate records for traveler elements', async () => {
  const { loadoutMembers, loadoutRoster } = await import('../app/calculator/loadout-roster.ts');
  const { mergeCharacterShowcase, showcaseRosters } = await import('../app/domain/my-characters.ts');
  const { compareCatalogEntries, defaultCatalogSort } = await import('../app/utils/catalog-sort.ts');
  const { expandTravelerEntries } = await import('../app/utils/traveler-variants.ts');
  const all = expandTravelerEntries(catalog.entries.filter(c => c.kind === 'characters' && !c.hidden) as typeof loadoutCharacters)
    .sort((a,b) => compareCatalogEntries(a,b,defaultCatalogSort));
  assert.deepEqual(loadoutCharacters.map(c => c.name),all.map(c => c.name));
  const uid = '123456789';
  const gear = {uid,at:'first',level:90,ascension:6,con:0,talents:[9,9,9],weaponId:11501,
    weaponLevel:90,weaponAscension:6,refine:1,artifacts:Array(5).fill(null),travelerElement:'风'};
  const traveler = {id:'10000007',plans:[],showcase:gear};
  const updated = mergeCharacterShowcase(traveler,{...traveler,showcase:{...gear,travelerElement:'岩'}})!;
  const actual = loadoutRoster(loadoutMembers(showcaseRosters([updated]).get(uid)!,[updated]),
    new Map([['10000007-风',1],['ganyu',2]]));
  assert.deepEqual(actual.map(m => m.actor.key),loadoutCharacters.filter(c => [GANYU_ID,'10000007-风','10000007-岩'].includes(c.key)).map(c=>c.key));
  assert.equal(actual.find(m => m.actor.key === '10000007-风')?.count,2);
  assert.equal(actual.find(m => m.actor.key === '10000007-岩')?.count,1);
});
