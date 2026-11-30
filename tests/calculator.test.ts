import { test } from "node:test";
import assert from "node:assert/strict";
import {
  defaultBuild,
  defaultEnemy,
  calculate,
  resistanceMultiplier,
  defenseMultiplier,
  demoArtifacts,
  restoreSession,
  validateBuild,
  validateEnemy,
  weapons,
} from "../app/calculator/engine.ts";
import type { Build } from "../app/calculator/engine.ts";
const close = (actual: number, expected: number) =>
  assert.ok(Math.abs(actual - expected) < 1e-7, `${actual} != ${expected}`);
const run = (b = defaultBuild(), e = defaultEnemy()) => {
  const r = calculate(b, e);
  assert.deepEqual(r.errors, []);
  return r;
};
const row = (b: Build, id: string) => run(b).rows.find((r) => r.id === id)!;
const equip = (b: Build, set: Build["artifacts"][number]["set"]) =>
  b.artifacts.slice(0, 4).forEach((a) => (a.set = set));

test("independent level 90 Amos R1 fixture, raw data and 16 direct damage segments", () => {
  const r = run();
  assert.equal(r.rows.length, 16);
  const atk = (334.849732 + 608.0745972) * (1 + 0.496152);
  const arrow = atk * 2.304 * 1.12 * 0.5 * 0.9;
  const bloom = atk * 3.9168 * 1.36 * 0.5 * 0.9;
  close(r.panel!.atk, atk);
  close(r.panel!.cd, 0.884);
  close(r.panel!.cr, 0.05);
  close(r.rows.find((r) => r.id === "arrow")!.nonCrit, arrow);
  close(r.rows.find((r) => r.id === "bloom")!.nonCrit, bloom);
  close(r.totals[0]!.expected, (arrow + bloom) * (1 + 0.05 * 0.884));
  close(r.rows.find((r) => r.id === "skillCast")!.ratio, 2.376);
  close(r.rows.find((r) => r.id === "burst")!.ratio, 1.264896);
});
test("independent Aqua R1 fixture, CRIT DMG and conditional bonus", () => {
  const b = defaultBuild();
  b.weaponId = 15508;
  const atk = 334.849732 + 541.829758;
  close(row(b, "arrow").nonCrit, atk * 2.304 * 1.2 * 0.5 * 0.9);
  close(run(b).panel!.cd, 0.884 + 0.882048);
  close(run(b).panel!.hp, 9796.728784 * 1.16);
  b.conditions.aqua = false;
  close(row(b, "burst").bonus, 0);
  close(run(b).panel!.hp, 9796.728784 * 1.16);
});
test("negative, normal and high RES branches; level-based defense", () => {
  close(resistanceMultiplier(-0.15), 1.075);
  close(resistanceMultiplier(0), 1);
  close(resistanceMultiplier(0.1), 0.9);
  close(resistanceMultiplier(0.75), 0.25);
  close(resistanceMultiplier(1), 0.2);
  close(defenseMultiplier(90, 100), 190 / 390);
});
test("Amos bloom gains 3 flight stacks, caps at 5, excludes E Q and plunge", () => {
  const b = defaultBuild();
  close(row(b, "bloom").bonus, 0.36);
  b.conditions.amosStacks = 4;
  close(row(b, "bloom").bonus, 0.52);
  close(row(b, "arrow").bonus, 0.44);
  for (const id of ["skillCast", "burst", "lowPlunge"])
    close(row(b, id).bonus, 0);
  b.refinement = 5;
  close(row(b, "bloom").bonus, 1.04);
});
test("A1 only subsequent Frostflake pair, does not double-count crit base", () => {
  const b = defaultBuild();
  b.conditions.a1 = true;
  close(row(b, "arrow").cr, 0.25);
  close(row(b, "bloom").cr, 0.25);
  close(row(b, "charge1").cr, 0.05);
  close(row(b, "burst").cr, 0.05);
  b.ascension = 0;
  b.level = 20;
  b.talents = { normal: 1, skill: 1, burst: 1 };
  close(row(b, "arrow").cr, 0.05);
  close(run(b).panel!.cd, 0.5);
});
test("C1 arrow applies RES shred before Bloom; a missed arrow does not", () => {
  const b = defaultBuild();
  b.constellation = 1;
  close(row(b, "arrow").resistance, 0.9);
  close(row(b, "bloom").resistance, 1.025);
  b.conditions.arrowHits = false;
  close(row(b, "bloom").resistance, 0.9);
  close(run(b).totals[0]!.expected, row(b, "bloom").expected);
  b.conditions.c1 = true;
  close(row(b, "skillCast").resistance, 1.025);
  close(row(b, "normal1").resistance, 0.9);
});
test("C3/C5 auto talent levels, C4 additive bonus, C2/C6 no per-hit bonus", () => {
  const b = defaultBuild();
  const baseline = row(b, "arrow").expected;
  b.constellation = 2;
  close(row(b, "arrow").expected, baseline);
  b.constellation = 3;
  assert.equal(run(b).panel!.burstLevel, 13);
  assert.equal(run(b).panel!.skillLevel, 10);
  b.constellation = 5;
  b.conditions.c4 = 5;
  assert.equal(run(b).panel!.skillLevel, 13);
  close(row(b, "arrow").bonus, 0.37);
  b.constellation = 6;
  close(row(b, "arrow").bonus, 0.37);
  b.constellation = 0;
  close(row(b, "arrow").bonus, 0.12);
});
test("A4 and own Noblesse recorded independently for E/Q/current", () => {
  const b = defaultBuild();
  equip(b, "noblesse");
  b.conditions.current = { a4: true, noblesse: true };
  close(row(b, "arrow").bonus, 0.32);
  close(row(b, "burst").bonus, 0.2);
  close(row(b, "skillBloom").bonus, 0);
  const before = row(b, "burst").atk;
  b.conditions.burst = { a4: true, noblesse: true };
  close(row(b, "burst").bonus, 0.4);
  close(row(b, "burst").atk - before, run(b).panel!.baseAtk * 0.2);
  close(row(b, "skillBloom").atk, before);
});
test("actual five artifacts aggregate stats and only active set effects", () => {
  const b = defaultBuild();
  b.artifacts = demoArtifacts();
  close(run(b).panel!.cr, 0.05 + 0.311 + 0.28);
  close(run(b).panel!.cd, 0.884 + 0.21 + 0.56);
  close(run(b).panel!.em, 120);
  close(row(b, "arrow").bonus, 0.12 + 0.466 + 0.35);
  close(row(b, "normal1").bonus, 0.12);
  b.artifacts[0]!.set = "none";
  close(row(b, "arrow").bonus, 0.12 + 0.466);
});
test("Blizzard conditional CR, self Cryo before bloom, CR cap and weakspots", () => {
  const b = defaultBuild();
  equip(b, "blizzard");
  close(row(b, "arrow").cr, 0.05);
  close(row(b, "bloom").cr, 0.25);
  const e = defaultEnemy();
  e.aura = "frozen";
  close(run(b, e).rows[0]!.cr, 0.45);
  b.artifacts[4]!.main = { stat: "cr", value: 100 };
  close(row(b, "arrow").cr, 1);
  b.artifacts[4]!.main.value = 0;
  b.conditions.weakspot = true;
  close(row(b, "arrow").cr, 1);
  close(row(b, "bloom").cr, 0.25);
});
test("Shimenawa requires four pieces and toggle; Gladiator never buffs bow normal", () => {
  const b = defaultBuild();
  equip(b, "shimenawa");
  close(row(b, "arrow").bonus, 0.12);
  b.conditions.shimenawa = true;
  close(row(b, "arrow").bonus, 0.62);
  close(row(b, "highPlunge").bonus, 0.5);
  close(row(b, "burst").bonus, 0);
  equip(b, "gladiator");
  close(row(b, "normal1").bonus, 0.12);
});
test("Emblem cap and solo First Great Magic self-count", () => {
  const b = defaultBuild();
  equip(b, "emblem");
  close(row(b, "burst").bonus, 0.3);
  b.artifacts[2]!.main = { stat: "er", value: 300 };
  close(row(b, "burst").bonus, 0.75);
  const magic = defaultBuild();
  magic.weaponId = 15512;
  close(row(magic, "arrow").bonus, 0.16);
  close(row(magic, "normal1").bonus, 0);
  close(run(magic).panel!.atk, run(magic).panel!.baseAtk * 1.16);
});
test("immune enemy and burst hit count do not imply all 50 shards hit", () => {
  const e = defaultEnemy(),
    b = defaultBuild();
  e.cryoImmune = true;
  assert.equal(run(b, e).totals[0]!.expected, 0);
  assert.ok(run(b, e).rows[0]!.expected > 0);
  e.cryoImmune = false;
  e.burstHits = 10;
  close(run(b, e).totals[3]!.expected, row(b, "burst").expected * 10);
});
test("input validation rejects bad values, duplicate active affixes and impossible level states", () => {
  const b = defaultBuild();
  b.level = 20;
  assert.ok(validateBuild(b).length);
  b.level = 90;
  b.artifacts[0]!.main.value = NaN;
  assert.ok(validateBuild(b).length);
  b.artifacts[0]!.main.value = 0;
  b.artifacts[0]!.subs[0] = { stat: "hp", value: 1 };
  assert.ok(validateBuild(b).length);
  b.artifacts = demoArtifacts();
  b.talents.normal = 11;
  assert.ok(validateBuild(b).length);
  const e = defaultEnemy();
  e.level = 0;
  assert.ok(validateEnemy(e).length);
  assert.equal(calculate(b, e).rows.length, 0);
});
test("local storage version, corrupt data, boolean types and roundtrip", () => {
  const value = {
    version: 1,
    builds: [defaultBuild("A"), defaultBuild("B")],
    enemy: defaultEnemy(),
    active: 0,
  };
  assert.deepEqual(restoreSession(JSON.stringify(value)), {
    builds: value.builds,
    enemy: value.enemy,
    active: 0,
  });
  for (const raw of [
    "bad",
    "{}",
    "null",
    JSON.stringify({ ...value, version: 9 }),
  ])
    assert.equal(restoreSession(raw), null);
  (value.builds[0]!.conditions as any).aqua = "true";
  assert.equal(restoreSession(JSON.stringify(value)), null);
});
test("all exported weapon/character ascensions calculate without invalid results", () => {
  for (const weapon of weapons)
    for (const state of weapon.states) {
      const b = defaultBuild();
      b.weaponId = weapon.id;
      b.weaponLevel = state.level;
      b.weaponAscension = state.ascension;
      b.level = state.level;
      b.ascension = state.ascension;
      b.talents = { normal: 1, skill: 1, burst: 1 };
      for (const r of run(b).rows)
        assert.ok(Number.isFinite(r.expected) && r.expected > 0);
    }
});

