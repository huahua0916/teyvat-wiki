import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import db from "../scripts/lib/source-db.mjs";
import { domainDay } from "../app/utils/domain-day.ts";
import { assembleCharacter, characterCore, characterGrowth } from "../app/utils/character-archive.ts";
import { weaponWishAcquisition } from "../scripts/lib/weapon-wishes.mjs";
const json = (path: string) => JSON.parse(readFileSync(path, "utf8"));
const catalog = json("app/data/catalog.json").entries;
const resources = json("app/data/resource-catalog.json").entries;
test("character core and deferred growth reconstruct every detail, including traveler variants", () => {
  for (const entry of catalog.filter(e => e.kind === "characters")) {
    const detail = json(`app/data/details/characters/${entry.id}.json`);
    const core = characterCore(detail);
    for (const version of [core, ...(core.variants ?? [])]) {
      assert.ok(!("materials" in version) && !("growthTalents" in version));
      assert.ok(version.sections.every(s => ["天赋与技能", "命之座"].includes(s.title)));
    }
    const restored = assembleCharacter(entry, core, characterGrowth(detail));
    assert.deepEqual(JSON.parse(JSON.stringify(restored)), { ...entry, ...detail }, entry.name);
  }
});
test("wish history matches each published weapon page and keeps pools separate", () => {
  const history = json("scripts/data/weapon-wish-history.json");
  const weapons = catalog.filter(e => e.kind === "weapons");
  const ids = new Set(weapons.map(e => e.id));
  let lastPhase = -1;
  for (const banner of history.banners) {
    const [major, minor] = banner.version.split(".").map(Number);
    const phase = (major * 100 + minor) * 10 + banner.phase;
    assert.ok(phase > lastPhase);
    lastPhase = phase;
    assert.equal(new Set(banner.featured).size, 7);
    for (const id of [...banner.featured, ...(banner.chronicled || []), ...(banner.gleaming || [])]) assert.ok(ids.has(id));
  }
  for (const id of history.standard) assert.ok(ids.has(id));
  for (const weapon of weapons) {
    const expected = weaponWishAcquisition(weapon, history);
    const items = json(`app/data/details/weapons/${weapon.id}.json`).acquisition;
    assert.deepEqual(items.filter(item => item.title.includes("祈愿")), expected, weapon.name);
  }
  const bow = json("app/data/details/weapons/15513.json").acquisition;
  assert.equal(bow.length, 1);
  assert.deepEqual(bow[0].periods.map(row => row.label), ["首次登场", "后续复刻", "集录祈愿"]);
  const stages = json("app/data/details/weapons/11513.json").acquisition[0].periods;
  assert.equal(stages[0].values[0].label, "4.2 第一期");
  assert.ok(stages[1].values.some(p => p.label === "7.2 第一期"));
  assert.equal(json("app/data/details/weapons/13417.json").acquisition[0].title, "锻造");
  const specialWish = json("app/data/details/weapons/14518.json").acquisition[0];
  assert.deepEqual(specialWish.periods.find(row => row.label === "溯光祈愿").values, [{ label: "6.7 第一期" }]);
  assert.ok(!specialWish.periods.some(row => row.label === "集录祈愿"));
});
test("every weapon has its verified acquisition methods on the published detail record", () => {
  const sources = json("scripts/data/weapon-acquisition-source.json");
  const weapons = catalog.filter(e => e.kind === "weapons");
  assert.deepEqual(Object.keys(sources).sort(), weapons.map(e => e.id).sort());
  for (const weapon of weapons) {
    const record = sources[weapon.id];
    assert.equal(record.name, weapon.name);
    assert.ok(Number.isInteger(record.revision) && record.revision > 0);
    const items = json(`app/data/details/weapons/${weapon.id}.json`).acquisition;
    assert.ok(items.length, weapon.name);
    assert.equal(items.some(item => item.periods), Boolean(record.wish), weapon.name);
    const methods = (record.methods || []).map(method => ({
      description: "", source: `https://wiki.biligame.com/ys/index.php?oldid=${record.revision}`, ...method,
    }));
    assert.deepEqual(items.filter(item => !item.periods), methods, weapon.name);
  }
  const titles = id => json(`app/data/details/weapons/${id}.json`).acquisition.map(item => item.title);
  assert.deepEqual(titles("11425"), ["锻造"]); // 海渊终曲
  assert.deepEqual(titles("11304"), ["宝箱获取", "对话赠礼"]); // 暗铁剑
  assert.deepEqual(titles("12431"), ["锻造", "限时活动奖励"]); // 撼地者
  assert.ok(titles("11434").includes("任务奖励")); // 织月者的曙色
});
test("acquisition links point to existing entries or HTTPS sources", () => {
  const keys = new Set(
    [...catalog, ...resources].map((e) => `/${e.kind}/${e.id}`),
  );
  for (const entry of catalog) {
    const d = json(`app/data/details/${entry.kind}/${entry.id}.json`);
    for (const item of d.acquisition || []) {
      assert(item.title);
      if (item.url?.startsWith("/"))
        assert(keys.has(item.url.split("#")[0]), item.url);
      else if (item.url) assert.equal(new URL(item.url).protocol, "https:");
      if (item.source) assert.equal(new URL(item.source).protocol, "https:");
    }
  }
});
test("every artifact domain lists exactly the sets, rarities and difficulties in its reward previews", () => {
  db.setOptions({ resultLanguage: "ChineseSimplified", queryLanguages: ["ChineseSimplified"] });
  const domains = db.domains("names", { matchCategories: true, verboseCategories: true });
  const roman = ["I", "II", "III", "IV", "V", "VI"];
  const previews = domains.filter(domain => domain.domainType === "UI_ABYSSUS_RELIC");
  const sets = catalog.filter(entry => entry.kind === "artifacts");
  for (const set of sets) {
    const methods = json(`app/data/details/artifacts/${set.id}.json`).acquisition;
    const expected = previews.filter(domain => domain.rewardPreview.some(item => item.name === set.name));
    const entranceNames = new Set(expected.map(domain => domain.entranceName));
    const cards = methods.filter(item => item.description.includes("圣遗物秘境"));
    assert.deepEqual(cards.map(item => item.title).sort(), [...entranceNames].sort(), set.name);
    assert.deepEqual(methods.slice(0, cards.length), cards, `${set.name} · 秘境排在其他来源之前`);
    for (const card of cards) {
      const actual = [];
      for (const [, rarity, ranges] of card.description.matchAll(/(\d)星（([^）]+)）/g)) {
        for (const range of ranges.split("、")) {
          const [from, to = from] = range.split("–");
          assert.ok(roman.includes(from) && roman.includes(to), card.description);
          for (const label of roman.slice(roman.indexOf(from), roman.indexOf(to) + 1)) actual.push(`${rarity}-${label}`);
        }
      }
      const rewards = expected.filter(domain => domain.entranceName === card.title).flatMap(domain =>
        domain.rewardPreview.filter(item => item.name === set.name).map(item => `${item.rarity}-${domain.name.split(" ").at(-1)}`),
      );
      assert.deepEqual(actual.sort(), rewards.sort(), `${set.name} · ${card.title}`);
    }
  }
});
test("artifact pages publish the checked 7.3 acquisition records and shared boss rewards", () => {
  const groups = json("scripts/data/artifact-acquisition-7.3.json");
  const sets = catalog.filter(entry => entry.kind === "artifacts");
  const knownIds = new Set(sets.map(set => Number(set.id)));
  for (const group of groups) {
    assert.equal(group.sets.length, new Set(group.sets).size, group.title);
    assert.ok(group.sets.every(id => knownIds.has(id)), group.title);
  }
  const enemies = resources.filter(entry => entry.kind === "enemies")
    .map(entry => json(`app/data/resources/enemies/${entry.id}.json`));
  const records = new Map();
  for (const set of sets) {
    const items = json(`app/data/details/artifacts/${set.id}.json`).acquisition;
    records.set(Number(set.id), items);
    const methods = groups.filter(group => group.sets.includes(Number(set.id))).map(({ sets, ...method }) => method);
    assert.deepEqual(items.filter(item => !item.url && !item.description.includes("圣遗物秘境")), methods, set.name);
    const enemyIds = enemies.filter(enemy => enemy.drops?.some(drop => drop.kind === "artifacts" && drop.id === set.id))
      .map(enemy => enemy.id === "26050801" ? "26050701" : enemy.id);
    const drops = items.filter(item => item.url?.startsWith("/enemies/"));
    const urls = [...new Set(enemyIds)].map(id => `/enemies/${id}#drops`);
    assert.deepEqual(drops.map(item => item.url).sort(), urls.sort(), set.name);
    for (const card of drops.filter(item => item.url.includes("/26050701#"))) assert.equal(card.title, "深海龙蜥之群");
  }
  const idsFor = title => [...records].filter(([, items]) => items.some(item => item.title === title)).map(([id]) => id).sort();
  assert.equal(idsFor("还圣奥迹").length, 42);
  assert.ok(idsFor("还圣奥迹").includes(15042));
  assert.ok(idsFor("还圣奥迹").includes(15043));
  assert.ok(idsFor("还圣奥迹").includes(15044));
  assert.ok(!idsFor("还圣奥迹").includes(15045));
  assert.deepEqual(idsFor("圣言自明机"), sets.filter(set => set.rarity === 5).map(set => Number(set.id)).sort());
  assert.deepEqual(idsFor("深境螺旋"), [10005, 10007, 10009, 15001, 15003, 15049, 15050]);
  for (const [id, gift] of [[10005, "醉今朝（2星战狂的翎羽）"], [10012, "蒂玛乌斯（2星学士的时钟）"]]) {
    assert.ok(records.get(id).some(item => item.title === "对话赠礼" && item.description.includes(gift)));
  }
});
test("all fixed-version recipes preserve the product, method, costs and every ingredient", () => {
  const { recipes, unlistedIngredients } = json("scripts/data/material-recipes-7.3.json");
  const ids = new Set(
    resources.filter((e) => e.kind === "materials").map((e) => e.id),
  );
  for (const entry of resources.filter((e) => e.kind === "materials")) {
    const d = json(`app/data/resources/materials/${entry.id}.json`);
    const expected = recipes.filter((r) => String(r.resultId) === entry.id);
    assert.deepEqual(d.recipes.map((r) => r.id), expected.map((r) => String(r.id)), entry.name);
    for (const [index, r] of d.recipes.entries()) {
      const source = expected[index];
      const method = { RECIPE_TYPE_COMBINE: undefined, RECIPE_TYPE_CONVERT: "转化", RECIPE_TYPE_COMBINE_HOMEWORLD: "尘歌壶制作" }[source.type];
      assert.equal(r.method, method);
      assert.deepEqual([r.count, r.mora, r.rank], [source.resultCount, source.mora, source.rank]);
      assert.deepEqual(
        r.items.map((i) => [i.id, i.count]),
        source.items.map((i) => [String(i.id), i.count]),
      );
      assert(r.count > 0 && Number.isFinite(r.count));
      assert(r.mora >= 0 && Number.isFinite(r.mora));
      for (const i of r.items) {
        if (ids.has(i.id)) assert.ok(i.image);
        else {
          assert.equal(i.name, unlistedIngredients[i.id]);
          assert.equal(i.image, undefined);
        }
        assert(i.count > 0 && Number.isFinite(i.count));
      }
    }
  }
  const slime = json("app/data/resources/materials/112003.json").recipes[0];
  assert.equal(slime.count, 1);
  assert.equal(slime.mora, 25);
  assert.equal(slime.items[0].id, "112002");
  assert.equal(slime.items[0].count, 3);
});
test("special entries are distinguished, and traveler variants are not marked missing", () => {
  assert.equal(
    new Set(
      ["11419", "11420", "11421"].map(
        (id) => catalog.find((e) => e.id === id).status,
      ),
    ).size,
    3,
  );
  assert(!catalog.find((e) => e.id === "10000005").status);
  for (const id of ["10000117", "10000118"]) {
    const manekin = json(`app/data/details/characters/${id}.json`);
    assert(catalog.find((entry) => entry.id === id).hidden);
    assert.equal(manekin.sections[0].blocks.length, 6);
    assert.equal(manekin.sections[1].title, "养成方式");
    assert.equal(manekin.materials.length, 0);
  }
});
test("character stat panels include base recharge and round healing bonuses", () => {
  for (const [id, maximum] of [
    ["10000015", "126.7%"], ["10000022", "132.0%"], ["10000032", "126.7%"],
    ["10000041", "132.0%"], ["10000052", "132.0%"], ["10000064", "126.7%"],
    ["10000148", "126.7%"],
  ]) {
    const rows = json(`app/data/details/characters/${id}.json`).stats;
    const recharge = (index: number) =>
      rows.at(index).values.find((item: { label: string }) => item.label === "元素充能效率").value;
    assert.equal(recharge(0), "100.0%");
    assert.equal(recharge(-1), maximum);
  }
  for (const id of ["10000003", "10000035"]) {
    const rows = json(`app/data/details/characters/${id}.json`).stats;
    assert.equal(rows.at(-1).values.find((item: { label: string }) => item.label === "治疗加成").value, "22.2%");
  }
});
test("every enemy has eight sourced resistances, including immunity and phase changes", () => {
  for (const entry of resources.filter(e => e.kind === "enemies")) {
    const { combat } = json(`app/data/resources/enemies/${entry.id}.json`);
    assert.ok(combat.states.length && combat.source.startsWith("https://"), entry.name);
    for (const phase of combat.states) {
      assert.deepEqual(Object.keys(phase.resistances), ["物理", "火", "水", "雷", "冰", "风", "岩", "草"], entry.name);
      assert(Object.values(phase.resistances).every(v => Number.isFinite(v) || v === "免疫"), entry.name);
    }
  }
  const guard = json("app/data/resources/enemies/24010101.json");
  assert.equal(guard.combat.states[0].resistances["物理"], 70);
  const array = resources.find((e) => e.name === "恒常机关阵列");
  const combat = json(`app/data/resources/enemies/${array.id}.json`).combat;
  assert.equal(combat.states[1].resistances["火"], -40);
  const slime = resources.find((e) => e.name === "火史莱姆");
  assert.equal(
    json(`app/data/resources/enemies/${slime.id}.json`).combat.states[0]
      .resistances["火"],
    "免疫",
  );
  assert.equal(json("app/data/resources/enemies/29130201.json").combat.states[0].name, "基础抗性");
  assert.equal(json("app/data/resources/enemies/29060201.json").combat.states[1].resistances.火, 210);
  assert.deepEqual(json("app/data/resources/enemies/20090101.json").combat.states.map(state => state.resistances.冰), ["免疫", 30]);
  const papilla = json("app/data/resources/enemies/22120101.json").combat.states;
  for (const [name, resistance] of [["通常状态", 20], ["开场", 320], ["瘫痪", -50], ["瘫痪后恢复", -15]]) {
    assert.deepEqual(Object.values(papilla.find(state => state.name === name).resistances), Array(8).fill(resistance));
  }
  assert.deepEqual(json("app/data/resources/enemies/29020101.json").combat.states[0].resistances,
    { 物理: 10, 火: 10, 水: 10, 雷: 10, 冰: "免疫", 风: "免疫", 岩: 10, 草: 10 });
});
test("Azhdaha includes every gem grade from all four weekly rotations", () => {
  const boss = json("app/data/resources/enemies/29040101.json");
  const gems = boss.drops.filter(drop => Number(drop.id) >= 104110 && Number(drop.id) < 104180);
  const expected = [104110, 104120, 104140, 104160, 104170].flatMap(base => [1, 2, 3, 4].map(grade => String(base + grade)));
  assert.deepEqual(gems.map(drop => drop.id).sort(), expected);
  for (const id of expected) assert.ok(json(`app/data/resources/materials/${id}.json`).enemies.some(e => e.id === boss.id));
});
test("each selectable enemy state publishes its own matching mechanic", () => {
  const mechanics = json("scripts/data/enemy-phase-mechanics-7.3.json");
  const selectable = new Set<string>();
  for (const entry of resources.filter(e => e.kind === "enemies")) {
    const { combat } = json(`app/data/resources/enemies/${entry.id}.json`);
    if (combat.states.length === 1) {
      assert.equal(combat.states[0].description, undefined, entry.name);
      continue;
    }
    selectable.add(entry.id);
    const record = mechanics[entry.id];
    assert.ok(record, entry.name);
    const descriptions = combat.states.map(phase => {
      assert.ok(phase.description?.trim(), entry.name + " / " + phase.name);
      assert.equal(phase.description, record.descriptions[phase.name]);
      return phase.description;
    });
    assert.equal(Object.keys(record.descriptions).length, descriptions.length, entry.name);
    assert.equal(new Set(descriptions).size, descriptions.length, entry.name);
    assert.ok([combat.source, ...(combat.sources || [])].includes("https://wiki.biligame.com/ys/index.php?oldid=" + record.revision));
  }
  assert.deepEqual(selectable, new Set(Object.keys(mechanics)));
});
test("single-state enemies show one verified mechanic only when applicable", () => {
  const data = json("scripts/data/enemy-mechanic-notes-7.2.json");
  const annotated = new Set<string>();
  for (const group of data.groups) {
    assert.ok(group.note.trim());
    for (const [id, revision] of Object.entries(group.enemies)) {
      assert.ok(!annotated.has(id), id);
      annotated.add(id);
      const { combat } = json(`app/data/resources/enemies/${id}.json`);
      assert.equal(combat.states.length, 1, id);
      assert.deepEqual(combat.notes, [group.note], id);
      const sources = [combat.source, ...(combat.sources || [])];
      assert.ok(sources.includes("https://wiki.biligame.com/ys/index.php?oldid=" + revision), id);
      if (group.textMapHashes?.length) assert.ok(sources.includes(data.textMapSource), id);
      for (const reference of group.references || []) assert.ok(sources.includes(reference), id);
    }
  }
  for (const { id } of resources.filter(e => e.kind === "enemies" && !annotated.has(e.id))) {
    const { combat } = json(`app/data/resources/enemies/${id}.json`);
    if (combat.states.length === 1) assert.deepEqual(combat.notes, [], id);
  }
  const notes = (id: string) => json(`app/data/resources/enemies/${id}.json`).combat.notes.join("");
  assert.match(notes("24010201"), /升空.*核心.*瘫痪/);
  assert.match(notes("25135001"), /冰棺.*直接将它击败/);
  assert.match(notes("25135202"), /冰棺.*虚弱/);
  assert.equal(notes("21010101"), "");
});
test("overworld levels and stats use the correct encounter and source template", () => {
  const { curves, records } = json("scripts/data/enemy-templates-7.3.json");
  assert.equal(records["26060101"].actorId, 26060101);
  assert.equal(records["26060301"].actorId, 26060301);
  assert.equal(records["26160302"].actorId, 26170101);
  for (const enemy of resources.filter(entry => entry.kind === "enemies")) {
    const rows = json(`app/data/resources/enemies/${enemy.id}.json`).overworldStats;
    const wolf = enemy.id === "29020101";
    if (enemy.tier === "征讨强敌" && !wolf) {
      assert.equal(rows, undefined, enemy.name);
      continue;
    }
    const levels = wolf ? [39, 42, 51, 63, 73, 84, 92, 94, 104] :
      enemy.tier === "首领" ? [36, 37, 41, 50, 62, 72, 83, 91, 93, 103] : [36, 39, 40, 51, 62, 73, 84, 92, 98, 103];
    assert.equal(rows.length, levels.length, enemy.name);
    levels.forEach((level, index) => {
      const attributes = records[enemy.id].attributes as Record<string, [number, string]>;
      const stats = Object.fromEntries(Object.entries(attributes).map(([name, [base, curve]]) =>
        [name, Math.round(base * curves[curve][level - 1])]));
      assert.deepEqual(rows[index], { world: index + (wolf ? 1 : 0), level, ...stats }, enemy.name);
    });
  }
});
test("trounce difficulties use the playable encounter and its individual health bars", () => {
  const { curves, records } = json("scripts/data/enemy-templates-7.3.json");
  let domains = 0, difficulties = 0;
  for (const { id } of resources.filter(entry => entry.kind === "enemies")) {
    const enemy = json(`app/data/resources/enemies/${id}.json`);
    if (enemy.tier !== "征讨强敌" || id === "29020101") {
      assert.equal(enemy.domainStats, undefined, enemy.name);
      continue;
    }
    const rows = enemy.domainStats;
    assert.deepEqual(rows.map(row => row.level), id === "29010101" ? [40, 50, 60, 70, 80, 90] : [60, 70, 80, 90]);
    assert.equal(enemy.overworldStats, undefined);
    for (const [index, row] of rows.entries()) {
      assert.equal(row.difficulty, index + 1);
      const forms = records[id].trounce.forms;
      assert.deepEqual(row.forms.map(form => form.name), forms.map(form => form.name));
      for (const [i, form] of forms.entries()) {
        for (const key of ["hp", "attack", "defense"]) {
          const [base, curve] = form.attributes[key];
          assert.equal(row.forms[i][key], Math.round(base * curves[curve][row.level - 1]), enemy.name);
        }
      }
    }
    domains++;
    difficulties += rows.length;
  }
  assert.equal(domains, 14);
  assert.equal(difficulties, 58);
  const hpAt90 = (id: string) => json(`app/data/resources/enemies/${id}.json`).domainStats.at(-1).forms.map(form => form.hp);
  assert.deepEqual(hpAt90("29030101"), [146125, 146125, 243541]);
  assert.deepEqual(hpAt90("29050101"), [371003, 742006]);
  assert.deepEqual(hpAt90("29122000"), [1187209, 445203, 1855014, 1855014]);
  assert.deepEqual(hpAt90("29130201"), [4637536]);
  assert.deepEqual(hpAt90("29150101"), [3561628, 2374418]);
});
test("domain opening switches at server 04:00 rather than local midnight", () => {
  assert.equal(domainDay(Date.parse("2026-10-12T19:59:59Z"), "asia"), "周一");
  assert.equal(domainDay(Date.parse("2026-10-12T20:00:00Z"), "asia"), "周二");
  assert.equal(domainDay(Date.parse("2026-10-13T02:59:59Z"), "europe"), "周一");
  assert.equal(domainDay(Date.parse("2026-10-13T03:00:00Z"), "europe"), "周二");
  assert.equal(
    domainDay(Date.parse("2026-10-13T08:59:59Z"), "america"),
    "周一",
  );
  assert.equal(
    domainDay(Date.parse("2026-10-13T09:00:00Z"), "america"),
    "周二",
  );
});