import {
  newLibrary,
  saveEquipment,
  removeEquipment,
  undoEquipmentRemoval,
  restoreLibrary,
  migrateLegacyLibrary,
  cloneBuild,
} from "../app/calculator/equipment.ts";
test("equipment library starts empty and assigns five independent numbered snapshots", () => {
  let library = newLibrary();
  assert.equal(library.saved.length, 0);
  for (let i = 1; i <= 5; i++) {
    library.draft = defaultBuild("");
    library.draft.refinement = i;
    library = saveEquipment(library, true);
    assert.equal(library.saved[i - 1]!.build.name, `套装${i}`);
  }
  assert.equal(library.nextId, 6);
  library.draft.refinement = 1;
  assert.equal(library.saved[4]!.build.refinement, 5);
  assert.equal(restoreLibrary(JSON.stringify(library))!.saved.length, 5);
});
test("editing and renaming only update the loaded snapshot after explicit save", () => {
  let library = saveEquipment(newLibrary(), true);
  library = saveEquipment(library, true);
  assert.equal(library.saved[1]!.build.name, "套装2");
  library.draft.name = "甘雨重击";
  library.draft.weaponId = 15508;
  assert.equal(library.saved[1]!.build.weaponId, 15502);
  library = saveEquipment(library, false);
  assert.equal(library.saved.length, 2);
  assert.equal(library.nextId, 3);
  assert.equal(library.saved[1]!.build.name, "甘雨重击");
  assert.equal(library.saved[0]!.build.name, "套装1");
  assert.equal(library.saved[1]!.build.weaponId, 15508);
  library = saveEquipment(library, true);
  assert.equal(library.saved[2]!.build.name, "套装3");
});
test("custom names, detached drafts and corrupt library rejection", () => {
  let library = newLibrary();
  library.draft.name = "  我的若水  ";
  library = saveEquipment(library, true);
  assert.equal(library.saved[0]!.build.name, "我的若水");
  const draft = cloneBuild(library.saved[0]!.build);
  draft.artifacts[0]!.main.value = 4780;
  assert.equal(library.saved[0]!.build.artifacts[0]!.main.value, 0);
  for (const broken of [
    { ...library, nextId: 1 },
    { ...library, editingId: 99 },
    { ...library, saved: [library.saved[0], library.saved[0]] },
    { ...library, draft: null },
  ])
    assert.equal(restoreLibrary(JSON.stringify(broken)), null);
  assert.equal(restoreLibrary("not json"), null);
});
test("legacy A/B data migrates without losing selected build, affixes or enemy", () => {
  const old = {
    version: 1,
    builds: [
      defaultBuild("配装 A"),
      { ...defaultBuild("配装 B"), weaponId: 15508 },
    ],
    active: 1,
    enemy: { ...defaultEnemy(), level: 100 },
  };
  old.builds[1]!.artifacts = demoArtifacts();
  const library = migrateLegacyLibrary(JSON.stringify(old))!;
  assert.equal(library.saved[0]!.build.name, "套装1");
  assert.equal(library.saved[1]!.build.name, "套装2");
  assert.equal(library.draft.weaponId, 15508);
  assert.deepEqual(library.draft.artifacts, old.builds[1]!.artifacts);
  assert.equal(library.editingId, 2);
  assert.equal(library.enemy.level, 100);
  assert.equal(library.nextId, 3);
  assert.deepEqual(restoreLibrary(JSON.stringify(library)), library);
});

test("delete active suit preserves draft, supports refresh and undo without replacing later edits", () => {
  let library = saveEquipment(newLibrary(), true);
  library.draft.weaponId = 15508;
  library = removeEquipment(library, 1);
  assert.equal(library.saved.length, 0);
  assert.equal(library.editingId, null);
  assert.equal(library.draft.weaponId, 15508);
  assert.equal(library.nextId, 2);
  library = restoreLibrary(JSON.stringify(library))!;
  assert.equal(library.deleted!.length, 1);
  library = saveEquipment(library, true);
  library = undoEquipmentRemoval(library);
  assert.deepEqual(
    library.saved.map((item) => item.id),
    [1, 2],
  );
  assert.equal(library.saved[0]!.build.weaponId, 15502);
  assert.equal(library.saved[1]!.build.weaponId, 15508);
  assert.equal(library.editingId, 2);
  assert.equal(library.draft.weaponId, 15508);
  assert.equal(library.deleted!.length, 0);
});
test("multiple deletions undo one at a time and duplicate deleted ids are rejected", () => {
  let library = saveEquipment(saveEquipment(newLibrary(), true), true);
  library = removeEquipment(library, 1);
  library = removeEquipment(library, 2);
  assert.equal(library.saved.length, 0);
  library = undoEquipmentRemoval(library);
  assert.equal(library.saved[0]!.id, 2);
  library = undoEquipmentRemoval(library);
  assert.equal(library.saved.length, 2);
  assert.equal(
    restoreLibrary(JSON.stringify({ ...library, deleted: [library.saved[0]] })),
    null,
  );
});

test("bare reverse Melt uses independent 0/200 EM fixtures without adding team buffs", () => {
  const b = defaultBuild(),
    e = defaultEnemy();
  e.aura = "pyro";
  for (const em of [0, 200]) {
    b.artifacts[2]!.main = { stat: "em", value: em };
    const r = run(b, e),
      arrow = r.rows.find((row) => row.id === "arrow")!;
    const atk = (334.849732 + 608.0745972) * (1 + 0.496152);
    const raw = atk * 2.304 * 1.12 * 0.5 * 0.9;
    const multiplier = em === 0 ? 1.5 : 2.02125;
    close(arrow.nonCrit, raw * multiplier);
    close(arrow.crit, raw * multiplier * 1.884);
    close(arrow.expected, raw * multiplier * 1.0442);
    close(arrow.directExpected, raw * 1.0442);
    close(r.panel!.atk, atk);
    assert.equal(arrow.reaction, "melt");
    close(
      r.rows.find((row) => row.id === "normal1")!.expected,
      row(b, "normal1").expected,
    );
    close(
      r.rows.find((row) => row.id === "skillCast")!.expected,
      row(b, "skillCast").expected,
    );
  }
});
test("Melt includes Wanderer EM, supports independent arrow/bloom and missed arrow totals", () => {
  const b = defaultBuild(),
    e = defaultEnemy();
  b.artifacts = demoArtifacts();
  e.aura = "pyro";
  e.meltHits = ["bloom"];
  const r = run(b, e),
    arrow = r.rows.find((r) => r.id === "arrow")!,
    bloom = r.rows.find((r) => r.id === "bloom")!;
  const multiplier = 1.5 * (1 + (2.78 * 120) / 1520);
  close(bloom.expected, row(b, "bloom").expected * multiplier);
  close(arrow.expected, row(b, "arrow").expected);
  close(r.totals[0]!.expected, arrow.expected + bloom.expected);
  close(
    r.totals[0]!.directExpected,
    row(b, "arrow").expected + row(b, "bloom").expected,
  );
  b.conditions.arrowHits = false;
  close(run(b, e).totals[0]!.expected, bloom.expected);
  e.meltHits = ["arrow"];
  assert.equal(run(b, e).rows.find((r) => r.id === "bloom")!.reaction, "none");
  close(run(b, e).totals[0]!.expected, row(b, "bloom").expected);
});
test("Pyro excludes Blizzard CR even after arrow hit; preserves C1 and A1", () => {
  const b = defaultBuild(),
    e = defaultEnemy();
  equip(b, "blizzard");
  b.constellation = 1;
  b.conditions.a1 = true;
  e.aura = "pyro";
  const r = run(b, e);
  close(r.rows.find((r) => r.id === "arrow")!.cr, 0.25);
  close(r.rows.find((r) => r.id === "bloom")!.cr, 0.25);
  close(r.rows.find((r) => r.id === "bloom")!.resistance, 1.025);
  e.meltHits = [];
  close(run(b, e).rows.find((r) => r.id === "bloom")!.cr, 0.25);
  e.aura = "frozen";
  close(run(b, e).rows.find((r) => r.id === "bloom")!.cr, 0.65);
  assert.equal(run(b, e).rows.find((r) => r.id === "bloom")!.reaction, "none");
});
test("burst total mixes selected Melt count and direct hits; immune Cryo still zero", () => {
  const b = defaultBuild(),
    e = defaultEnemy();
  e.aura = "pyro";
  e.meltHits = ["skillCast", "burst"];
  e.burstHits = 10;
  e.burstMeltHits = 3;
  const r = run(b, e),
    base = row(b, "burst");
  close(
    r.rows.find((r) => r.id === "skillCast")!.expected,
    row(b, "skillCast").expected * 1.5,
  );
  close(
    r.rows.find((r) => r.id === "skillBloom")!.expected,
    row(b, "skillBloom").expected,
  );
  close(r.totals[3]!.expected, base.expected * (3 * 1.5 + 7));
  close(r.totals[3]!.crit, base.crit * (3 * 1.5 + 7));
  close(r.totals[3]!.directExpected, base.expected * 10);
  e.burstMeltHits = 0;
  close(run(b, e).totals[3]!.expected, base.expected * 10);
  e.cryoImmune = true;
  assert.equal(run(b, e).totals[3]!.expected, 0);
});
test("reaction configuration validation and old libraries without reaction fields", () => {
  const library = saveEquipment(newLibrary(), true);
  delete library.enemy.meltHits;
  delete library.enemy.burstMeltHits;
  const restored = restoreLibrary(JSON.stringify(library))!;
  assert.ok(restored);
  close(
    run(restored.draft, restored.enemy).totals[0]!.expected,
    run().totals[0]!.expected,
  );
  library.enemy.aura = "pyro";
  library.enemy.meltHits = ["bloom"];
  assert.deepEqual(restoreLibrary(JSON.stringify(library))!.enemy.meltHits, [
    "bloom",
  ]);
  for (const invalid of [null, ["normal1"], ["bloom", "bloom"], "bloom"]) {
    const enemy = { ...defaultEnemy(), meltHits: invalid } as any;
    assert.ok(validateEnemy(enemy).length);
    assert.equal(restoreLibrary(JSON.stringify({ ...library, enemy })), null);
  }
  for (const n of [-1, 2, 0.5, NaN])
    assert.ok(
      validateEnemy({
        ...defaultEnemy(),
        aura: "pyro",
        meltHits: ["burst"],
        burstMeltHits: n,
      }).length,
    );
});

import {
  defaultDamageDisplay,
  restoreDamageDisplay,
} from "../app/calculator/display.ts";
test("display preferences allow hidden groups, preserve valid columns and reject corrupt data", () => {
  assert.deepEqual(restoreDamageDisplay("null"), defaultDamageDisplay());
  const selected = {
    groups: ["重击"],
    collapsed: ["重击"],
    columns: ["expected", "directExpected"],
  };
  assert.deepEqual(restoreDamageDisplay(JSON.stringify(selected)), selected);
  assert.deepEqual(
    restoreDamageDisplay('{"groups":[],"columns":[]}').groups,
    [],
  );
  assert.deepEqual(restoreDamageDisplay('{"columns":["bad"]}').columns, [
    "expected",
  ]);
  assert.deepEqual(
    restoreDamageDisplay('{"groups":["重击","bad","重击"]}').groups,
    ["重击"],
  );
});

import {
  auraOptions,
  superconductDamage,
} from "../app/calculator/reactions.ts";
test("Superconduct level 90 independent fixture is additive, cannot crit or scale with direct damage", () => {
  const b = defaultBuild(),
    e = defaultEnemy();
  e.aura = "electro";
  b.artifacts[2]!.main = { stat: "em", value: 200 };
  const sc = 1446.8535 * 1.5 * (1 + (16 * 200) / 2200) * 0.9;
  const r = run(b, e).rows.find((r) => r.id === "arrow")!;
  close(r.reactionDamage, sc);
  close(r.expected, r.directExpected + sc);
  close(r.crit - sc, (r.nonCrit - sc) * (1 + r.cd));
  assert.equal(r.reaction, "superconduct");
  b.weaponId = 15508;
  b.talents.normal = 1;
  e.level = 200;
  const changed = run(b, e).rows.find((r) => r.id === "arrow")!;
  close(changed.reactionDamage, sc);
  assert.notEqual(changed.directExpected, r.directExpected);
  e.cryoRes = -20;
  close(
    run(b, e).rows.find((r) => r.id === "arrow")!.reactionDamage,
    (sc / 0.9) * 1.1,
  );
  e.cryoImmune = true;
  assert.equal(run(b, e).totals[0]!.expected, 0);
  close(superconductDamage(1, 0, 1), 17.165606 * 1.5);
  close(superconductDamage(80, 0, 1), 1077.4437 * 1.5);
});
test("Superconduct physical debuff is independent from triggering reaction and Cryo resistance", () => {
  const b = defaultBuild(),
    e = defaultEnemy();
  e.aura = "electro";
  const before = run(b, e);
  close(before.rows[0]!.resistance, 0.9);
  e.superconductActive = true;
  const after = run(b, e);
  close(after.rows[0]!.resistance, 1.15);
  close(after.rows[0]!.expected / before.rows[0]!.expected, 1.15 / 0.9);
  close(
    after.rows.find((r) => r.id === "arrow")!.expected,
    before.rows.find((r) => r.id === "arrow")!.expected,
  );
  e.aura = "none";
  close(run(b, e).rows[0]!.resistance, 1.15);
});
test("Freeze first hit does not get Blizzard CR; subsequent bloom does, unless freeze-immune or arrow missed", () => {
  const b = defaultBuild(),
    e = defaultEnemy();
  equip(b, "blizzard");
  e.aura = "hydro";
  let r = run(b, e);
  close(r.rows.find((r) => r.id === "arrow")!.cr, 0.05);
  close(r.rows.find((r) => r.id === "bloom")!.cr, 0.45);
  assert.equal(r.rows.find((r) => r.id === "arrow")!.reaction, "freeze");
  assert.equal(r.rows.find((r) => r.id === "bloom")!.reactionLabel, "冻结目标");
  assert.equal(r.totals[0]!.reactionDamage, 0);
  close(r.totals[0]!.expected, r.totals[0]!.directExpected);
  e.freezeImmune = true;
  r = run(b, e);
  close(r.rows.find((r) => r.id === "bloom")!.cr, 0.05);
  assert.equal(r.rows.find((r) => r.id === "arrow")!.reaction, "none");
  e.freezeImmune = false;
  b.conditions.arrowHits = false;
  r = run(b, e);
  close(r.rows.find((r) => r.id === "bloom")!.cr, 0.05);
  assert.equal(r.rows.find((r) => r.id === "bloom")!.reaction, "freeze");
  b.conditions.arrowHits = true;
  e.reactionHits = ["bloom"];
  close(run(b, e).rows.find((r) => r.id === "bloom")!.cr, 0.05);
  e.aura = "frozen";
  close(run(b, e).rows[0]!.cr, 0.45);
  assert.ok(run(b, e).rows.every((r) => r.reactionDamage === 0)); // no invented bow Shatter
  e.freezeImmune = true;
  assert.ok(validateEnemy(e).length);
});
test("compound aura scenarios attribute only Ganyu reactions; unsupported triggers add no damage", () => {
  const b = defaultBuild(),
    e = defaultEnemy();
  e.aura = "pyro";
  const melt = run(b, e).totals[0]!.expected;
  e.aura = "burning";
  close(run(b, e).totals[0]!.expected, melt);
  e.aura = "electro_charged";
  let arrow = run(b, e).rows.find((r) => r.id === "arrow")!;
  assert.equal(arrow.reaction, "superconduct_freeze");
  close(arrow.reactionDamage, 1446.8535 * 1.5 * 0.9);
  e.freezeImmune = true;
  assert.equal(
    run(b, e).rows.find((r) => r.id === "arrow")!.reaction,
    "superconduct",
  );
  for (const aura of [
    "dendro",
    "quicken",
    "dendro_core",
    "anemo",
    "geo",
    "cryo",
  ] as const) {
    e.aura = aura;
    assert.ok(
      run(b, e).rows.every(
        (row) => row.reaction === "none" && row.reactionDamage === 0,
      ),
    );
  }
  e.aura = "quicken_electro";
  assert.equal(
    run(b, e).rows.find((r) => r.id === "arrow")!.reaction,
    "superconduct",
  );
});
test("reaction eligibility, missed arrows and burst counts avoid multiplying every icicle by reaction damage", () => {
  const b = defaultBuild(),
    e = defaultEnemy();
  e.aura = "electro";
  e.reactionHits = ["bloom", "burst"];
  e.burstHits = 10;
  e.burstReactionHits = 3;
  const r = run(b, e),
    burst = r.rows.find((row) => row.id === "burst")!;
  const sc = 1446.8535 * 1.5 * 0.9;
  close(r.totals[3]!.expected, burst.directExpected * 10 + sc * 3);
  close(r.totals[3]!.reactionDamage, sc * 3);
  close(r.totals[0]!.reactionDamage, sc);
  b.conditions.arrowHits = false;
  close(run(b, e).totals[0]!.reactionDamage, sc);
  e.burstReactionHits = 0;
  close(run(b, e).totals[3]!.reactionDamage, 0);
  e.burstReactionHits = 11;
  assert.ok(validateEnemy(e).length);
  e.aura = "none";
  assert.deepEqual(validateEnemy(e), []); // inactive setting cannot block an unrelated scenario
});
test("new target settings round-trip, reject corrupt fields and leave pre-reaction libraries valid", () => {
  for (const option of auraOptions) {
    const library = newLibrary();
    library.enemy.aura = option.id;
    assert.ok(restoreLibrary(JSON.stringify(library)));
    assert.ok(
      run(library.draft, library.enemy).rows.every((row) =>
        Number.isFinite(row.expected),
      ),
    );
  }
  const library = newLibrary();
  delete library.enemy.reactionHits;
  delete library.enemy.burstReactionHits;
  delete library.enemy.freezeImmune;
  delete library.enemy.superconductActive;
  assert.ok(restoreLibrary(JSON.stringify(library)));
  for (const invalid of [null, ["normal1"], ["bloom", "bloom"]])
    assert.equal(
      restoreLibrary(
        JSON.stringify({
          ...library,
          enemy: { ...library.enemy, reactionHits: invalid },
        }),
      ),
      null,
    );
  assert.equal(
    restoreLibrary(
      JSON.stringify({
        ...library,
        enemy: { ...library.enemy, freezeImmune: "true" },
      }),
    ),
    null,
  );
});

import {
  sets,
  weaponRules,
  setRules,
  activeGearControls,
  equipmentEffects,
} from "../app/calculator/gear.ts";
import { isStoredBuild } from "../app/calculator/engine.ts";
import db from "genshin-db";

test("calculator catalog covers every source bow and artifact set, every legal level and refinement", () => {
  db.setOptions({
    resultLanguage: "ChineseSimplified",
    queryLanguages: ["ChineseSimplified", "English"],
  });
  const options = { matchCategories: true, verboseCategories: true };
  const sourceBows = db
    .weapons("names", options)
    .filter((w: any) => w.weaponType === "WEAPON_BOW");
  const sourceSets = db.artifacts("names", options);
  assert.deepEqual(
    new Set(weapons.map((w) => w.id)),
    new Set(sourceBows.map((w: any) => w.id)),
  );
  assert.deepEqual(
    new Set(sets.filter((s) => s.id !== "none").map((s) => s.catalogId)),
    new Set(sourceSets.map((s: any) => s.id)),
  );
  for (const w of weapons) {
    assert.ok(weaponRules[w.id], `Missing weapon rule: ${w.name}`);
    const b = defaultBuild();
    b.weaponId = w.id;
    for (const state of w.states) {
      b.weaponAscension = state.ascension;
      b.weaponLevel = state.level;
      const result = run(b);
      assert.ok(
        result.rows.every(
          (r) => Number.isFinite(r.expected) && r.expected >= 0,
        ),
        w.name,
      );
    }
    b.refinement = w.maxRefinement;
    run(b);
  }
  for (const set of sets) {
    assert.ok(setRules[set.id], `Missing artifact rule: ${set.name}`);
    const b = defaultBuild();
    set.slots.slice(0, 4).forEach((i) => (b.artifacts[i]!.set = set.id));
    const r = run(b);
    if (set.id !== "none") assert.ok(r.sets.some((s) => s.id === set.id));
  }
});

test("low rarity and unrefinable bows reject impossible levels, refinements and invalid circlets", () => {
  const b = defaultBuild();
  b.weaponId = 15101;
  assert.ok(validateBuild(b).length);
  b.weaponLevel = 70;
  b.weaponAscension = 4;
  close(run(b).panel!.baseAtk, 334.849732 + 185.42616);
  b.refinement = 2;
  assert.ok(validateBuild(b).length);
  b.weaponId = 15415;
  b.refinement = 5;
  assert.ok(validateBuild(b).length);
  b.refinement = 1;
  b.artifacts[0]!.set = "15009";
  assert.ok(validateBuild(b).length);
  b.artifacts[0]!.set = "none";
  b.artifacts[4]!.set = "15009";
  assert.equal(run(b).sets[0]!.one, "受到的火元素附着效果的持续时间减少40%。");
});

test("all weapon secondary stat types preserve source precision", () => {
  const field: Record<string, string> = {
    FIGHT_PROP_CRITICAL: "cr",
    FIGHT_PROP_CRITICAL_HURT: "cd",
    FIGHT_PROP_CHARGE_EFFICIENCY: "er",
    FIGHT_PROP_ELEMENT_MASTERY: "em",
    FIGHT_PROP_PHYSICAL_ADD_HURT: "physical",
  };
  for (const w of weapons) {
    const b = defaultBuild();
    b.weaponId = w.id;
    b.weaponAscension = w.maxAscension;
    b.weaponLevel = w.maxAscension === 4 ? 70 : 90;
    const p = run(b).panel!,
      st = w.states.at(-1)!;
    const buffs = equipmentEffects(
      b,
      defaultEnemy(),
      b.conditions.current,
    ).stats;
    const key = field[w.stat];
    if (key)
      close(
        (p as any)[key],
        ({ cr: 0.05, cd: 0.884, er: 1, em: 0, physical: 0 } as any)[key] +
          st.specialized +
          ((buffs as any)[key] ?? 0),
      );
  }
});

test("Stringless, Rust, Hamayumi and Mouun apply bonuses only to eligible damage categories", () => {
  const b = defaultBuild();
  b.weaponId = 15402;
  b.refinement = 5;
  close(row(b, "burst").bonus, 0.48);
  close(row(b, "skillBloom").bonus, 0.48);
  close(row(b, "bloom").bonus, 0);
  b.weaponId = 15405;
  close(row(b, "normal1").bonus, 0.8);
  close(row(b, "bloom").bonus, -0.1);
  b.weaponId = 15414;
  b.conditions.gear = { fullEnergy: 1 };
  close(row(b, "normal1").bonus, 0.64);
  close(row(b, "bloom").bonus, 0.48);
  b.weaponId = 15416;
  close(row(b, "burst").bonus, 60 * 0.0024);
  close(row(b, "bloom").bonus, 0);
});

test("Hunter flat damage is amplified, uses current EM, and first arrow only enables subsequent bloom", () => {
  const b = defaultBuild();
  b.weaponId = 15511;
  b.artifacts[2]!.main = { stat: "em", value: 200 };
  b.conditions.gear = { hunter: 1 };
  const e = defaultEnemy();
  e.aura = "pyro";
  let r = run(b, e),
    arrow = r.rows.find((x) => x.id === "arrow")!,
    bloom = r.rows.find((x) => x.id === "bloom")!;
  close(arrow.flatDamage, 0);
  close(bloom.flatDamage, 320);
  close(
    bloom.nonCrit,
    (r.panel!.atk * 3.9168 + 320) *
      1.12 *
      0.5 *
      0.9 *
      (1.5 * (1 + (2.78 * 200) / 1600)),
  );
  b.conditions.arrowHits = false;
  close(row(b, "bloom").flatDamage, 0);
  b.conditions.gear.hunter = 2;
  close(row(b, "arrow").flatDamage, 320);
});

test("gear snapshots preserve cast ATK but reaction EM is evaluated at the hit", () => {
  const b = defaultBuild();
  b.weaponId = 15503;
  b.conditions.gear = { elegy: 1 };
  b.conditions.burst.gear = { elegy: 0 };
  const r = run(b);
  close(r.panel!.em, 160);
  close(row(b, "burst").atk, r.panel!.baseAtk);
  close(row(b, "burst").em, 160);
  close(row(b, "arrow").atk, r.panel!.baseAtk * 1.2);
  delete b.conditions.burst.gear;
  close(row(b, "burst").atk, r.panel!.atk);
});

test("solo restrictions prevent off-field, teammate, Nightsoul, Hexerei and Moonsign gains", () => {
  for (const id of [15410, 15431, 15434, 15435, 15514]) {
    const b = defaultBuild();
    b.weaponId = id;
    const fx = equipmentEffects(b, defaultEnemy(), b.conditions.current);
    assert.deepEqual(fx.stats, {});
    close(row(b, "bloom").bonus, 0);
  }
  for (const id of [
    "15038",
    "15026",
    "15041",
    "15042",
    "15043",
    "15045",
    "15047",
    "15048",
  ]) {
    const b = defaultBuild();
    equip(b, id);
    const fx = equipmentEffects(b, defaultEnemy(), b.conditions.current);
    assert.equal(activeGearControls(b).length, 0);
    close(fx.all + fx.normal + fx.charged + fx.skill + fx.burst, 0);
    if (id === "15042") assert.equal(fx.stats.em, undefined);
  }
});

test("physical weapon procs use their own multipliers and remain outside action totals", () => {
  const b = defaultBuild();
  b.weaponId = 15501;
  b.refinement = 5;
  let r = run(b);
  let p = r.rows.find((x) => x.id === "weapon-harp")!;
  close(p.nonCrit, r.panel!.atk * 1.25 * 0.5 * 0.9);
  close(p.expected, p.nonCrit * (1 + r.panel!.cr * r.panel!.cd));
  close(
    r.totals[0]!.expected,
    r.rows.find((x) => x.id === "arrow")!.expected +
      r.rows.find((x) => x.id === "bloom")!.expected,
  );
  b.weaponId = 15432;
  r = run(b);
  p = r.rows.find((x) => x.id === "weapon-sequence")!;
  close(p.nonCrit, r.panel!.hp * 0.8 * 0.5 * 0.9);
  assert.equal(p.scaling, "生命值");
  b.weaponId = 15305;
  p = run(b).rows.find((x) => x.id === "weapon-messenger")!;
  close(p.expected, p.crit);
  assert.equal(p.cr, 1);
  for (const id of [15409, 15417, 15418, 15424]) {
    b.weaponId = id;
    assert.equal(
      run(b).rows.filter((x) => x.group === "装备附加伤害").length,
      1,
    );
  }
});

test("Crimson Witch and Thundering Fury bonuses add inside reaction EM multiplier", () => {
  const b = defaultBuild();
  equip(b, "15006");
  const e = defaultEnemy();
  e.aura = "pyro";
  close(
    run(b, e).rows.find((x) => x.id === "arrow")!.reactionMultiplier,
    1.5 * 1.15,
  );
  b.artifacts[2]!.main = { stat: "em", value: 200 };
  close(
    run(b, e).rows.find((x) => x.id === "arrow")!.reactionMultiplier,
    1.5 * (1 + (2.78 * 200) / 1600 + 0.15),
  );
  e.aura = "electro";
  equip(b, "15005");
  let r = run(b, e).rows.find((x) => x.id === "arrow")!;
  close(
    r.reactionDamage,
    1446.8535 * 1.5 * (1 + (16 * 200) / 2200 + 0.4) * 0.9,
  );
  equip(b, "15046");
  r = run(b, e).rows.find((x) => x.id === "arrow")!;
  close(
    r.reactionDamage,
    1446.8535 * 1.5 * (1 + (16 * 200) / 2200 + 0.8) * 0.9,
  );
  e.superconductActive = true;
  const againstSuperconduct = run(b, e);
  close(againstSuperconduct.panel!.cr, 0.05);
  close(againstSuperconduct.rows.find((x) => x.id === "arrow")!.cr, 0.05 + 0.16);
});

test("common artifact condition stacks produce independently known modifiers", () => {
  const b = defaultBuild();
  b.weaponId = 15201;
  b.weaponAscension = 4;
  b.weaponLevel = 70;
  equip(b, "15031");
  b.conditions.gear = { marechaussee: 3 };
  close(row(b, "bloom").bonus, 0.15);
  close(row(b, "bloom").cr, 0.41);
  equip(b, "15032");
  close(row(b, "skillCast").bonus, 0.45);
  close(row(b, "burst").bonus, 0);
  equip(b, "15030");
  b.conditions.gear = { vourukasha: 5 };
  close(row(b, "skillCast").bonus, 0.5);
  equip(b, "15018");
  b.conditions.gear = { pale: 2 };
  close(run(b).panel!.physical, 0.5);
  close(run(b).panel!.atk, run(b).panel!.baseAtk * 1.18);
  equip(b, "15024");
  b.conditions.gear = { echoes: 1 };
  close(row(b, "normal1").flatDamage, run(b).panel!.atk * 0.7);
  close(row(b, "bloom").flatDamage, 0);
  equip(b, "15039");
  b.conditions.gear = { longNight: 5 };
  close(row(b, "highPlunge").bonus, 1);
  close(row(b, "bloom").bonus, 0);
  equip(b, "15040");
  b.conditions.gear = { finaleZero: 1, finaleBurst: 1 };
  close(row(b, "burst").bonus, 0.75);
  close(row(b, "bloom").bonus, 0.15);
});

test("aura-based gear recognizes fire, electro and frozen bloom separately", () => {
  const b = defaultBuild();
  b.weaponId = 15301;
  const e = defaultEnemy();
  e.aura = "hydro";
  close(run(b, e).rows.find((x) => x.id === "arrow")!.bonus, 0.12);
  close(run(b, e).rows.find((x) => x.id === "bloom")!.bonus, 0);
  e.aura = "burning";
  equip(b, "14003");
  close(run(b, e).rows.find((x) => x.id === "bloom")!.bonus, 0.47);
  e.aura = "electro";
  equip(b, "14002");
  close(run(b, e).rows.find((x) => x.id === "bloom")!.bonus, 0.35);
});

test("healing artifact damage requires self healing, ignores defense for clam and supports flat Song bonus", () => {
  const b = defaultBuild();
  equip(b, "15022");
  b.conditions.gear = { clamHeal: 30000 };
  assert.ok(!run(b).rows.some((x) => x.id === "set-clam"));
  b.weaponId = 15303;
  let p = run(b).rows.find((x) => x.id === "set-clam")!;
  close(p.expected, 24300);
  close(p.crit, p.nonCrit);
  close(p.defense, 1);
  const e = defaultEnemy();
  e.level = 200;
  e.physicalRes = -40;
  p = run(b, e).rows.find((x) => x.id === "set-clam")!;
  close(p.expected, 32400);
  equip(b, "15033");
  b.conditions.gear = { songHeal: 15000 };
  close(row(b, "bloom").flatDamage, 1200);
  b.weaponId = 15502;
  close(row(b, "bloom").flatDamage, 0);
});

test("new gear conditions round trip, malformed conditions fail safely, old saved builds remain valid", () => {
  const b = defaultBuild();
  assert.ok(isStoredBuild(b));
  b.weaponId = 15507;
  b.conditions.gear = { polar: 4 };
  b.conditions.burst.gear = { polar: 1 };
  equip(b, "15031");
  const lib = newLibrary();
  lib.draft = b;
  const restored = restoreLibrary(JSON.stringify(saveEquipment(lib, true)))!;
  assert.ok(restored);
  assert.deepEqual(restored.draft.conditions, b.conditions);
  close(run(restored.draft).panel!.atk, run(b).panel!.atk);
  b.conditions.gear.polar = 5;
  assert.equal(isStoredBuild(b), false);
  b.conditions.gear = { unknown: 1 };
  assert.equal(isStoredBuild(b), false);
  b.conditions.gear = { polar: NaN };
  assert.equal(isStoredBuild(b), false);
});

test("all available equipment condition maxima produce finite damage with no missing rules", () => {
  for (const w of weapons)
    for (const max of [false, true]) {
      const b = defaultBuild();
      b.weaponId = w.id;
      b.weaponAscension = w.maxAscension;
      b.weaponLevel = w.maxAscension === 4 ? 70 : 90;
      b.refinement = w.maxRefinement;
      b.conditions.gear = Object.fromEntries(
        activeGearControls(b).map((c) => [
          c.key,
          max ? c.max : (c.default ?? 0),
        ]),
      );
      assert.ok(
        run(b).rows.every(
          (r) => Number.isFinite(r.expected) && r.expected >= 0,
        ),
        w.name,
      );
    }
  for (const set of sets.filter((s) => s.slots.length === 5)) {
    const b = defaultBuild();
    equip(b, set.id);
    b.conditions.gear = Object.fromEntries(
      activeGearControls(b).map((c) => [c.key, c.max]),
    );
    assert.ok(
      run(b).rows.every((r) => Number.isFinite(r.expected) && r.expected >= 0),
      set.name,
    );
  }
});

test("damage-type bonuses use hit-time gear state while panel modifiers may snapshot", () => {
  const b = defaultBuild();
  b.weaponId = 15425;
  b.conditions.gear = { stillness: 1 };
  b.conditions.burst.gear = { stillness: 0 };
  close(row(b, "burst").bonus, 0.16);
  b.weaponId = 15511;
  close(run(b).panel!.cryo, 0.12);
});

test("Slingshot distinguishes arrow flight from delayed bloom and never affects skill damage", () => {
  const b = defaultBuild();
  b.weaponId = 15304;
  b.refinement = 5;
  b.conditions.gear = { slingshot: 2, slingshotBloom: 0 };
  close(row(b, "arrow").bonus, 0.6);
  close(row(b, "bloom").bonus, -0.1);
  close(row(b, "skillCast").bonus, 0);
  b.conditions.gear.slingshotBloom = 1;
  close(row(b, "bloom").bonus, 0);
});

import { applyTwoPieceSets } from "../app/calculator/equipment.ts";

test("2+2 activates both two-piece bonuses without either four-piece bonus, preserving goblet and all affixes", () => {
  const b = defaultBuild();
  b.artifacts = demoArtifacts();
  const original = JSON.stringify(b);
  const mixed = applyTwoPieceSets(b, "blizzard", "wanderer");
  assert.equal(JSON.stringify(b), original);
  assert.deepEqual(
    mixed.artifacts.map((a) => a.set),
    ["blizzard", "blizzard", "wanderer", "none", "wanderer"],
  );
  assert.deepEqual(
    mixed.artifacts.map((a) => ({ main: a.main, subs: a.subs })),
    b.artifacts.map((a) => ({ main: a.main, subs: a.subs })),
  );
  const plain = {
    ...mixed,
    artifacts: mixed.artifacts.map((a) => ({ ...a, set: "none" })),
  };
  const baseline = run(plain),
    result = run(mixed);
  close(result.panel!.em, baseline.panel!.em + 80);
  close(result.panel!.cryo, baseline.panel!.cryo + 0.15);
  close(
    result.rows.find((r) => r.id === "bloom")!.bonus,
    baseline.rows.find((r) => r.id === "bloom")!.bonus + 0.15,
  );
  assert.equal(result.sets.length, 2);
  const e = defaultEnemy();
  e.aura = "frozen";
  close(
    run(mixed, e).rows.find((r) => r.id === "arrow")!.cr,
    baseline.rows.find((r) => r.id === "arrow")!.cr,
  );
  const doubleAtk = applyTwoPieceSets(defaultBuild(), "gladiator", "shimenawa");
  close(
    run(doubleAtk).panel!.atk,
    run().panel!.atk + run().panel!.baseAtk * 0.36,
  );
});

test("2+2 rejects duplicate or circlet-only sets and preserves unfinished numeric input", () => {
  assert.throws(() =>
    applyTwoPieceSets(defaultBuild(), "blizzard", "blizzard"),
  );
  assert.throws(() => applyTwoPieceSets(defaultBuild(), "15009", "wanderer"));
  assert.throws(() => applyTwoPieceSets(defaultBuild(), "none", "wanderer"));
  const b = defaultBuild();
  b.artifacts[3]!.main.value = NaN;
  assert.ok(
    Number.isNaN(
      applyTwoPieceSets(b, "blizzard", "wanderer").artifacts[3]!.main.value,
    ),
  );
});

import {
  applyArtifactLayout,
  presetArtifactLayout,
  validArtifactLayout,
} from "../app/calculator/artifact-layout.ts";

test("unified artifact presets preserve any chosen spare slot and activate the expected set effects", () => {
  const original = ["none", "none", "none", "none", "none"];
  for (let spare = 0; spare < 5; spare++) {
    const four = presetArtifactLayout(original, "four", ["blizzard"], spare);
    assert.equal(four[spare], "none");
    assert.equal(four.filter((id) => id === "blizzard").length, 4);
    const mixed = presetArtifactLayout(
      original,
      "two",
      ["blizzard", "wanderer"],
      spare,
    );
    assert.equal(mixed[spare], "none");
    assert.equal(mixed.filter((id) => id === "blizzard").length, 2);
    assert.equal(mixed.filter((id) => id === "wanderer").length, 2);
    close(run(applyArtifactLayout(defaultBuild(), mixed)).panel!.em, 80);
  }
  assert.deepEqual(original, ["none", "none", "none", "none", "none"]);
});
test("artifact confirmation preserves all entered affixes and the source build", () => {
  const original = defaultBuild();
  original.artifacts = demoArtifacts();
  original.artifacts[2]!.subs[1]!.value = NaN;
  const affixes = original.artifacts.map((a) => ({
    main: a.main,
    subs: a.subs,
  }));
  const mixed = applyArtifactLayout(original, [
    "blizzard",
    "wanderer",
    "blizzard",
    "none",
    "wanderer",
  ]);
  assert.deepEqual(
    mixed.artifacts.map((a) => ({ main: a.main, subs: a.subs })),
    affixes,
  );
  mixed.artifacts[0]!.main.value = 123;
  assert.notEqual(original.artifacts[0]!.main.value, 123);
  assert.equal(original.artifacts[0]!.set, "wanderer");
});
test("artifact layouts reject invalid counts, duplicated pairs and circlet-only sets in other slots", () => {
  const empty = ["none", "none", "none", "none", "none"];
  assert.equal(validArtifactLayout([...empty.slice(0, 4), "15009"]), true);
  assert.equal(validArtifactLayout(["15009", ...empty.slice(1)]), false);
  assert.equal(validArtifactLayout([]), false);
  assert.throws(() =>
    presetArtifactLayout(empty, "two", ["blizzard", "blizzard"], 3),
  );
  assert.throws(() => presetArtifactLayout(empty, "four", ["15009"], 3));
  assert.throws(() => presetArtifactLayout(empty, "four", ["none"], 3));
  assert.throws(() => presetArtifactLayout(empty, "four", ["blizzard"], 5));
  assert.throws(() =>
    applyArtifactLayout(defaultBuild(), ["bad", ...empty.slice(1)]),
  );
});
